import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { bootstrapPersonalWorkspace, type AuthorizedPersonalWorkspaceContext } from "@/features/auth/services/bootstrap-personal-workspace";
import { createPostgresPointsAccount, createPostgresPointsReader } from "@/features/credits/credit-ledger";
import { memberTier } from "@/features/credits/member-room";
import { grantVip, readLiveVip, revokeVip } from "@/features/credits/vip-grants";
import { canStillBeReferred, readMyReferrals, recordReferral, referralCodeExists } from "@/features/referrals/referrals";
import { createPaymentService } from "@/features/payments/services/payment-service";
import { createPostgresTryOnRepository } from "@/features/try-on/repositories/postgres-try-on-repository";
import { createTransactionRunner, type SqlTransaction } from "@/lib/server/database/transaction";
import { checkMacValue, type EcpayConfig } from "@/lib/server/payments/ecpay";

// Points and ECPay payments (ADR 0082) on the local database; skipped unless it is configured.
const databaseUrl = process.env.TEST_DATABASE_URL;
if (databaseUrl && !databaseUrl.startsWith("postgresql://postgres:postgres@127.0.0.1:54322/")) {
  throw new Error("TEST_DATABASE_URL must target the local Supabase database");
}
const describeFlow = databaseUrl ? describe : describe.skip;
const pool = databaseUrl ? new Pool({ connectionString: databaseUrl, max: 4 }) : null;

// ECPay's published test merchant (developers.ecpay.com.tw/?p=2856).
const CONFIG: EcpayConfig = { merchantId: "3002607", hashKey: "pwFHCqoQZGmho4w6", hashIv: "EkRm7iFT261dpevs", stage: true };
const signed = (fields: Record<string, string>, config: EcpayConfig = CONFIG) => ({ ...fields, CheckMacValue: checkMacValue(fields, config) });

