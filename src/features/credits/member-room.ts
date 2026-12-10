import { isFull, limitOf, passOf, type MemberTier, type RoomKind } from "@/features/credits/pricing";
import { readLiveSubscription } from "@/features/credits/credit-ledger";
import { readLiveVip } from "@/features/credits/vip-grants";
import type { SqlTransaction, TransactionRunner } from "@/lib/server/database/transaction";

// Whether a member may add one more piece, packing list or wish (ADR 0102). Their tier is their live
// pass, or free; samples are not counted. Checked just before adding, outside the add's own
// transaction, so two adds at the same moment can pass one over: a soft limit, never a lost record.

export type Room = { readonly kind: "ok" } | { readonly kind: "full"; readonly limit: number; readonly tier: MemberTier };

const COUNT_SQL: Readonly<Record<RoomKind, string>> = {
  // Archived pieces do not count (owner, 2026-11-26).
  pieces: "select count(*)::int as n from public.garments where workspace_id = $1 and not is_sample and archived_at is null",
  packingLists: "select count(*)::int as n from public.packing_lists where workspace_id = $1",
  wishes: "select count(*)::int as n from public.wishes where workspace_id = $1",
  bodies: "select count(*)::int as n from public.member_bodies where workspace_id = $1",
};

export async function memberTier(transaction: SqlTransaction, workspaceId: string, now: Date = new Date()): Promise<MemberTier> {
  // VIP opens everything Pro has (ADR 0110), whatever pass the member holds.
  if (await readLiveVip(transaction, workspaceId, now)) return "pro";
  const live = await readLiveSubscription(transaction, workspaceId, now);
  return live ? passOf(live.plan) : "free";
}

// `unlimited` is an account with no limits at all (TRY_ON_UNLIMITED_EMAILS, the owner's own).
export async function roomFor(run: TransactionRunner, workspaceId: string, kind: RoomKind, unlimited: boolean): Promise<Room> {
  if (unlimited) return { kind: "ok" };
  return run(async (transaction) => {
    const tier = await memberTier(transaction, workspaceId);
    if (limitOf(tier, kind) === null) return { kind: "ok" } as const;
    const counted = await transaction.query<{ n: number }>(COUNT_SQL[kind], [workspaceId]);
    const count = Number(counted.rows[0]?.n ?? 0);
    return isFull(tier, kind, count) ? { kind: "full", limit: limitOf(tier, kind) ?? 0, tier } : { kind: "ok" } as const;
  });
}
