import { randomUUID } from "node:crypto";
import { FREE_POINTS, monthKey, PASSES, passOf, PLANS, type PlanProduct } from "@/features/credits/pricing";
import type { SqlTransaction, TransactionRunner } from "@/lib/server/database/transaction";

// A member's points (ADR 0082): an append-only ledger, credit_entries. Every function here runs inside
// the caller's transaction, so a try-on is recorded and paid for together or not at all. Writers lock
// the member's workspace row first, so two requests at once never both spend the last points.

export interface PointBalance {
  readonly plan: number;
  readonly paid: number;
  readonly total: number;
}

export interface LiveSubscription {
  readonly id: string;
  readonly plan: PlanProduct;
  readonly status: "active" | "canceled";
  readonly currentPeriodEnd: Date;
}

type Pool = "plan" | "paid";
type Reason = "signup_grant" | "monthly_grant" | "subscription_grant" | "purchase" | "spend" | "refund" | "adjustment" | "referral_bonus";

async function insertEntry(
  transaction: SqlTransaction,
  workspaceId: string,
  entry: { readonly pool: Pool; readonly delta: number; readonly reason: Reason; readonly reference: string; readonly at?: Date },
): Promise<boolean> {
  if (entry.delta === 0) return false;
  // `at`: the time the caller works in, so a month's grant is found in the month it was given.
  const result = await transaction.query(
    `insert into public.credit_entries (id, workspace_id, pool, delta, reason, reference, created_at)
     values ($1, $2, $3, $4, $5, $6, coalesce($7::timestamptz, now()))
     on conflict (workspace_id, reason, reference, pool) do nothing`,
    [`credit_${randomUUID()}`, workspaceId, entry.pool, entry.delta, entry.reason, entry.reference, entry.at ?? null],
  );
  return (result.rowCount ?? 0) > 0;
}

export async function lockWorkspace(transaction: SqlTransaction, workspaceId: string): Promise<void> {
  await transaction.query("select id from public.workspaces where id = $1 for update", [workspaceId]);
}

export async function readBalance(transaction: SqlTransaction, workspaceId: string): Promise<PointBalance> {
  const result = await transaction.query<{ pool: Pool; sum: string }>(
    "select pool, coalesce(sum(delta), 0) as sum from public.credit_entries where workspace_id = $1 group by pool",
    [workspaceId],
  );
  const of = (pool: Pool) => Number(result.rows.find((row) => row.pool === pool)?.sum ?? 0);
  const plan = of("plan");
  const paid = of("paid");
  return { plan, paid, total: plan + paid };
}

// Whether the workspace has ever paid for a pass (ADR 0102): until it has, the Standard pass's first
// month is at the first-month price.
export async function hasPaidForPass(transaction: SqlTransaction, workspaceId: string): Promise<boolean> {
  const result = await transaction.query(
    "select 1 from public.payments where workspace_id = $1 and status = 'paid' and product = any($2::text[]) limit 1",
    [workspaceId, PLANS.map((plan) => plan.product)],
  );
  return result.rows.length > 0;
}

// The member's plan while its points still come: active, or canceled with time left on it.
export async function readLiveSubscription(transaction: SqlTransaction, workspaceId: string, now: Date): Promise<LiveSubscription | null> {
  const result = await transaction.query<{ id: string; plan: LiveSubscription["plan"]; status: LiveSubscription["status"]; current_period_end: Date }>(
    `select id, plan, status, current_period_end from public.subscriptions
      where workspace_id = $1 and current_period_end > $2
      order by (status = 'active') desc, current_period_end desc limit 1`,
    [workspaceId, now],
  );
  const row = result.rows[0];
  return row ? { id: row.id, plan: row.plan, status: row.status, currentPeriodEnd: row.current_period_end } : null;
}

// A prepaid plan's months still to come, counting the one under way: 1 in its last month. Each value
// is one month of points (ADR 0084), so a plan bought for N months gives N grants, whenever in a
// calendar month it starts, and buying another month moves the count up by one more grant.
export function monthsLeft(now: Date, end: Date): number {
  for (let months = 1; months < 1200; months += 1) {
    const at = new Date(now);
    at.setUTCMonth(at.getUTCMonth() + months);
    if (at >= end) return months;
  }
  return 1200;
}

