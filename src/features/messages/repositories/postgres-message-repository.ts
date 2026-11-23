import { randomUUID } from "node:crypto";
import { MESSAGE_MAX_LENGTH, MESSAGES_PER_MINUTE } from "@/features/messages/message-limits";
import type { SqlTransaction, TransactionRunner } from "@/lib/server/database/transaction";

// Friend chat, phase 1 (ADR 0095). Every call is made as one signed-in member (`viewerId`, the verified
// app user) and reaches only conversations that member is part of. A conversation is found by the other
// member's id. Who may send is decided here on every send: friends, or an administrator (and the member
// they wrote to, in that conversation), never across a block. Nothing is deleted when a friendship ends:
// the conversation stays readable for both.

export const THREAD_PAGE_SIZE = 50;
const LIST_LIMIT = 100;

export interface ChatPerson {
  readonly id: string;
  readonly displayName: string;
  readonly avatarUrl: string | null;
  readonly characterUrl: string | null;
}

export type ShareKind = "look" | "piece" | "photo";
export type MessageKind = "text" | ShareKind;
export const SHARE_KINDS: readonly ShareKind[] = ["look", "piece", "photo"];

export interface ConversationSummary {
  readonly other: ChatPerson;
  readonly lastMessage: { readonly id: string; readonly body: string; readonly kind: MessageKind; readonly fromMe: boolean; readonly at: Date } | null;
  readonly unread: number;
}

export interface ChatMessage {
  readonly id: string;
  readonly fromMe: boolean;
  // Text, or one of the sender's looks, pieces or photos (ADR 0095 phase 2); `refId` says which.
  readonly kind: MessageKind;
  readonly refId: string | null;
  readonly body: string;
  readonly createdAt: Date;
}

export interface Thread {
  readonly other: ChatPerson;
  // False after unfriending or a block: the conversation is read-only (ADR 0095 item 1).
  readonly canSend: boolean;
  // Oldest first.
  readonly messages: readonly ChatMessage[];
  readonly hasEarlier: boolean;
}

export type SendResult =
  | { readonly kind: "sent"; readonly message: ChatMessage; readonly recipientSubject: string | null }
  | { readonly kind: "not-allowed" | "too-fast" | "invalid" };

export interface MessageRepository {
  conversations(): Promise<readonly ConversationSummary[]>;
  // The conversation with `otherId`, or an empty one with a friend; null when there is nothing to show.
  thread(otherId: string, before?: { readonly at: Date; readonly id: string } | null): Promise<Thread | null>;
  // A share must already be checked as the viewer's own and shareable (see actions/messages.ts).
  send(otherId: string, body: string, share?: { readonly kind: ShareKind; readonly refId: string } | null): Promise<SendResult>;
  // Marks everything in the conversation with `otherId` as read.
  markRead(otherId: string): Promise<void>;
  unreadCount(): Promise<number>;
}

const ID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;

// Keeps line breaks, drops other control characters, and trims.
export function cleanMessage(body: string): string {
  return body.replace(/\r\n?/g, "\n").replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, "").trim();
}

const pair = (a: string, b: string) => (a < b ? [a, b] as const : [b, a] as const);

interface ConversationRow {
  readonly id: string;
  readonly member_a: string;
  readonly a_read_at: Date | null;
  readonly b_read_at: Date | null;
  readonly admin_id: string | null;
}

async function conversationWith(transaction: SqlTransaction, viewerId: string, otherId: string, lock = false) {
  const [a, b] = pair(viewerId, otherId);
  const result = await transaction.query<ConversationRow>(
    `select id, member_a, a_read_at, b_read_at, admin_id from public.conversations
      where member_a = $1 and member_b = $2 ${lock ? "for update" : ""}`,
    [a, b],
  );
  return result.rows[0] ?? null;
}

async function personOf(transaction: SqlTransaction, userId: string): Promise<ChatPerson | null> {
  const result = await transaction.query<{ id: string; display_name: string; avatar_url: string | null; character_url: string | null }>(
    "select id, display_name, avatar_url, character_url from public.app_users where id = $1",
    [userId],
  );
  const row = result.rows[0];
  return row ? { id: row.id, displayName: row.display_name, avatarUrl: row.avatar_url, characterUrl: row.character_url } : null;
}

