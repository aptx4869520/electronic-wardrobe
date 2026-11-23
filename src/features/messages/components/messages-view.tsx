"use client";

import Link from "next/link";
import { useCallback, useState } from "react";
import { FriendFace } from "@/features/friends/components/friend-face";
import {
  listConversations,
  type ConversationView,
  type ThreadView,
} from "@/features/messages/actions/messages";
import { useInboxRing } from "@/features/messages/client/inbox-ring";
import { ChatThread, useDayLabel } from "@/features/messages/components/chat-thread";
import { useMessages } from "@/i18n/client";
import styles from "@/features/messages/components/messages-view.module.css";

// /messages (ADR 0095): the conversations on the left and the open one on the right; on a phone one at
// a time. The list follows the doorbell too.

export function previewOf(c: Pick<ConversationView, "lastBody" | "lastKind" | "lastFromMe">, t: ReturnType<typeof useMessages>["people"]["messages"]) {
  if (c.lastBody === null) return "";
  const text = c.lastKind === "text" ? c.lastBody : c.lastBody || t.sharedA[c.lastKind];
  return c.lastFromMe ? t.you(text) : text;
}

export function MessagesView({ conversations: initial, openWith, thread }: {
  readonly conversations: readonly ConversationView[];
  readonly openWith: string | null;
  readonly thread: ThreadView | null;
}) {
  const t = useMessages().people.messages;
  const { time, day, sameDay } = useDayLabel();
  const [conversations, setConversations] = useState(initial);

  const reload = useCallback(() => {
    void listConversations().catch(() => null).then((list) => { if (list) setConversations(list); });
  }, []);
  useInboxRing(reload);

  const list = (
    <aside className={styles.list} aria-label={t.conversations}>
      <h1 className={styles.title}>{t.title}</h1>
      {conversations.length === 0 ? (
        <p className={styles.empty}>{t.empty} <Link href="/friends">{t.toFriends}</Link></p>
      ) : (
        <ul>
          {conversations.map((c) => (
            <li key={c.other.id}>
              <Link href={`/messages?with=${c.other.id}`} className={styles.row} aria-current={c.other.id === openWith ? "page" : undefined}>
                <FriendFace name={c.other.name} avatarUrl={c.other.avatarUrl} characterUrl={c.other.characterUrl} size="large" />
                <span className={styles.rowText}>
                  <span className={styles.rowName}>{c.other.name}</span>
                  <span className={styles.rowLast} data-unread={c.unread > 0 || undefined}>{previewOf(c, t)}</span>
                </span>
                <span className={styles.rowSide}>
                  {c.lastAt ? <span className={styles.rowTime}>{sameDay(new Date(c.lastAt), new Date()) ? time(c.lastAt) : day(c.lastAt)}</span> : null}
                  {c.unread > 0 ? <span className={styles.badge} aria-label={t.unread(c.unread)}>{c.unread > 99 ? "99+" : c.unread}</span> : null}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </aside>
  );

  return (
    <div className={styles.page} data-open={openWith ? true : undefined}>
      {list}
      <section className={styles.thread} aria-label={thread?.other.name ?? t.title}>
        {!openWith ? <p className={styles.pick}>{t.pick}</p> : !thread ? <p className={styles.pick}>{t.notFound}</p> : (
          <>
            <header className={styles.threadHead}>
              <Link href="/messages" className={styles.back} aria-label={t.back}>‹</Link>
              <Link href={`/friends?user=${thread.other.id}`} className={styles.who}>
                <FriendFace name={thread.other.name} avatarUrl={thread.other.avatarUrl} characterUrl={thread.other.characterUrl} size="small" />
                <span>{thread.other.name}</span>
              </Link>
            </header>
            <ChatThread otherId={openWith} initial={thread} onSent={reload} onThread={reload} />
          </>
        )}
      </section>
    </div>
  );
}
