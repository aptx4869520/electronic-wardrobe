import { randomUUID } from "node:crypto";
import { lockWorkspace } from "@/features/credits/credit-ledger";
import type { SqlTransaction } from "@/lib/server/database/transaction";

// VIP (ADR 0110), given by an administrator until a date. Rows are history: a change closes the open one
// and adds another. Callers check who may do this.

export interface VipGrant {
  readonly id: string;
  readonly feePercent: number;
  readonly monthlyCapNtd: number;
  readonly endsAt: Date;
}

export interface VipTerms {
  // From now; null keeps the end the member already has, for a change of fee, cap or note only.
  readonly days: number | null;
  readonly feePercent: number;
  readonly monthlyCapNtd: number;
  readonly note: string;
}

const DAY_MS = 86_400_000;

// The member's VIP now; null once it has ended or been taken back.
export async function readLiveVip(transaction: SqlTransaction, workspaceId: string, now: Date): Promise<VipGrant | null> {
  const result = await transaction.query<{ id: string; fee_percent: number; monthly_cap_ntd: number; ends_at: Date }>(
    `select id, fee_percent, monthly_cap_ntd, ends_at from public.vip_grants
      where workspace_id = $1 and revoked_at is null and starts_at <= $2 and ends_at > $2`,
    [workspaceId, now],
  );
  const row = result.rows[0];
  return row ? { id: row.id, feePercent: row.fee_percent, monthlyCapNtd: row.monthly_cap_ntd, endsAt: row.ends_at } : null;
}

// NT$ of VIP packs paid for this month (Asia/Taipei), under any of the member's grants.
export async function vipSpentThisMonth(transaction: SqlTransaction, workspaceId: string, now: Date): Promise<number> {
  const result = await transaction.query<{ sum: string }>(
    `select coalesce(sum(amount_ntd), 0) as sum from public.payments
      where workspace_id = $1 and status = 'paid' and vip_grant_id is not null
        and paid_at >= date_trunc('month', $2::timestamptz at time zone 'Asia/Taipei') at time zone 'Asia/Taipei'`,
    [workspaceId, now],
  );
  return Number(result.rows[0]?.sum ?? 0);
}

async function closeOpen(transaction: SqlTransaction, workspaceId: string, adminId: string, now: Date): Promise<boolean> {
  const result = await transaction.query(
    "update public.vip_grants set revoked_at = $2, revoked_by = $3 where workspace_id = $1 and revoked_at is null",
    [workspaceId, now, adminId],
  );
  return (result.rowCount ?? 0) > 0;
}

// The member's own closet, or null when there is no such member.
async function workspaceOf(transaction: SqlTransaction, appUserId: string): Promise<string | null> {
  const result = await transaction.query<{ id: string }>(
    "select id from public.workspaces where created_by_app_user_id = $1 and kind = 'personal'",
    [appUserId],
  );
  return result.rows[0]?.id ?? null;
}

// VIP from now, replacing whatever the member had. False when there is no such member, or no end to keep.
export async function grantVip(transaction: SqlTransaction, appUserId: string, terms: VipTerms, adminId: string, now: Date): Promise<boolean> {
  const workspaceId = await workspaceOf(transaction, appUserId);
  if (!workspaceId) return false;
  await lockWorkspace(transaction, workspaceId);
  const endsAt = terms.days === null
    ? (await readLiveVip(transaction, workspaceId, now))?.endsAt
    : new Date(now.getTime() + terms.days * DAY_MS);
  if (!endsAt) return false;
  await closeOpen(transaction, workspaceId, adminId, now);
  await transaction.query(
    `insert into public.vip_grants (id, workspace_id, fee_percent, monthly_cap_ntd, note, starts_at, ends_at, granted_by)
     values ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [`vip_${randomUUID()}`, workspaceId, terms.feePercent, terms.monthlyCapNtd, terms.note, now, endsAt, adminId],
  );
  return true;
}

export async function revokeVip(transaction: SqlTransaction, appUserId: string, adminId: string, now: Date): Promise<boolean> {
  const workspaceId = await workspaceOf(transaction, appUserId);
  if (!workspaceId) return false;
  await lockWorkspace(transaction, workspaceId);
  return closeOpen(transaction, workspaceId, adminId, now);
}
