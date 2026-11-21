import type { Metadata } from "next";
import { LoginPanel } from "@/features/auth/components/login-panel";
import { getSafeReturnPath } from "@/features/auth/safe-return-path";

export const metadata: Metadata = {
  title: "Log in — Electronic Wardrobe",
  description: "Sign in to your private wardrobe archive.",
};

export const instant = false;

interface LoginPageProps {
  readonly searchParams: Promise<{
    readonly next?: string | string[];
    readonly reason?: string | string[];
  }>;
}

const reasonMessages: Record<string, string> = {
  session: "Your session has ended. Sign in again to continue.",
  unavailable: "Sign-in is temporarily unavailable. Please try again.",
  "not-configured": "Sign-in has not been configured for this environment yet.",
  // From /auth/callback (ADR 0094).
  "sign-in-retry": "Sign-in did not finish, perhaps because it took a while or the link expired. Please try again.",
  "link-elsewhere": "Your email is confirmed. The link was opened in another browser: sign in here with your password, or ask for a new email link.",
};

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams;
  const reason = Array.isArray(params.reason) ? params.reason[0] : params.reason;
  return (
    <LoginPanel
      returnPath={getSafeReturnPath(params.next)}
      initialNotice={reason ? reasonMessages[reason] : undefined}
    />
  );
}
