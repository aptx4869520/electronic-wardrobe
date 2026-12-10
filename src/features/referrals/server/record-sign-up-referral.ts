import "server-only";
import { cookies } from "next/headers";
import { REFERRAL_COOKIE } from "@/features/referrals/referral-cookie";
import { canStillBeReferred, recordReferral, referralCodeFrom } from "@/features/referrals/referrals";
import { runPostgresTransaction } from "@/lib/server/database/postgres";
import { referralCodeOf } from "@/lib/supabase-auth/admin";

// At sign-in, for an account made moments ago: ties it to the referral code it signed up with (ADR 0110).
// The code kept with the account itself comes first (an email link may be opened in another browser), then
// this browser's cookie (Google and GitHub carry nothing of ours). Never throws; sign-in goes on without it.
export async function recordSignUpReferral(member: { readonly appUserId: string; readonly workspaceId: string }, authUserId: string): Promise<void> {
  try {
    if (!await runPostgresTransaction((transaction) => canStillBeReferred(transaction, member.appUserId))) return;
    const store = await cookies();
    const code = referralCodeFrom(await referralCodeOf(authUserId).catch(() => null)) ?? referralCodeFrom(store.get(REFERRAL_COOKIE)?.value);
    if (!code) return;
    await runPostgresTransaction((transaction) => recordReferral(transaction, member, code));
    store.delete(REFERRAL_COOKIE);
  } catch (error) {
    console.warn("Referral not recorded:", (error as Error)?.name, (error as Error)?.message);
  }
}
