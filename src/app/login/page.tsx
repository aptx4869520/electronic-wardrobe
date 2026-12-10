import type { Metadata } from "next";
import { LoginPanel } from "@/features/auth/components/login-panel";
import { getSafeReturnPath } from "@/features/auth/safe-return-path";
import { normalizeInviteCode } from "@/features/friends/invite-code";

export const metadata: Metadata = {
  title: "Log in — Ordrobe",
  description: "Sign in to your private wardrobe archive.",
};

export const instant = false;

interface LoginPageProps {
  readonly searchParams: Promise<{
    readonly next?: string | string[];
    readonly reason?: string | string[];
    // A referral code from a member's sign-up link (ADR 0110).
    readonly ref?: string | string[];
  }>;
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams;
  const reason = Array.isArray(params.reason) ? params.reason[0] : params.reason;
  const ref = Array.isArray(params.ref) ? params.ref[0] : params.ref;
  return (
    <LoginPanel
      returnPath={getSafeReturnPath(params.next)}
      reason={reason}
      referralCode={ref ? normalizeInviteCode(ref) ?? undefined : undefined}
    />
  );
}
