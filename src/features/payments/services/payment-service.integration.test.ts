import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { bootstrapPersonalWorkspace, type AuthorizedPersonalWorkspaceContext } from "@/features/auth/services/bootstrap-personal-workspace";
import { createPostgresPointsAccount, createPostgresPointsReader } from "@/features/credits/credit-ledger";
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