// Gives what is due and not yet given: the sign-up points once, then each month either a pass's
// allowance (plan points filled up to it, ADR 0099) or the free top-up. Call with the workspace locked.
export async function grantDue(transaction: SqlTransaction, workspaceId: string, now: Date): Promise<void> {
  await insertEntry(transaction, workspaceId, { pool: "plan", delta: FREE_POINTS.signup, reason: "signup_grant", reference: "signup", at: now });
  const month = monthKey(now);
  const subscription = await readLiveSubscription(transaction, workspaceId, now);
  const { plan } = await readBalance(transaction, workspaceId);
  if (subscription) {
    // Once a month: plan points filled up to the pass's allowance, so unused ones do not pile up.
    // A renewing plan (定期定額, before ADR 0084) counts calendar months; a prepaid one its months left.
    // Plus and Pro name their pass too, so moving up mid-month fills up to the new allowance at once
    // (Standard keeps the references from before ADR 0099).
    const tier = passOf(subscription.plan);
    const pass = tier === "standard" ? "" : `${tier}:`;
    const reference = subscription.status === "active"
      ? `${subscription.id}:${pass}${month}`
      : `${subscription.id}:${pass}left${monthsLeft(now, subscription.currentPeriodEnd)}`;
    const given = await transaction.query(
      "select 1 from public.credit_entries where workspace_id = $1 and reason = 'subscription_grant' and reference = $2",
      [workspaceId, reference],
    );
    if (given.rowCount) return;
    const due = Math.max(0, PASSES[tier].points - plan);
    await insertEntry(transaction, workspaceId, { pool: "plan", delta: due, reason: "subscription_grant", reference, at: now });
    return;
  }
  const given = await transaction.query(
    "select 1 from public.credit_entries where workspace_id = $1 and reason in ('monthly_grant', 'signup_grant') and created_at >= date_trunc('month', $2::timestamptz at time zone 'Asia/Taipei') at time zone 'Asia/Taipei'",
    [workspaceId, now],
  );
  // The month a member signs up, the sign-up points are that month's.
  if (given.rowCount) return;
  const due = Math.max(0, FREE_POINTS.monthlyTopUp - plan);
  await insertEntry(transaction, workspaceId, { pool: "plan", delta: due, reason: "monthly_grant", reference: month, at: now });
}

export type SpendResult = { readonly kind: "spent"; readonly balance: PointBalance } | { readonly kind: "short"; readonly balance: PointBalance };

// Spends `cost` points for `reference` (plan points first), or reports the member is short. Locks the
// workspace and gives what is due first.
export async function spendPoints(
  transaction: SqlTransaction,
  workspaceId: string,
  cost: number,
  reference: string,
  now: Date,
): Promise<SpendResult> {
  await lockWorkspace(transaction, workspaceId);
  await grantDue(transaction, workspaceId, now);
  const balance = await readBalance(transaction, workspaceId);
  if (cost <= 0) return { kind: "spent", balance };
  if (balance.total < cost) return { kind: "short", balance };
  const fromPlan = Math.min(Math.max(balance.plan, 0), cost);
  await insertEntry(transaction, workspaceId, { pool: "plan", delta: -fromPlan, reason: "spend", reference, at: now });
  await insertEntry(transaction, workspaceId, { pool: "paid", delta: -(cost - fromPlan), reason: "spend", reference, at: now });
  return { kind: "spent", balance: await readBalance(transaction, workspaceId) };
}

// Gives back every spend whose reference starts with `prefix` that was not given back yet, to the
// pool it came from (a failed picture costs FASHN nothing, so it costs the member nothing).
export async function refundPoints(transaction: SqlTransaction, workspaceId: string, prefix: string): Promise<number> {
  const result = await transaction.query<{ delta: number }>(
    `insert into public.credit_entries (id, workspace_id, pool, delta, reason, reference)
     select 'credit_' || gen_random_uuid()::text, spent.workspace_id, spent.pool, -spent.delta, 'refund', spent.reference
       from public.credit_entries spent
      where spent.workspace_id = $1 and spent.reason = 'spend' and starts_with(spent.reference, $2)
     on conflict (workspace_id, reason, reference, pool) do update set delta = excluded.delta
       where credit_entries.delta < excluded.delta
     returning delta`,
    [workspaceId, prefix],
  );
  return result.rows.reduce((sum, row) => sum + Number(row.delta), 0);
}

