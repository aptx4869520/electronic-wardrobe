import { randomBytes, randomUUID } from "node:crypto";
import { addPurchasedPoints, hasPaidForPass, lockWorkspace, readLiveSubscription } from "@/features/credits/credit-ledger";
import { FIRST_MONTH, OFFERS, priceFor, vipPackPoints, type PlanProduct, type Product } from "@/features/credits/pricing";
import { readLiveVip, vipSpentThisMonth } from "@/features/credits/vip-grants";
import { giveFirstPurchaseBonus } from "@/features/referrals/referrals";
import type { TransactionRunner } from "@/lib/server/database/transaction";
import {
  cancelRecurring,
  checkoutForm,
  ECPAY_ACK,
  isSignedByEcpay,
  type CheckoutForm,
  type EcpayConfig,
} from "@/lib/server/payments/ecpay";

// Buying points and plans with ECPay (ADR 0082). A checkout is recorded as pending, the member's
// browser posts the signed form to ECPay, and points come only from a notification signed with our
// key whose amount matches the order: from ECPay's server (ReturnURL), or from the result the browser
// brings back (OrderResultURL). Both go through `recordPayment`, which counts a payment once.
//
// Plans are prepaid (ADR 0084): one payment for a month or a year, never charged again. A plan row
// is stored with status 'canceled' (no more charges), its points coming until current_period_end.
// Rows with status 'active' are the 定期定額 plans of ADR 0082, still renewed and cancelled here.

// A 定期定額 plan's points keep coming this long after a charge was due, while ECPay retries a card.
const RENEWAL_GRACE_MS = 3 * 24 * 60 * 60 * 1000;

export type CheckoutResult =
  | { readonly kind: "form"; readonly form: CheckoutForm; readonly merchantTradeNo: string }
  // A member whose 定期定額 plan still renews (ADR 0082) buys another only after cancelling it.
  | { readonly kind: "has-plan" }
  // The pack would pass the month's cap on VIP packs (ADR 0110).
  | { readonly kind: "vip-cap" };

export type PaymentStatus = "pending" | "paid" | "failed";

// A payment that this notification turned into paid: given once, whichever of ECPay's notice and the
// member's browser comes first, so a receipt can follow it exactly once.
export interface NewlyPaid {
  readonly workspaceId: string;
  readonly merchantTradeNo: string;
  readonly product: Product;
  readonly amountNtd: number;
  // A pack's points as the order was made (a VIP's are more than the list's); null for a plan.
  readonly points: number | null;
  readonly paidAt: Date;
  // A plan's points now come until then.
  readonly planUntil: Date | null;
}

export interface MemberPayment {
  readonly merchantTradeNo: string;
  readonly product: Product;
  readonly amountNtd: number;
  readonly points: number | null;
  readonly status: PaymentStatus;
  readonly paidAt: Date | null;
}

export interface PaymentServiceDependencies {
  readonly run: TransactionRunner;
  readonly config: EcpayConfig;
  // The site's address, for the URLs ECPay posts to and sends the browser back to.
  readonly baseUrl: string;
  readonly fetch?: typeof fetch;
  readonly now?: () => Date;
}

// "EW" + 18 letters and digits: unique, and within ECPay's 20.
export function newMerchantTradeNo(now: Date): string {
  const time = now.getTime().toString(36).toUpperCase().padStart(9, "0").slice(-9);
  const random = randomBytes(9).toString("base64").replace(/[^A-Za-z0-9]/g, "").padEnd(9, "0").slice(0, 9);
  return `EW${time}${random}`;
}

const addPeriod = (from: Date, period: "month" | "year", times: number) => {
  const next = new Date(from);
  if (period === "month") next.setUTCMonth(next.getUTCMonth() + times);
  else next.setUTCFullYear(next.getUTCFullYear() + times);
  return next;
};

interface PaymentRow {
  readonly id: string;
  readonly workspace_id: string;
  readonly merchant_trade_no: string;
  readonly product: Product;
  readonly amount_ntd: number;
  readonly points: number | null;
  readonly vip_grant_id: string | null;
  readonly status: PaymentStatus;
  readonly paid_at: Date | null;
}

// What a pack order gives: the points it was made with, or the list's for orders before ADR 0110.
function packPoints(payment: Pick<PaymentRow, "product" | "points">): number | null {
  const offer = OFFERS[payment.product];
  return offer.kind === "pack" ? payment.points ?? offer.points : null;
}

