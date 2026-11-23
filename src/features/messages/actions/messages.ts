"use server";

import { isAdmin } from "@/features/admin/admin-access";
import { getPersonalWorkspaceSession } from "@/features/auth/personal-workspace-session";
import { MESSAGE_MAX_LENGTH } from "@/features/messages/message-limits";
import {
  createPostgresMessageRepository,
  SHARE_KINDS,
  type ChatMessage,
  type MessageKind,
  type MessageRepository,
  type ShareKind,
} from "@/features/messages/repositories/postgres-message-repository";
import { ringInbox } from "@/features/messages/server/doorbell";
import { canShare, personalWorkspaces, resolveShares, shareChoices, type ShareView } from "@/features/messages/server/shares";
import { runPostgresTransaction } from "@/lib/server/database/postgres";

// Friend chat actions (ADR 0095). The member acting comes from the verified session only; the client
// sends the other member's id, the text and, for a share, which of their own things; the server checks
// the share is theirs and shareable, and the repository decides whether sending is allowed.

const ID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;

export interface MessageView {
  readonly id: string;
  readonly fromMe: boolean;
  readonly kind: MessageKind;
  readonly body: string;
  readonly createdAt: string;
  // For a share: what it shows now (or that it is gone).
  readonly share?: ShareView;
}

export interface ChatPersonView {
  readonly id: string;
  readonly name: string;
  readonly avatarUrl: string | null;
  readonly characterUrl: string | null;
}

export interface ThreadView {
  readonly other: ChatPersonView;
  readonly canSend: boolean;
  readonly messages: readonly MessageView[];
  readonly hasEarlier: boolean;
}

export interface ConversationView {
  readonly other: ChatPersonView;
  readonly lastId: string | null;
  readonly lastBody: string | null;
  readonly lastKind: MessageKind;
  readonly lastFromMe: boolean;
  readonly lastAt: string | null;
  readonly unread: number;
}

export type SendMessageResult =
  | { readonly ok: true; readonly message: MessageView }
  | { readonly ok: false; readonly reason: "sign-in-required" | "not-allowed" | "too-fast" | "invalid" | "failed" };

interface Member {
  readonly messages: MessageRepository;
  readonly appUserId: string;
  readonly workspaceId: string;
}

async function asMember<Result>(act: (member: Member) => Promise<Result>): Promise<Result | "sign-in-required" | "failed"> {
  const session = await getPersonalWorkspaceSession();
  if (session.kind === "unauthenticated" || session.kind === "auth-not-configured") return "sign-in-required";
  if (session.kind !== "authenticated") return "failed";
  try {
    return await act({
      messages: createPostgresMessageRepository(runPostgresTransaction, session.context.appUserId, { isAdmin: isAdmin(session.viewer) }),
      appUserId: session.context.appUserId,
      workspaceId: session.context.workspaceId,
    });
  } catch (error) {
    console.warn("Messages failed:", (error as Error)?.name, (error as Error)?.message);
    return "failed";
  }
}

const personOf = (person: { id: string; displayName: string; avatarUrl: string | null; characterUrl: string | null }): ChatPersonView => ({
  id: person.id, name: person.displayName, avatarUrl: person.avatarUrl, characterUrl: person.characterUrl,
});

const isShare = (kind: MessageKind): kind is ShareKind => kind !== "text";

// Messages with what their shares show now; each sender's shares are read from their own wardrobe.
async function viewsOf(messages: readonly ChatMessage[], me: string, other: string): Promise<MessageView[]> {
  const shares = messages.filter((message) => isShare(message.kind) && message.refId);
  const owners = shares.length > 0 ? await personalWorkspaces([me, other]) : new Map();
  const [mine, theirs] = await Promise.all([true, false].map((fromMe) => resolveShares(
    owners.get(fromMe ? me : other),
    shares.filter((message) => message.fromMe === fromMe).map((message) => ({ kind: message.kind as ShareKind, refId: message.refId! })),
  ).catch(() => new Map<string, ShareView>())));
  return messages.map((message) => {
    const base = { id: message.id, fromMe: message.fromMe, kind: message.kind, body: message.body, createdAt: message.createdAt.toISOString() };
    if (!isShare(message.kind) || !message.refId) return base;
    const share = (message.fromMe ? mine : theirs).get(`${message.kind}:${message.refId}`) ?? { kind: message.kind, gone: true as const };
    return { ...base, share };
  });
}

