"use server";

import { isAdmin } from "@/features/admin/admin-access";
import { getPersonalWorkspaceSession } from "@/features/auth/personal-workspace-session";
import { MESSAGE_MAX_LENGTH } from "@/features/messages/message-limits";
import {
  createPostgresMessageRepository,
  type MessageRepository,
} from "@/features/messages/repositories/postgres-message-repository";
import { ringInbox } from "@/features/messages/server/doorbell";
import { runPostgresTransaction } from "@/lib/server/database/postgres";

// Friend chat actions (ADR 0095). The member acting comes from the verified session only; the client
// sends the other member's id and the text, and the repository decides whether sending is allowed.

const ID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;

export interface MessageView {
  readonly id: string;
  readonly fromMe: boolean;
  readonly body: string;
  readonly createdAt: string;
}

export interface ThreadView {
  readonly other: { readonly id: string; readonly name: string; readonly avatarUrl: string | null; readonly characterUrl: string | null };
  readonly canSend: boolean;
  readonly messages: readonly MessageView[];
  readonly hasEarlier: boolean;
}

export interface ConversationView {
  readonly other: ThreadView["other"];
  readonly lastBody: string | null;
  readonly lastFromMe: boolean;
  readonly lastAt: string | null;
  readonly unread: number;
}

export type SendMessageResult =
  | { readonly ok: true; readonly message: MessageView }
  | { readonly ok: false; readonly reason: "sign-in-required" | "not-allowed" | "too-fast" | "invalid" | "failed" };

async function asMember<Result>(act: (messages: MessageRepository) => Promise<Result>): Promise<Result | "sign-in-required" | "failed"> {
  const session = await getPersonalWorkspaceSession();
  if (session.kind === "unauthenticated" || session.kind === "auth-not-configured") return "sign-in-required";
  if (session.kind !== "authenticated") return "failed";
  try {
    return await act(createPostgresMessageRepository(runPostgresTransaction, session.context.appUserId, { isAdmin: isAdmin(session.viewer) }));
  } catch (error) {
    console.warn("Messages failed:", (error as Error)?.name, (error as Error)?.message);
    return "failed";
  }
}

const viewOf = (message: { id: string; fromMe: boolean; body: string; createdAt: Date }): MessageView => ({
  id: message.id, fromMe: message.fromMe, body: message.body, createdAt: message.createdAt.toISOString(),
});

export async function listConversations(): Promise<readonly ConversationView[] | null> {
  const result = await asMember((messages) => messages.conversations());
  if (typeof result === "string") return null;
  return result.map((c) => ({
    other: { id: c.other.id, name: c.other.displayName, avatarUrl: c.other.avatarUrl, characterUrl: c.other.characterUrl },
    lastBody: c.lastMessage?.body ?? null,
    lastFromMe: c.lastMessage?.fromMe ?? false,
    lastAt: c.lastMessage?.at.toISOString() ?? null,
    unread: c.unread,
  }));
}

// The conversation with a member, marked read. `before` (an earlier message's time and id) pages back.
export async function openThread(otherId: unknown, before: unknown = null): Promise<ThreadView | null> {
  if (typeof otherId !== "string" || !ID_PATTERN.test(otherId)) return null;
  let cursor: { at: Date; id: string } | null = null;
  if (before !== null) {
    const value = before as { at?: unknown; id?: unknown };
    const at = typeof value?.at === "string" ? new Date(value.at) : null;
    if (!at || Number.isNaN(at.getTime()) || typeof value.id !== "string" || !ID_PATTERN.test(value.id)) return null;
    cursor = { at, id: value.id };
  }
  const result = await asMember(async (messages) => {
    const thread = await messages.thread(otherId, cursor);
    if (thread && !cursor) await messages.markRead(otherId);
    return thread;
  });
  if (!result || typeof result === "string") return null;
  return {
    other: { id: result.other.id, name: result.other.displayName, avatarUrl: result.other.avatarUrl, characterUrl: result.other.characterUrl },
    canSend: result.canSend,
    messages: result.messages.map(viewOf),
    hasEarlier: result.hasEarlier,
  };
}

export async function sendMessage(otherId: unknown, body: unknown): Promise<SendMessageResult> {
  if (typeof otherId !== "string" || !ID_PATTERN.test(otherId)) return { ok: false, reason: "invalid" };
  if (typeof body !== "string" || body.length > MESSAGE_MAX_LENGTH * 2) return { ok: false, reason: "invalid" };
  const result = await asMember((messages) => messages.send(otherId, body));
  if (typeof result === "string") return { ok: false, reason: result };
  if (result.kind !== "sent") return { ok: false, reason: result.kind };
  await ringInbox(result.recipientSubject);
  return { ok: true, message: viewOf(result.message) };
}

export async function markThreadRead(otherId: unknown): Promise<void> {
  if (typeof otherId !== "string" || !ID_PATTERN.test(otherId)) return;
  await asMember((messages) => messages.markRead(otherId));
}

// For the header menu: how many messages wait.
export async function getMessageInbox(): Promise<{ readonly unread: number } | null> {
  const result = await asMember((messages) => messages.unreadCount());
  return typeof result === "number" ? { unread: result } : null;
}
