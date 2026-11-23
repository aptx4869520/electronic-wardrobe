import type { Metadata } from "next";
import { LoginPanel } from "@/features/auth/components/login-panel";
import { getSafeReturnPath } from "@/features/auth/safe-return-path";

export const metadata: Metadata = {
  title: "Log in — Ordrobe",
  description: "Sign in to your private wardrobe archive.",
};

export const instant = false;

interface LoginPageProps {
  readonly searchParams: Promise<{
    readonly next?: string | string[];
    readonly reason?: string | string[];
  }>;
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams;
  const reason = Array.isArray(params.reason) ? params.reason[0] : params.reason;
  return (
    <LoginPanel
      returnPath={getSafeReturnPath(params.next)}
      reason={reason}
    />
  );
}
