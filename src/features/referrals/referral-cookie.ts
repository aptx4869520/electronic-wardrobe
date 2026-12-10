import { normalizeInviteCode } from "@/features/friends/invite-code";

// The referral code typed while signing up, kept for the way through Google, GitHub or an email link and
// back (ADR 0110). Not a secret, and read only when an account has just been made.
export const REFERRAL_COOKIE = "ordrobe-referral";
const HOUR_SECONDS = 3600;

// An empty code clears an earlier one.
export function referralCookie(code: string | null, secure: boolean): string {
  const value = code ? normalizeInviteCode(code) : null;
  return `${REFERRAL_COOKIE}=${value ?? ""}; Path=/; Max-Age=${value ? HOUR_SECONDS : 0}; SameSite=Lax${secure ? "; Secure" : ""}`;
}

// In the browser, as the sign-up leaves the page.
export function keepReferralCode(code: string | null): void {
  document.cookie = referralCookie(code, window.location.protocol === "https:");
}