const conversationOf = (c: Awaited<ReturnType<MessageRepository["conversations"]>>[number]): ConversationView => ({
  other: personOf(c.other),
  lastId: c.lastMessage?.id ?? null,
  lastBody: c.lastMessage?.body ?? null,
  lastKind: c.lastMessage?.kind ?? "text",
  lastFromMe: c.lastMessage?.fromMe ?? false,
  lastAt: c.lastMessage?.at.toISOString() ?? null,
  unread: c.unread,
});

export async function listConversations(): Promise<readonly ConversationView[] | null> {
  const result = await asMember(({ messages }) => messages.conversations());
  return typeof result === "string" ? null : result.map(conversationOf);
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
  const result = await asMember(async ({ messages, appUserId }) => {
    const thread = await messages.thread(otherId, cursor);
    if (!thread) return null;
    if (!cursor) await messages.markRead(otherId);
    return {
      other: personOf(thread.other),
      canSend: thread.canSend,
      messages: await viewsOf(thread.messages, appUserId, otherId),
      hasEarlier: thread.hasEarlier,
    };
  });
  return !result || typeof result === "string" ? null : result;
}

export async function sendMessage(otherId: unknown, body: unknown, share: unknown = null): Promise<SendMessageResult> {
  if (typeof otherId !== "string" || !ID_PATTERN.test(otherId)) return { ok: false, reason: "invalid" };
  if (typeof body !== "string" || body.length > MESSAGE_MAX_LENGTH * 2) return { ok: false, reason: "invalid" };
  let ref: { kind: ShareKind; refId: string } | null = null;
  if (share !== null) {
    const value = share as { kind?: unknown; refId?: unknown };
    if (!SHARE_KINDS.includes(value?.kind as ShareKind) || typeof value.refId !== "string" || !ID_PATTERN.test(value.refId)) {
      return { ok: false, reason: "invalid" };
    }
    ref = { kind: value.kind as ShareKind, refId: value.refId };
  }
  const result = await asMember(async ({ messages, appUserId, workspaceId }) => {
    // Only one's own thing, and only one friends may see.
    if (ref && !(await canShare({ appUserId, workspaceId }, ref))) return { kind: "invalid" as const };
    const sent = await messages.send(otherId, body, ref);
    if (sent.kind !== "sent") return sent;
    return { ...sent, view: (await viewsOf([sent.message], appUserId, otherId))[0] };
  });
  if (typeof result === "string") return { ok: false, reason: result };
  if (result.kind !== "sent") return { ok: false, reason: result.kind };
  await ringInbox(result.recipientSubject);
  return { ok: true, message: result.view };
}

export async function markThreadRead(otherId: unknown): Promise<void> {
  if (typeof otherId !== "string" || !ID_PATTERN.test(otherId)) return;
  await asMember(({ messages }) => messages.markRead(otherId));
}

export interface MessageInbox {
  readonly unread: number;
  // Conversations with something unread from the other side, newest first (pop-up and dock heads).
  readonly waiting: readonly ConversationView[];
}

// For the header menu, the pop-up and the chat dock.
export async function getMessageInbox(): Promise<MessageInbox | null> {
  const result = await asMember(async ({ messages }) => {
    const [unread, conversations] = await Promise.all([messages.unreadCount(), messages.conversations()]);
    const waiting = conversations.filter((c) => c.unread > 0 && c.lastMessage && !c.lastMessage.fromMe).map(conversationOf);
    return { unread, waiting };
  });
  return typeof result === "string" ? null : result;
}

// The "+" picker: the member's looks and pieces friends may see. Photos come from listSavedPhotos.
export async function getShareChoices() {
  const result = await asMember(({ appUserId, workspaceId }) => shareChoices({ appUserId, workspaceId }));
  return typeof result === "string" ? null : result;
}
