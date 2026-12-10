"use server";

import { referralCodeExists, referralCodeFrom } from "@/features/referrals/referrals";
import { runPostgresTransaction } from "@/lib/server/database/postgres";

// Whether a typed referral code is anyone's, for the sign-up page. It never says whose; "unavailable"
// (the database is out of reach) lets the sign-up go on.
export async function checkReferralCode(typed: unknown): Promise<"known" | "not-found" | "unavailable"> {
  const code = referralCodeFrom(typed);
  if (!code) return "not-found";
  try {
    return await runPostgresTransaction((transaction) => referralCodeExists(transaction, code)) ? "known" : "not-found";
  } catch {
    return "unavailable";
  }
}
