import { addReferralBonus, lockWorkspace } from "@/features/credits/credit-ledger";
import { REFERRAL_POINTS } from "@/features/credits/pricing";
import { INVITE_CODE_PATTERN, newInviteCode, normalizeInviteCode } from "@/features/friends/invite-code";
import type { SqlTransaction, TransactionRunner } from "@/lib/server/database/transaction";

// Referral codes (ADR 0110): written like friend codes but apart from them, since a friend code can be
// reset and makes friends. A new account keeps the code it came in with for good.

export const referralCodeFrom = (value: unknown): string | null => typeof value === "string" ? normalizeInviteCode(value) : null;

export interface MyReferrals {
  readonly code: string;
  // How many members came in with it.
  readonly joined: number;
}

// The member's code, made the first time it is asked for.
export async function readMyReferrals(run: TransactionRunner, appUserId: string): Promise<MyReferrals> {
  return run(async (transaction) => {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const found = await transaction.query<{ code: string; joined: string }>(
        `select code, (select count(*) from public.referrals r where r.referrer_app_user_id = c.app_user_id) as joined
           from public.referral_codes c where app_user_id = $1`,
        [appUserId],
      );
      const row = found.rows[0];
      if (row) return { code: row.code, joined: Number(row.joined) };
      // Either another member has this code (try another) or a second request made ours (read it).
      await transaction.query(
        "insert into public.referral_codes (app_user_id, code) values ($1, $2) on conflict do nothing",
        [appUserId, newInviteCode()],
      );
    }
    throw new Error("No free referral code");
  });
}

export async function referralCodeExists(transaction: SqlTransaction, code: string): Promise<boolean> {
  if (!INVITE_CODE_PATTERN.test(code)) return false;
  return ((await transaction.query("select 1 from public.referral_codes where code = $1", [code])).rowCount ?? 0) > 0;
}

// Only an account made within the hour, with no code yet. An hour rather than "just now": the first page can
// make the account a moment before the sign-in step that carries the code.
export async function canStillBeReferred(transaction: SqlTransaction, appUserId: string): Promise<boolean> {
  return ((await transaction.query(
    `select 1 from public.app_users u where u.id = $1 and u.created_at > now() - interval '1 hour'
        and not exists (select 1 from public.referrals r where r.referee_app_user_id = u.id)`,
    [appUserId],
  )).rowCount ?? 0) > 0;
}

// Ties a new account to whoever's code it came in with, and gives its welcome points. Once an account;
// nothing for an unknown code or the member's own. The caller checks canStillBeReferred.
export async function recordReferral(
  transaction: SqlTransaction,
  member: { readonly appUserId: string; readonly workspaceId: string },
  code: string,
): Promise<boolean> {
  const recorded = await transaction.query(
    `insert into public.referrals (referee_app_user_id, referrer_app_user_id, code)
     select $1, app_user_id, code from public.referral_codes where code = $2 and app_user_id <> $1
     on conflict (referee_app_user_id) do nothing`,
    [member.appUserId, code],
  );
  if (!recorded.rowCount) return false;
  await lockWorkspace(transaction, member.workspaceId);
  await addReferralBonus(transaction, member.workspaceId, REFERRAL_POINTS.signup, "signup");
  return true;
}

// The second part, with the first payment at the usual price; the ledger keeps it to once.
export async function giveFirstPurchaseBonus(transaction: SqlTransaction, workspaceId: string): Promise<void> {
  const referred = await transaction.query(
    `select 1 from public.referrals r join public.workspaces w on w.created_by_app_user_id = r.referee_app_user_id
      where w.id = $1 and w.kind = 'personal'`,
    [workspaceId],
  );
  if (referred.rowCount) await addReferralBonus(transaction, workspaceId, REFERRAL_POINTS.firstPurchase, "first-purchase");
}
