import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getPersonalWorkspaceSession } from "@/features/auth/personal-workspace-session";
import { InviteCard, InviteMissing } from "@/features/friends/components/invite-card";
import { createPostgresFriendRepository } from "@/features/friends/repositories/postgres-friend-repository";
import { WardrobeUnavailable } from "@/features/wardrobe/components/wardrobe-unavailable";
import { runPostgresTransaction } from "@/lib/server/database/postgres";

export const metadata: Metadata = {
  title: "Friend invite — Electronic Wardrobe",
  description: "Accept a friend's invite to share wardrobes.",
};

export const instant = false;

interface InviteProps {
  readonly searchParams: Promise<{ readonly code?: string | string[]; readonly pass?: string | string[] }>;
}

const PASS_PATTERN = /^[A-Za-z0-9_-]{22}$/;

// /invite?code=<code>[&pass=<pass>]: someone's invite (ADR 0023); `pass` comes from a QR code shown on
// their screen and, while fresh, makes you friends at once (addendum 2026-10-24).
export default async function InviteRoute({ searchParams }: InviteProps) {
  const params = await searchParams;
  const code = Array.isArray(params.code) ? params.code[0] : params.code;
  if (!code) return <InviteMissing />;
  const asked = Array.isArray(params.pass) ? params.pass[0] : params.pass;
  const pass = asked && PASS_PATTERN.test(asked) ? asked : null;
  const session = await getPersonalWorkspaceSession();
  if (session.kind === "unauthenticated" || session.kind === "auth-not-configured") {
    const back = `/invite?code=${encodeURIComponent(code)}${pass ? `&pass=${pass}` : ""}`;
    redirect(`/login?next=${encodeURIComponent(back)}`);
  }
  if (session.kind !== "authenticated") return <WardrobeUnavailable reason="unavailable" />;

  const inviter = await createPostgresFriendRepository(runPostgresTransaction, session.context.appUserId)
    .findByInviteCode(code, pass);
  if (!inviter) return <InviteMissing />;
  if (inviter.id === session.context.appUserId) redirect("/friends");
  return (
    <InviteCard code={code} pass={pass} instant={inviter.instant} name={inviter.displayName} avatarUrl={inviter.avatarUrl} />
  );
}