describeFlow("points and payments (local database)", () => {
  const clientPool = pool as Pool;
  const run = createTransactionRunner(async () => {
    const client = await clientPool.connect();
    return client as unknown as SqlTransaction & { release(destroy?: boolean): void };
  });
  const members: AuthorizedPersonalWorkspaceContext[] = [];
  const newMember = async () => {
    const member = await bootstrapPersonalWorkspace(run, {
      provider: "supabase", providerSubject: `points-${randomUUID()}`, displayName: "Points tester", avatarUrl: null,
    });
    members.push(member);
    return member;
  };
  let clock = new Date("2026-11-17T04:00:00Z");
  const now = () => clock;
  const cancelled: string[] = [];
  const fakeFetch = vi.fn(async (_url: string, init?: RequestInit) => {
    cancelled.push(new URLSearchParams(String(init?.body)).get("MerchantTradeNo") ?? "");
    return new Response("RtnCode=1&RtnMsg=OK");
  });
  const payments = createPaymentService({ run, config: CONFIG, baseUrl: "https://wardrobe.test", now, fetch: fakeFetch as unknown as typeof fetch });
  const paidNotice = (merchantTradeNo: string, amount: number, extra: Record<string, string> = {}) => signed({
    MerchantID: CONFIG.merchantId, MerchantTradeNo: merchantTradeNo, RtnCode: "1", RtnMsg: "交易成功", TradeNo: "2611170000001",
    TradeAmt: String(amount), PaymentDate: "2026/11/17 12:00:00", PaymentType: "Credit_CreditCard", SimulatePaid: "0", ...extra,
  });
  const checkout = async (workspaceId: string, product: Parameters<typeof payments.startCheckout>[1]) => {
    const result = await payments.startCheckout(workspaceId, product);
    if (result.kind !== "form") throw new Error(`no checkout: ${result.kind}`);
    return result;
  };

  beforeAll(() => { clock = new Date("2026-11-17T04:00:00Z"); });
  beforeEach(() => { clock = new Date("2026-11-17T04:00:00Z"); });

  afterAll(async () => {
    const ids = members.map((member) => member.workspaceId);
    await clientPool.query("delete from public.subscriptions where workspace_id = any($1)", [ids]);
    await clientPool.query("delete from public.payments where workspace_id = any($1)", [ids]);
    await clientPool.query("delete from public.workspaces where id = any($1)", [ids]);
    await clientPool.query("delete from public.app_users where id = any($1)", [members.map((member) => member.appUserId)]);
    await clientPool.end();
  });

  it("gives a member 30 points once (ADR 0099), then tops the free plan up to 10 each month", async () => {
    const member = await newMember();
    const points = createPostgresPointsReader(run, member.workspaceId, now);
    expect((await points.balance()).total).toBe(30);
    expect((await points.balance()).total).toBe(30);
    const account = createPostgresPointsAccount(run, member.workspaceId, now);
    expect(await account.spend(25, "upload:a")).toEqual({ ok: true, balance: 5 });
    // Still November: nothing more.
    expect((await points.balance()).total).toBe(5);
    clock = new Date("2026-12-01T00:30:00Z");
    expect((await points.balance()).total).toBe(10);
    expect((await points.balance()).total).toBe(10);
    clock = new Date("2026-11-17T04:00:00Z");
  });

  it("charges a try-on in the same step that claims it, plan points first, and gives them back when it fails", async () => {
    const member = await newMember();
    const tryOns = createPostgresTryOnRepository(run, member.workspaceId);
    const account = createPostgresPointsAccount(run, member.workspaceId, now);
    const points = createPostgresPointsReader(run, member.workspaceId, now);
    const limits = { member: Infinity, site: Infinity, cost: 9, at: clock };
    const since = new Date(0);
    const claimed = await tryOns.claim("fashn1|x|look-a", limits, since);
    expect(claimed.kind).toBe("claimed");
    expect(await points.balance()).toEqual({ plan: 21, paid: 0, total: 21 });
    // The same look again is the same picture: nothing more.
    expect((await tryOns.claim("fashn1|x|look-a", limits, since)).kind).toBe("existing");
    expect((await points.balance()).total).toBe(21);
    // A failed look gives its points back, once; trying it again pays again.
    if (claimed.kind !== "claimed") throw new Error("unreachable");
    await tryOns.fail(claimed.record.id);
    await tryOns.fail(claimed.record.id);
    expect((await points.balance()).total).toBe(30);
    expect((await tryOns.claim("fashn1|x|look-a", limits, since)).kind).toBe("claimed");
    expect((await points.balance()).total).toBe(21);
    // Too few points: nothing is claimed or spent.
    await account.spend(15, "upload:b");
    expect(await tryOns.claim("fashn1|x|look-b", limits, since)).toEqual({ kind: "points-short", balance: 6 });
    expect(await tryOns.findByKey("fashn1|x|look-b")).toBeNull();
    // Bought points are spent after the plan's.
    const order = await checkout(member.workspaceId, "pack50");
    expect((await payments.recordPayment(paidNotice(order.merchantTradeNo, 350)))?.ack).toBe("1|OK");
    expect(await points.balance()).toEqual({ plan: 6, paid: 50, total: 56 });
    expect((await tryOns.claim("fashn1|x|look-b", limits, since)).kind).toBe("claimed");
    expect(await points.balance()).toEqual({ plan: 0, paid: 47, total: 47 });
    // A look failed by a step (advance) gives back to the pools it came from.
    const b = await tryOns.findByKey("fashn1|x|look-b");
    await tryOns.advance(b?.id ?? "", null, { step: 0, predictionId: null, storageKey: null, status: "failed" });
    expect(await points.balance()).toEqual({ plan: 6, paid: 50, total: 56 });
  });

  it("adds a pack's points once for a signed, matching payment, and never for a forged, wrong or simulated one", async () => {
    const member = await newMember();
    const points = createPostgresPointsReader(run, member.workspaceId, now);
    const order = await checkout(member.workspaceId, "pack150");
    expect(order.form.action).toBe("https://payment-stage.ecpay.com.tw/Cashier/AioCheckOut/V5");
    expect(order.form.fields).toMatchObject({
      TotalAmount: "900", ChoosePayment: "Credit", ReturnURL: "https://wardrobe.test/api/payments/ecpay/notify",
      OrderResultURL: "https://wardrobe.test/api/payments/ecpay/result",
    });
    expect(await payments.payment(member.workspaceId, order.merchantTradeNo)).toMatchObject({ status: "pending", amountNtd: 900 });
    // Forged (another key), the wrong amount, or an unknown order: refused.
    expect(await payments.recordPayment(signed(paidNotice(order.merchantTradeNo, 900), { ...CONFIG, hashKey: "forged" }))).toBeNull();
    expect(await payments.recordPayment(paidNotice(order.merchantTradeNo, 1))).toBeNull();
    expect(await payments.recordPayment(paidNotice("EWnope", 900))).toBeNull();
    expect((await points.balance()).total).toBe(30);
    // Paid, then the same notice again (ECPay retries; the browser brings it back too): once.
    // Only the first says it recorded the payment, so its receipt is sent once (ADR 0085).
    expect((await payments.recordPayment(paidNotice(order.merchantTradeNo, 900)))?.newlyPaid)
      .toMatchObject({ workspaceId: member.workspaceId, product: "pack150", amountNtd: 900, planUntil: null });
    expect((await payments.recordPayment(paidNotice(order.merchantTradeNo, 900)))?.newlyPaid).toBeUndefined();
    expect(await points.balance()).toEqual({ plan: 30, paid: 150, total: 180 });
    expect(await payments.payment(member.workspaceId, order.merchantTradeNo)).toMatchObject({ status: "paid" });
    // Another member cannot see it.
    expect(await payments.payment((await newMember()).workspaceId, order.merchantTradeNo)).toBeNull();

    // A declined card: recorded as failed, acknowledged, no points.
    const declined = await checkout(member.workspaceId, "pack50");
    expect((await payments.recordPayment(paidNotice(declined.merchantTradeNo, 350, { RtnCode: "10100058", RtnMsg: "declined" })))?.ack).toBe("1|OK");
    expect(await payments.payment(member.workspaceId, declined.merchantTradeNo)).toMatchObject({ status: "failed" });
    // A payment simulated on ECPay's merchant site counts only on the test environment.
    const live = createPaymentService({ run, config: { ...CONFIG, stage: false }, baseUrl: "https://wardrobe.test", now });
    const simulated = await live.startCheckout(member.workspaceId, "pack50");
    if (simulated.kind !== "form") throw new Error("no checkout");
    await live.recordPayment(paidNotice(simulated.merchantTradeNo, 350, { SimulatePaid: "1" }));
    expect(await payments.payment(member.workspaceId, simulated.merchantTradeNo)).toMatchObject({ status: "failed" });
    expect((await points.balance()).total).toBe(180);
  });

  it("sells a Standard month that fills points up to 42, adds a year after it, and a Plus month fills to 86 (ADR 0099)", async () => {
    const member = await newMember();
    const points = createPostgresPointsReader(run, member.workspaceId, now);
    const account = createPostgresPointsAccount(run, member.workspaceId, now);
    const order = await checkout(member.workspaceId, "monthly");
    // One payment (ADR 0084): no 定期定額 fields, ECPay's page in English. The first pass ever is the
    // first-month offer (ADR 0102).
    expect(order.form.fields).toMatchObject({ TotalAmount: "99", ChoosePayment: "Credit", Language: "ENG" });
    expect(order.form.fields.PeriodType).toBeUndefined();
    const recorded = await payments.recordPayment(paidNotice(order.merchantTradeNo, 99));
    expect(recorded?.newlyPaid?.planUntil?.toISOString().slice(0, 10)).toBe("2026-12-17");
    // 30 sign-up points already this month: the pass fills plan points up to its 42.
    expect(await points.balance()).toEqual({ plan: 42, paid: 0, total: 42 });
    const first = (await points.summary()).subscription;
    expect(first).toMatchObject({ plan: "monthly", status: "canceled" });
    expect(first?.currentPeriodEnd.toISOString().slice(0, 10)).toBe("2026-12-17");

    await account.spend(40, "upload:c");
    // A new calendar month inside the month paid for gives nothing more.
    clock = new Date("2026-12-10T04:00:00Z");
    expect((await points.balance()).total).toBe(2);
    // A year bought before the month ends starts after it, and its first month's fill comes now.
    const year = await checkout(member.workspaceId, "yearly");
    await payments.recordPayment(paidNotice(year.merchantTradeNo, 1990));
    const extended = (await points.summary()).subscription;
    expect(extended).toMatchObject({ id: first?.id, plan: "yearly" });
    expect(extended?.currentPeriodEnd.toISOString().slice(0, 10)).toBe("2027-12-17");
    expect((await points.balance()).total).toBe(42);
    await account.spend(30, "upload:d");
    // One fill per month paid for: none again until 12 months are left (from 17 December).
    clock = new Date("2026-12-15T04:00:00Z");
    expect((await points.balance()).total).toBe(12);
    // The next month fills up to 42 again; unused points do not pile up above it.
    clock = new Date("2027-01-05T04:00:00Z");
    expect((await points.balance()).total).toBe(42);
    // A Plus month bought on top: the pass becomes Plus and fills up to 86.
    const plus = await checkout(member.workspaceId, "plus_monthly");
    expect(plus.form.fields).toMatchObject({ TotalAmount: "399" });
    await payments.recordPayment(paidNotice(plus.merchantTradeNo, 399));
    expect((await points.summary()).subscription).toMatchObject({ id: first?.id, plan: "plus_monthly" });
    expect((await points.balance()).total).toBe(86);
    // After the end: no pass.
    clock = new Date("2028-02-18T04:00:00Z");
    expect((await points.summary()).subscription).toBeNull();
    clock = new Date("2026-11-17T04:00:00Z");
  });

  it("gives a VIP cost-price points, keeps the order's points past the VIP's end, and stops at the cap (ADR 0110)", async () => {
    const [member, admin] = [await newMember(), await newMember()];
    const points = createPostgresPointsReader(run, member.workspaceId, now);
    const terms = { days: 30, feePercent: 10, monthlyCapNtd: 2000, note: "" };
    const give = (over: object = {}) => run((transaction) => grantVip(transaction, member.appUserId, { ...terms, ...over }, admin.appUserId, clock));
    const tier = () => run((transaction) => memberTier(transaction, member.workspaceId, clock));
    expect(await tier()).toBe("free");
    // No end to keep yet, and no such member.
    expect(await give({ days: null })).toBe(false);
    expect(await run((transaction) => grantVip(transaction, "nobody", terms, admin.appUserId, clock))).toBe(false);
    expect(await give()).toBe(true);
    expect(await tier()).toBe("pro");
    // Pro's features, not Pro's monthly points.
    expect((await points.balance()).total).toBe(30);

    const order = await checkout(member.workspaceId, "pack150");
    expect(order.form.fields.TotalAmount).toBe("900");
    expect(order.form.fields.ItemName).toContain("305 points");
    // The VIP ends before ECPay answers: the order still gives what it was made with, once.
    clock = new Date("2026-12-17T04:00:01Z");
    expect(await tier()).toBe("free");
    clock = new Date("2026-11-17T04:00:00Z");
    expect(await run((transaction) => revokeVip(transaction, member.appUserId, admin.appUserId, clock))).toBe(true);
    expect(await tier()).toBe("free");
    const paid = await payments.recordPayment(paidNotice(order.merchantTradeNo, 900));
    expect(paid?.newlyPaid?.points).toBe(305);
    await payments.recordPayment(paidNotice(order.merchantTradeNo, 900));
    expect(await points.balance()).toEqual({ plan: 30, paid: 305, total: 335 });
    expect(await payments.payment(member.workspaceId, order.merchantTradeNo)).toMatchObject({ status: "paid", points: 305 });
    // Without VIP: the list's points again.
    const usual = await checkout(member.workspaceId, "pack150");
    expect(usual.form.fields.ItemName).toContain("150 points");

    // Given again: what was paid this month still counts toward the cap, and passes are outside it.
    await give();
    expect(await payments.startCheckout(member.workspaceId, "pack400")).toEqual({ kind: "vip-cap" });
    const pass = await checkout(member.workspaceId, "yearly");
    expect(pass.form.fields.TotalAmount).toBe("1990");
    // A new fee that keeps the end.
    expect(await give({ days: null, feePercent: 20 })).toBe(true);
    const live = await run((transaction) => readLiveVip(transaction, member.workspaceId, clock));
    expect(live).toMatchObject({ feePercent: 20, endsAt: new Date("2026-12-17T04:00:00Z") });
    // Every grant is kept, one of them open.
    const rows = await clientPool.query("select revoked_at from public.vip_grants where workspace_id = $1", [member.workspaceId]);
    expect([rows.rowCount, rows.rows.filter((row) => row.revoked_at === null).length]).toEqual([3, 1]);
    // A new month in Taiwan starts the cap again.
    clock = new Date("2026-11-30T16:00:00Z");
    expect((await payments.startCheckout(member.workspaceId, "pack400")).kind).toBe("vip-cap");
    expect((await payments.startCheckout(member.workspaceId, "pack150")).kind).toBe("form");
  });

  it("ties a new account to one referral code, and gives its points in two parts, each once (ADR 0110)", async () => {
    const [referrer, member, other] = [await newMember(), await newMember(), await newMember()];
    const { code } = await readMyReferrals(run, referrer.appUserId);
    const own = await readMyReferrals(run, member.appUserId);
    expect((await readMyReferrals(run, referrer.appUserId)).code).toBe(code);
    const record = (value: string) => run((transaction) => recordReferral(transaction, member, value));
    const still = () => run((transaction) => canStillBeReferred(transaction, member.appUserId));
    expect(await run((transaction) => referralCodeExists(transaction, code))).toBe(true);
    expect(await run((transaction) => referralCodeExists(transaction, "22222222"))).toBe(false);
    expect(await still()).toBe(true);
    // Nobody's code, and the member's own.
    expect(await record("22222222")).toBe(false);
    expect(await record(own.code)).toBe(false);
    expect(await record(code)).toBe(true);
    expect(await still()).toBe(false);
    // Once, whoever's code comes next.
    expect(await record((await readMyReferrals(run, other.appUserId)).code)).toBe(false);
    expect((await readMyReferrals(run, referrer.appUserId)).joined).toBe(1);
    const points = createPostgresPointsReader(run, member.workspaceId, now);
    expect(await points.balance()).toEqual({ plan: 30, paid: 10, total: 40 });
    expect((await createPostgresPointsReader(run, referrer.workspaceId, now).balance()).total).toBe(30);
    // The first-month offer leaves nothing to give from; the first payment at the usual price does.
    const first = await checkout(member.workspaceId, "monthly");
    await payments.recordPayment(paidNotice(first.merchantTradeNo, 99));
    expect((await points.balance()).paid).toBe(10);
    for (const expected of [80, 130]) {
      const order = await checkout(member.workspaceId, "pack50");
      await payments.recordPayment(paidNotice(order.merchantTradeNo, 350));
      expect((await points.balance()).paid).toBe(expected);
    }
    // An account an hour old or more can no longer be referred.
    await clientPool.query("update public.app_users set created_at = now() - interval '2 hours' where id = $1", [other.appUserId]);
    expect(await run((transaction) => canStillBeReferred(transaction, other.appUserId))).toBe(false);
  });

  it("refuses rows that break the VIP and referral rules in the database itself (ADR 0110)", async () => {
    const [member, other] = [await newMember(), await newMember()];
    const grant = (fee: number, cap: number, ends: string) => clientPool.query(
      `insert into public.vip_grants (id, workspace_id, fee_percent, monthly_cap_ntd, starts_at, ends_at)
       values ($1, $2, $3, $4, '2026-12-01', $5)`,
      [randomUUID(), member.workspaceId, fee, cap, ends],
    );
    await expect(grant(101, 3000, "2026-12-31")).rejects.toMatchObject({ code: "23514" });
    await expect(grant(10, 0, "2026-12-31")).rejects.toMatchObject({ code: "23514" });
    await expect(grant(10, 3000, "2026-12-01")).rejects.toMatchObject({ code: "23514" });
    await grant(10, 3000, "2026-12-31");
    // A second open grant.
    await expect(grant(10, 3000, "2026-12-31")).rejects.toMatchObject({ code: "23505" });
    const refer = (referee: string, referrer: string) => clientPool.query(
      "insert into public.referrals (referee_app_user_id, referrer_app_user_id, code) values ($1, $2, 'K7QM2XPA')", [referee, referrer],
    );
    await expect(refer(member.appUserId, member.appUserId)).rejects.toMatchObject({ code: "23514" });
    await refer(member.appUserId, other.appUserId);
    await expect(refer(member.appUserId, other.appUserId)).rejects.toMatchObject({ code: "23505" });
    // Out of reach of the browser's roles.
    for (const role of ["anon", "authenticated"]) {
      for (const table of ["vip_grants", "referral_codes", "referrals"]) {
        const allowed = await clientPool.query("select has_table_privilege($1, $2, 'select, insert, update, delete') as any", [role, `public.${table}`]);
        expect(allowed.rows[0].any, `${role} ${table}`).toBe(false);
      }
    }
  });

  it("sells the first Standard month at NT$99 once, then at NT$199 (ADR 0102)", async () => {
    const member = await newMember();
    const first = await checkout(member.workspaceId, "monthly");
    expect(first.form.fields).toMatchObject({ TotalAmount: "99" });
    // An order not paid does not use the offer up.
    const again = await checkout(member.workspaceId, "monthly");
    expect(again.form.fields).toMatchObject({ TotalAmount: "99" });
    // ECPay's amount must match the order's own price, not the list price.
    expect(await payments.recordPayment(paidNotice(again.merchantTradeNo, 199))).toBeNull();
    await payments.recordPayment(paidNotice(again.merchantTradeNo, 99));
    // Once a pass is paid for, the Standard month is at its usual price.
    const next = await checkout(member.workspaceId, "monthly");
    expect(next.form.fields).toMatchObject({ TotalAmount: "199" });
    // A yearly pass and Plus are never discounted, even for a first pass.
    const other = await newMember();
    expect((await checkout(other.workspaceId, "yearly")).form.fields).toMatchObject({ TotalAmount: "1990" });
    expect((await checkout(other.workspaceId, "plus_monthly")).form.fields).toMatchObject({ TotalAmount: "399" });
  });

  it("still renews and cancels a 定期定額 plan from before prepaid plans (ADR 0082)", async () => {
    const member = await newMember();
    const points = createPostgresPointsReader(run, member.workspaceId, now);
    // Plans like this came before the first-month offer (ADR 0102): an earlier pass keeps the price at 199.
    await clientPool.query(
      `insert into public.payments (id, workspace_id, provider, merchant_trade_no, product, amount_ntd, status, paid_at)
       values ($1, $2, 'ecpay', $3, 'monthly', 199, 'paid', now() - interval '1 year')`,
      [`payment_${randomUUID()}`, member.workspaceId, `OLD${Date.now().toString().slice(-12)}`],
    );
    const order = await checkout(member.workspaceId, "monthly");
    await payments.recordPayment(paidNotice(order.merchantTradeNo, 199));
    // Made renewing by hand, as ECPay's 定期定額 orders of ADR 0082 were.
    await clientPool.query("update public.subscriptions set status = 'active' where workspace_id = $1", [member.workspaceId]);
    // Another plan while one renews: refused before anything is recorded.
    expect(await payments.startCheckout(member.workspaceId, "yearly")).toEqual({ kind: "has-plan" });
    const renewal = (times: string) => signed({
      MerchantID: CONFIG.merchantId, MerchantTradeNo: order.merchantTradeNo, RtnCode: "1", RtnMsg: "OK",
      PeriodType: "M", Frequency: "1", ExecTimes: "99", Amount: "199", TotalSuccessTimes: times,
    });
    clock = new Date("2026-12-10T04:00:00Z");
    expect(await payments.recordRenewal(renewal("2"))).toBe("1|OK");
    expect(await payments.recordRenewal(renewal("2"))).toBe("1|OK");
    expect(await payments.recordRenewal({ ...renewal("3"), CheckMacValue: "0".repeat(64) })).toBeNull();
    expect((await points.summary()).subscription?.currentPeriodEnd.toISOString().slice(0, 10)).toBe("2027-01-20");
    expect(await payments.cancelPlan(member.workspaceId)).toBe("canceled");
    expect(cancelled).toContain(order.merchantTradeNo);
    expect((await points.summary()).subscription).toMatchObject({ status: "canceled" });
    expect(await payments.cancelPlan(member.workspaceId)).toBe("no-plan");
    clock = new Date("2026-11-17T04:00:00Z");
  });
});