// Settle only the still-unrefunded reservation. Paid points are returned before plan points.
// Caller completes the job via compare-and-set in this same transaction, so repeated polls cannot
// issue another refund. Failure still raises each refund to its original spend via refundPoints.
export async function settleReservedPoints(transaction: SqlTransaction, workspaceId: string, prefix: string, cost: number): Promise<void> {
  if (!Number.isInteger(cost) || cost < 0) throw new Error("Invalid settled cost");
  await lockWorkspace(transaction, workspaceId);
  const spends = await transaction.query<{ reference: string; pool: "plan" | "paid"; spent: number; refunded: number }>(
    `select s.reference, s.pool, -s.delta as spent, coalesce(r.delta, 0) as refunded
       from public.credit_entries s left join public.credit_entries r
         on r.workspace_id = s.workspace_id and r.reason = 'refund' and r.reference = s.reference and r.pool = s.pool
      where s.workspace_id = $1 and s.reason = 'spend' and starts_with(s.reference, $2)
      order by case when s.pool = 'paid' then 0 else 1 end, s.created_at desc`, [workspaceId, prefix]);
  const reserved = spends.rows.reduce((n, row) => n + Number(row.spent) - Number(row.refunded), 0);
  if (reserved < cost) throw new Error("Settlement exceeds reservation");
  let remaining = reserved - cost;
  for (const row of spends.rows) {
    const give = Math.min(remaining, Number(row.spent) - Number(row.refunded));
    if (give <= 0) continue;
    await transaction.query(
      `insert into public.credit_entries (id, workspace_id, pool, delta, reason, reference)
       values ($1, $2, $3, $4, 'refund', $5)
       on conflict (workspace_id, reason, reference, pool) do update set delta = excluded.delta
         where credit_entries.delta < excluded.delta`,
      [`credit_${randomUUID()}`, workspaceId, row.pool, Number(row.refunded) + give, row.reference]);
    remaining -= give;
  }
}

// Bought points, once per payment.
export async function addPurchasedPoints(transaction: SqlTransaction, workspaceId: string, points: number, paymentId: string): Promise<boolean> {
  return insertEntry(transaction, workspaceId, { pool: "paid", delta: points, reason: "purchase", reference: paymentId });
}

// For coming in with a referral code (ADR 0110), each part once. Kept with bought points: plan points are
// only filled up to an allowance, which would swallow them.
export async function addReferralBonus(transaction: SqlTransaction, workspaceId: string, points: number, part: "signup" | "first-purchase"): Promise<boolean> {
  return insertEntry(transaction, workspaceId, { pool: "paid", delta: points, reason: "referral_bonus", reference: part });
}

export interface PointEntry {
  readonly delta: number;
  readonly reason: Reason;
  readonly reference: string;
  readonly createdAt: Date;
}

export interface PointSummary {
  readonly balance: PointBalance;
  readonly subscription: LiveSubscription | null;
  readonly recent: readonly PointEntry[];
}

// What a member sees of their points: the balance (after giving what is due), their plan and the
// latest entries (a spend and its pools shown as one).
export function createPostgresPointsReader(run: TransactionRunner, workspaceId: string, now: () => Date = () => new Date()) {
  return {
    async balance(): Promise<PointBalance> {
      return run(async (transaction) => {
        await lockWorkspace(transaction, workspaceId);
        await grantDue(transaction, workspaceId, now());
        return readBalance(transaction, workspaceId);
      });
    },
    async summary(limit = 20): Promise<PointSummary> {
      return run(async (transaction) => {
        await lockWorkspace(transaction, workspaceId);
        await grantDue(transaction, workspaceId, now());
        const recent = await transaction.query<{ delta: string; reason: Reason; reference: string; created_at: Date }>(
          `select sum(delta) as delta, reason, reference, max(created_at) as created_at
             from public.credit_entries where workspace_id = $1
            group by reason, reference order by max(created_at) desc limit $2`,
          [workspaceId, limit],
        );
        return {
          balance: await readBalance(transaction, workspaceId),
          subscription: await readLiveSubscription(transaction, workspaceId, now()),
          recent: recent.rows.map((row) => ({ delta: Number(row.delta), reason: row.reason, reference: row.reference, createdAt: row.created_at })),
        };
      });
    },
  };
}

export type PointsReader = ReturnType<typeof createPostgresPointsReader>;

// Spending outside a try-on (an uploaded photo): each call its own transaction.
export interface PointsAccount {
  spend(cost: number, reference: string): Promise<{ readonly ok: boolean; readonly balance: number }>;
  refund(reference: string): Promise<void>;
}

export function createPostgresPointsAccount(run: TransactionRunner, workspaceId: string, now: () => Date = () => new Date()): PointsAccount {
  return {
    async spend(cost, reference) {
      return run(async (transaction) => {
        const result = await spendPoints(transaction, workspaceId, cost, reference, now());
        return { ok: result.kind === "spent", balance: result.balance.total };
      });
    },
    async refund(reference) {
      await run((transaction) => refundPoints(transaction, workspaceId, reference));
    },
  };
}