// Whether the viewer may write to `otherId` now.
async function maySend(
  transaction: SqlTransaction, viewerId: string, otherId: string, viewerIsAdmin: boolean, conversation: ConversationRow | null,
): Promise<boolean> {
  const result = await transaction.query<{ blocked: boolean; friends: boolean }>(
    `select exists (select 1 from public.user_blocks
                     where (blocker_id = $1 and blocked_id = $2) or (blocker_id = $2 and blocked_id = $1)) as blocked,
            exists (select 1 from public.friendships
                     where status = 'accepted'
                       and least(requester_id, addressee_id) = least($1, $2)
                       and greatest(requester_id, addressee_id) = greatest($1, $2)) as friends`,
    [viewerId, otherId],
  );
  const { blocked, friends } = result.rows[0];
  if (blocked) return false;
  // An administrator may write to anyone; the member may answer the administrator who wrote to them.
  return friends || viewerIsAdmin || conversation?.admin_id === otherId;
}

export function createPostgresMessageRepository(
  run: TransactionRunner,
  viewerId: string,
  options: { readonly isAdmin?: boolean } = {},
): MessageRepository {
  const viewerIsAdmin = options.isAdmin === true;
  const usable = (otherId: string) => ID_PATTERN.test(otherId) && otherId !== viewerId;

  return {
    async conversations() {
      return run(async (transaction) => {
        const result = await transaction.query<{
          other_id: string; display_name: string; avatar_url: string | null; character_url: string | null;
          last_id: string | null; body: string | null; kind: MessageKind | null; sender_id: string | null; sent_at: Date | null; unread: string;
        }>(
          `select other.id as other_id, other.display_name, other.avatar_url, other.character_url,
                  last.id as last_id, last.body, last.kind, last.sender_id, last.created_at as sent_at,
                  (select count(*) from public.messages m
                    where m.conversation_id = c.id and m.sender_id <> $1
                      and m.created_at > coalesce(case when c.member_a = $1 then c.a_read_at else c.b_read_at end, '-infinity')) as unread
             from public.conversations c
             join public.app_users other on other.id = case when c.member_a = $1 then c.member_b else c.member_a end
             left join lateral (select id, body, kind, sender_id, created_at from public.messages
                                 where conversation_id = c.id order by created_at desc, id desc limit 1) last on true
            where (c.member_a = $1 or c.member_b = $1) and c.last_message_at is not null
            order by c.last_message_at desc
            limit ${LIST_LIMIT}`,
          [viewerId],
        );
        return result.rows.map((row) => ({
          other: { id: row.other_id, displayName: row.display_name, avatarUrl: row.avatar_url, characterUrl: row.character_url },
          lastMessage: row.body !== null && row.sent_at
            ? { id: row.last_id ?? "", body: row.body, kind: row.kind ?? "text", fromMe: row.sender_id === viewerId, at: row.sent_at }
            : null,
          unread: Number(row.unread),
        }));
      });
    },

    async thread(otherId, before = null) {
      if (!usable(otherId)) return null;
      return run(async (transaction) => {
        const other = await personOf(transaction, otherId);
        if (!other) return null;
        const conversation = await conversationWith(transaction, viewerId, otherId);
        const canSend = await maySend(transaction, viewerId, otherId, viewerIsAdmin, conversation);
        // No conversation yet: shown only to someone who may start one.
        if (!conversation) return canSend ? { other, canSend, messages: [], hasEarlier: false } : null;
        // Paged by the time as the browser has it (milliseconds), so the cursor it sends back is exact.
        const result = await transaction.query<{ id: string; sender_id: string; kind: MessageKind; ref_id: string | null; body: string; created_at: Date }>(
          `select id, sender_id, kind, ref_id, body, created_at from public.messages
            where conversation_id = $1
              and ($2::timestamptz is null or (date_trunc('milliseconds', created_at), id) < ($2::timestamptz, $3::text))
            order by date_trunc('milliseconds', created_at) desc, id desc
            limit ${THREAD_PAGE_SIZE + 1}`,
          [conversation.id, before?.at ?? null, before?.id ?? ""],
        );
        const rows = result.rows.slice(0, THREAD_PAGE_SIZE).reverse();
        return {
          other,
          canSend,
          messages: rows.map((row) => ({
            id: row.id, fromMe: row.sender_id === viewerId, kind: row.kind, refId: row.ref_id, body: row.body, createdAt: row.created_at,
          })),
          hasEarlier: result.rows.length > THREAD_PAGE_SIZE,
        };
      });
    },

    async send(otherId, rawBody, share = null) {
      const body = cleanMessage(rawBody);
      const validShare = share && SHARE_KINDS.includes(share.kind) && ID_PATTERN.test(share.refId);
      if (share && !validShare) return { kind: "invalid" };
      if (!usable(otherId) || (!share && body.length === 0) || body.length > MESSAGE_MAX_LENGTH) return { kind: "invalid" };
      return run(async (transaction) => {
        if (!(await personOf(transaction, otherId))) return { kind: "invalid" } as const;
        const [a, b] = pair(viewerId, otherId);
        // Allowed first, so a refused send leaves nothing behind.
        const existing = await conversationWith(transaction, viewerId, otherId, true);
        if (!(await maySend(transaction, viewerId, otherId, viewerIsAdmin, existing))) return { kind: "not-allowed" } as const;
        // One row per pair, made on the first message (two first messages at once: one insert wins).
        if (!existing) {
          await transaction.query(
            `insert into public.conversations (id, member_a, member_b) values ($1, $2, $3)
             on conflict (member_a, member_b) do nothing`,
            [`cnv_${randomUUID()}`, a, b],
          );
        }
        const conversation = existing ?? await conversationWith(transaction, viewerId, otherId, true);
        if (!conversation) return { kind: "invalid" } as const;
        const recent = await transaction.query<{ n: string }>(
          "select count(*) as n from public.messages where sender_id = $1 and created_at > now() - interval '1 minute'",
          [viewerId],
        );
        if (Number(recent.rows[0].n) >= MESSAGES_PER_MINUTE) return { kind: "too-fast" } as const;
        const inserted = await transaction.query<{ id: string; created_at: Date }>(
          `insert into public.messages (id, conversation_id, sender_id, kind, ref_id, body) values ($1, $2, $3, $4, $5, $6)
           returning id, created_at`,
          [`msg_${randomUUID()}`, conversation.id, viewerId, share?.kind ?? "text", share?.refId ?? null, body],
        );
        const message = inserted.rows[0];
        const mine = conversation.member_a === viewerId ? "a_read_at" : "b_read_at";
        // The sender has read their own message. An administrator writing opens the way back. The time is
        // taken from the row itself: Postgres keeps microseconds, a JavaScript Date only milliseconds.
        await transaction.query(
          `update public.conversations c
              set last_message_at = m.created_at, ${mine} = m.created_at,
                  admin_id = case when $3 then $4 else c.admin_id end
             from public.messages m
            where c.id = $1 and m.id = $2`,
          [conversation.id, message.id, viewerIsAdmin, viewerId],
        );
        const subject = await transaction.query<{ provider_subject: string }>(
          "select provider_subject from public.auth_identities where app_user_id = $1 and provider = 'supabase' limit 1",
          [otherId],
        );
        return {
          kind: "sent",
          message: { id: message.id, fromMe: true, kind: share?.kind ?? "text", refId: share?.refId ?? null, body, createdAt: message.created_at },
          recipientSubject: subject.rows[0]?.provider_subject ?? null,
        } as const;
      });
    },

    async markRead(otherId) {
      if (!usable(otherId)) return;
      const [a, b] = pair(viewerId, otherId);
      const mine = a === viewerId ? "a_read_at" : "b_read_at";
      await run((transaction) => transaction.query(
        `update public.conversations set ${mine} = greatest(coalesce(${mine}, '-infinity'), last_message_at)
          where member_a = $1 and member_b = $2 and last_message_at is not null`,
        [a, b],
      ));
    },

    async unreadCount() {
      return run(async (transaction) => {
        const result = await transaction.query<{ n: string }>(
          `select count(*) as n from public.conversations c
             join public.messages m on m.conversation_id = c.id
            where (c.member_a = $1 or c.member_b = $1) and m.sender_id <> $1
              and m.created_at > coalesce(case when c.member_a = $1 then c.a_read_at else c.b_read_at end, '-infinity')`,
          [viewerId],
        );
        return Number(result.rows[0].n);
      });
    },
  };
}