export function createPaymentService(dependencies: PaymentServiceDependencies) {
  const { run, config } = dependencies;
  const now = dependencies.now ?? (() => new Date());
  const doFetch = dependencies.fetch ?? fetch;
  const url = (path: string) => new URL(path, dependencies.baseUrl).toString();

  return {
    // Records a pending order and returns the signed form the browser posts to ECPay.
    async startCheckout(workspaceId: string, product: Product): Promise<CheckoutResult> {
      const offer = OFFERS[product];
      const at = now();
      const merchantTradeNo = newMerchantTradeNo(at);
      const order = await run(async (transaction) => {
        await lockWorkspace(transaction, workspaceId);
        if (offer.kind === "plan") {
          const live = await readLiveSubscription(transaction, workspaceId, at);
          if (live?.status === "active") return { kind: "has-plan" as const };
        }
        const vip = offer.kind === "pack" ? await readLiveVip(transaction, workspaceId, at) : null;
        if (vip && await vipSpentThisMonth(transaction, workspaceId, at) + offer.priceNtd > vip.monthlyCapNtd) return { kind: "vip-cap" as const };
        const points = offer.kind !== "pack" ? null : vip ? vipPackPoints(offer.priceNtd, vip.feePercent) : offer.points;
        // The first-month offer (ADR 0102): the order keeps the price it was made at, so ECPay's
        // amount check and the receipt follow it.
        const firstPass = product === FIRST_MONTH.product && !(await hasPaidForPass(transaction, workspaceId));
        const amount = priceFor(product, firstPass);
        await transaction.query(
          `insert into public.payments (id, workspace_id, provider, merchant_trade_no, product, amount_ntd, points, vip_grant_id)
           values ($1, $2, 'ecpay', $3, $4, $5, $6, $7)`,
          [`payment_${randomUUID()}`, workspaceId, merchantTradeNo, product, amount, points, vip?.id ?? null],
        );
        return { kind: "made" as const, amountNtd: amount, points };
      });
      if (order.kind !== "made") return order;
      const { amountNtd, points } = order;
      const form = checkoutForm({
        merchantTradeNo,
        at,
        amountNtd,
        itemName: `Ordrobe ${points === null ? offer.name : `${points} points`}${amountNtd !== offer.priceNtd ? " · first month" : ""}`,
        tradeDesc: "Ordrobe points",
        returnUrl: url("/api/payments/ecpay/notify"),
        orderResultUrl: url("/api/payments/ecpay/result"),
        clientBackUrl: url("/plans"),
      }, config);
      return { kind: "form", form, merchantTradeNo };
    },

    // A payment's result from ECPay. Returns what to answer ECPay ("1|OK" once handled, even for a
    // declined card, so it stops posting) and the order it was for, or null when the signature,
    // order or amount is wrong.
    async recordPayment(params: Readonly<Record<string, string>>): Promise<{ readonly ack: string; readonly merchantTradeNo: string; readonly newlyPaid?: NewlyPaid } | null> {
      if (!isSignedByEcpay(params, config) || params.MerchantID !== config.merchantId) return null;
      const merchantTradeNo = params.MerchantTradeNo ?? "";
      const paid = params.RtnCode === "1";
      // A payment simulated from ECPay's merchant site is real only on the test environment.
      const simulated = params.SimulatePaid === "1";
      return run(async (transaction) => {
        const found = await transaction.query<PaymentRow>(
          `select id, workspace_id, merchant_trade_no, product, amount_ntd, points, vip_grant_id, status, paid_at
             from public.payments where merchant_trade_no = $1 for update`,
          [merchantTradeNo],
        );
        const payment = found.rows[0];
        if (!payment) return null;
        if (paid && Number(params.TradeAmt) !== payment.amount_ntd) {
          console.warn("ECPay amount does not match the order:", merchantTradeNo);
          return null;
        }
        if (payment.status === "paid") return { ack: ECPAY_ACK, merchantTradeNo };
        if (!paid || (simulated && !config.stage)) {
          await transaction.query(
            `update public.payments set status = 'failed', provider_trade_no = $2, provider_message = $3,
                    simulated = $4, updated_at = now() where id = $1`,
            [payment.id, params.TradeNo ?? null, (params.RtnMsg ?? "").slice(0, 200), simulated],
          );
          return { ack: ECPAY_ACK, merchantTradeNo };
        }
        const paidAt = now();
        await lockWorkspace(transaction, payment.workspace_id);
        await transaction.query(
          `update public.payments set status = 'paid', paid_at = $2, provider_trade_no = $3, provider_message = $4,
                  simulated = $5, updated_at = now() where id = $1`,
          [payment.id, paidAt, params.TradeNo ?? null, (params.RtnMsg ?? "").slice(0, 200), simulated],
        );
        const offer = OFFERS[payment.product];
        let planUntil: Date | null = null;
        if (offer.kind === "pack") {
          await addPurchasedPoints(transaction, payment.workspace_id, packPoints(payment) ?? offer.points, payment.id);
        } else {
          // Prepaid: a plan with time left runs on for the period bought after its end (one row, so
          // its points keep their count of months left); otherwise a new plan starts now.
          const current = await transaction.query<{ id: string; current_period_end: Date }>(
            `select id, current_period_end from public.subscriptions
              where workspace_id = $1 and status = 'canceled' and current_period_end > $2
              order by current_period_end desc limit 1 for update`,
            [payment.workspace_id, paidAt],
          );
          const extend = current.rows[0];
          planUntil = addPeriod(extend ? extend.current_period_end : paidAt, offer.period, 1);
          if (extend) {
            await transaction.query(
              "update public.subscriptions set plan = $2, current_period_end = $3, updated_at = now() where id = $1",
              [extend.id, offer.product, planUntil],
            );
          } else {
            await transaction.query(
              `insert into public.subscriptions (id, workspace_id, plan, status, payment_id, current_period_end)
               values ($1, $2, $3, 'canceled', $4, $5)`,
              [`subscription_${randomUUID()}`, payment.workspace_id, offer.product, payment.id, planUntil],
            );
          }
        }
        // Only a payment at the usual price: the first-month offer and VIP packs leave nothing to give from.
        if (payment.vip_grant_id === null && payment.amount_ntd === offer.priceNtd) {
          await giveFirstPurchaseBonus(transaction, payment.workspace_id);
        }
        return {
          ack: ECPAY_ACK,
          merchantTradeNo,
          newlyPaid: {
            workspaceId: payment.workspace_id, merchantTradeNo, product: payment.product,
            amountNtd: payment.amount_ntd, points: packPoints(payment), paidAt, planUntil,
          },
        };
      });
    },

    // A 定期定額 charge after the first (PeriodReturnURL, ADR 0082 plans only): each success keeps the plan's points
    // coming one more period from when it began. Null when the signature or order is wrong.
    async recordRenewal(params: Readonly<Record<string, string>>): Promise<string | null> {
      if (!isSignedByEcpay(params, config) || params.MerchantID !== config.merchantId) return null;
      return run(async (transaction) => {
        const found = await transaction.query<{ id: string; plan: PlanProduct; charges: number; paid_at: Date; amount_ntd: number }>(
          `select s.id, s.plan, s.charges, p.paid_at, p.amount_ntd
             from public.subscriptions s join public.payments p on p.id = s.payment_id
            where p.merchant_trade_no = $1 for update of s`,
          [params.MerchantTradeNo ?? ""],
        );
        const subscription = found.rows[0];
        if (!subscription) return null;
        const charges = Number(params.TotalSuccessTimes);
        const amount = Number(params.Amount ?? params.amount ?? subscription.amount_ntd);
        if (params.RtnCode !== "1" || !Number.isInteger(charges) || charges <= subscription.charges || amount !== subscription.amount_ntd) {
          if (params.RtnCode !== "1") console.warn("ECPay recurring charge declined:", params.MerchantTradeNo, params.RtnMsg);
          return ECPAY_ACK;
        }
        const offer = OFFERS[subscription.plan];
        const period = offer.kind === "plan" ? offer.period : "month";
        await transaction.query(
          "update public.subscriptions set charges = $2, current_period_end = $3, updated_at = now() where id = $1",
          [subscription.id, charges, new Date(addPeriod(subscription.paid_at, period, charges).getTime() + RENEWAL_GRACE_MS)],
        );
        return ECPAY_ACK;
      });
    },

    // One of the member's orders (only theirs).
    async payment(workspaceId: string, merchantTradeNo: string): Promise<MemberPayment | null> {
      return run(async (transaction) => {
        const found = await transaction.query<PaymentRow>(
          `select id, workspace_id, merchant_trade_no, product, amount_ntd, points, vip_grant_id, status, paid_at
             from public.payments where workspace_id = $1 and merchant_trade_no = $2`,
          [workspaceId, merchantTradeNo],
        );
        const row = found.rows[0];
        return row
          ? { merchantTradeNo: row.merchant_trade_no, product: row.product, amountNtd: row.amount_ntd, points: packPoints(row), status: row.status, paidAt: row.paid_at }
          : null;
      });
    },

    // Stops a 定期定額 plan (ADR 0082) from renewing; its points continue until the period paid for ends.
    async cancelPlan(workspaceId: string): Promise<"canceled" | "no-plan" | "failed"> {
      const live = await run(async (transaction) => {
        const found = await transaction.query<{ id: string; merchant_trade_no: string }>(
          `select s.id, p.merchant_trade_no from public.subscriptions s join public.payments p on p.id = s.payment_id
            where s.workspace_id = $1 and s.status = 'active'`,
          [workspaceId],
        );
        return found.rows[0] ?? null;
      });
      if (!live) return "no-plan";
      const result = await cancelRecurring(live.merchant_trade_no, config, doFetch, now).catch((error: unknown) => {
        console.warn("ECPay cancel failed:", (error as Error)?.message);
        return { ok: false as const, code: "network", message: "" };
      });
      if (!result.ok) {
        console.warn("ECPay refused to cancel:", result.code, result.message);
        return "failed";
      }
      await run((transaction) => transaction.query(
        "update public.subscriptions set status = 'canceled', canceled_at = now(), updated_at = now() where id = $1 and status = 'active'",
        [live.id],
      ));
      return "canceled";
    },
  };
}

export type PaymentService = ReturnType<typeof createPaymentService>;
