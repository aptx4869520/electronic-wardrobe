import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getPersonalWorkspaceSession } from "@/features/auth/personal-workspace-session";
import { listConversations, openThread } from "@/features/messages/actions/messages";
import { MessagesView } from "@/features/messages/components/messages-view";
import { WardrobeUnavailable } from "@/features/wardrobe/components/wardrobe-unavailable";

export const metadata: Metadata = {
  title: "Messages — Ordrobe",
  description: "Conversations with your friends.",
};

const ID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;

// /messages: the conversation list, and /messages?with=<member id> opens one (ADR 0095). Members only.
async function CurrentMessages({ searchParams }: { readonly searchParams: Promise<{ with?: string | string[] }> }) {
  const params = await searchParams;
  const asked = Array.isArray(params.with) ? params.with[0] : params.with;
  const otherId = asked && ID_PATTERN.test(asked) ? asked : null;
  const session = await getPersonalWorkspaceSession();
  if (session.kind === "unauthenticated" || session.kind === "auth-not-configured") {
    redirect(`/login?next=${encodeURIComponent(otherId ? `/messages?with=${otherId}` : "/messages")}&reason=session`);
  }
  if (session.kind !== "authenticated") return <WardrobeUnavailable reason="unavailable" />;
  const [conversations, thread] = await Promise.all([listConversations(), otherId ? openThread(otherId) : Promise.resolve(null)]);
  if (conversations === null) return <WardrobeUnavailable reason="unavailable" />;
  return <MessagesView key={otherId ?? ""} conversations={conversations} openWith={otherId} thread={thread} />;
}

export default function MessagesRoute({ searchParams }: { readonly searchParams: Promise<{ with?: string | string[] }> }) {
  return (
    <Suspense fallback={null}>
      <CurrentMessages searchParams={searchParams} />
    </Suspense>
  );
}
