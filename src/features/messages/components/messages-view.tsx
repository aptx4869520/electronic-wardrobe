"use client";

import Link from "next/link";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { FriendFace } from "@/features/friends/components/friend-face";
import {
  listConversations,
  openThread,
  sendMessage,
  type ConversationView,
  type MessageView,
  type ThreadView,
} from "@/features/messages/actions/messages";
import { useInboxRing } from "@/features/messages/client/inbox-ring";
import { MESSAGE_MAX_LENGTH } from "@/features/messages/message-limits";
import { useLocale, useMessages } from "@/i18n/client";
import styles from "@/features/messages/components/messages-view.module.css";

// /messages (ADR 0095): the conversations on the left and the open one on the right; on a phone one at
// a time. New messages arrive by the doorbell: a ring makes the page ask the server again.

interface Pending extends MessageView { readonly pending: true }
type Shown = MessageView | Pending;

const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString();

function mergeMessages(kept: readonly Shown[], latest: readonly MessageView[]): Shown[] {
  const byId = new Map<string, Shown>();
  for (const message of kept) if (!("pending" in message)) byId.set(message.id, message);
  for (const message of latest) byId.set(message.id, message);
  const pending = kept.filter((message) => "pending" in message);
  return [...[...byId.values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id)), ...pending];
}

export function MessagesView({ conversations: initial, openWith, thread: initialThread }: {
  readonly conversations: readonly ConversationView[];
  readonly openWith: string | null;
  readonly thread: ThreadView | null;
}) {
  const t = useMessages().people.messages;
  const locale = useLocale();
  const [conversations, setConversations] = useState(initial);
  const [thread, setThread] = useState(initialThread);
  const [messages, setMessages] = useState<Shown[]>(() => [...(initialThread?.messages ?? [])]);
  const [hasEarlier, setHasEarlier] = useState(initialThread?.hasEarlier ?? false);
  const [draft, setDraft] = useState("");
  const [problem, setProblem] = useState("");
  const scroller = useRef<HTMLDivElement>(null);
  const stickToEnd = useRef(true);

  const time = useCallback((iso: string) => new Date(iso).toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" }), [locale]);
  const day = useCallback((iso: string) => {
    const date = new Date(iso);
    const now = new Date();
    if (sameDay(date, now)) return t.today;
    if (sameDay(date, new Date(now.getTime() - 86_400_000))) return t.yesterday;
    return date.toLocaleDateString(locale, { month: "long", day: "numeric", year: date.getFullYear() === now.getFullYear() ? undefined : "numeric" });
  }, [locale, t.today, t.yesterday]);

  // The menu's unread count changes once a conversation is opened.
  useEffect(() => { if (openWith) window.dispatchEvent(new Event("messages:read")); }, [openWith]);

  const refresh = useCallback(async () => {
    const [list, latest] = await Promise.all([
      listConversations().catch(() => null),
      openWith ? openThread(openWith).catch(() => null) : Promise.resolve(null),
    ]);
    if (list) setConversations(list);
    if (latest) {
      setThread(latest);
      setMessages((kept) => mergeMessages(kept, latest.messages));
      window.dispatchEvent(new Event("messages:read"));
    }
  }, [openWith]);
  useInboxRing(() => { void refresh(); });

  // Stay at the newest message unless the member scrolled up to read.
  useLayoutEffect(() => {
    const element = scroller.current;
    if (element && stickToEnd.current) element.scrollTop = element.scrollHeight;
  }, [messages]);

  async function earlier() {
    const first = messages.find((message) => !("pending" in message));
    if (!openWith || !first) return;
    const element = scroller.current;
    const fromBottom = element ? element.scrollHeight - element.scrollTop : 0;
    const page = await openThread(openWith, { at: first.createdAt, id: first.id }).catch(() => null);
    if (!page) return;
    stickToEnd.current = false;
    setMessages((kept) => mergeMessages(kept, page.messages));
    setHasEarlier(page.hasEarlier);
    requestAnimationFrame(() => { if (element) element.scrollTop = element.scrollHeight - fromBottom; });
  }

  async function send() {
    const body = draft.trim();
    if (!openWith || !body) return;
    if (body.length > MESSAGE_MAX_LENGTH) { setProblem(t.tooLong(MESSAGE_MAX_LENGTH)); return; }
    const pending: Pending = { id: `pending-${Date.now()}`, fromMe: true, body, createdAt: new Date().toISOString(), pending: true };
    stickToEnd.current = true;
    setDraft(""); setProblem("");
    setMessages((kept) => [...kept, pending]);
    const result = await sendMessage(openWith, body).catch(() => null);
    setMessages((kept) => kept.filter((message) => message.id !== pending.id));
    if (result?.ok) {
      setMessages((kept) => mergeMessages(kept, [result.message]));
      const list = await listConversations().catch(() => null);
      if (list) setConversations(list);
      return;
    }
    setDraft(body);
    const reason = result?.ok === false ? result.reason : "failed";
    setProblem(reason === "too-fast" ? t.tooFast : reason === "not-allowed" ? t.notAllowed : t.failed);
    if (reason === "not-allowed") setThread((current) => (current ? { ...current, canSend: false } : current));
  }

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
                  <span className={styles.rowLast} data-unread={c.unread > 0 || undefined}>
                    {c.lastBody === null ? "" : c.lastFromMe ? t.you(c.lastBody) : c.lastBody}
                  </span>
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

  let pane;
  if (!openWith) {
    pane = <p className={styles.pick}>{t.pick}</p>;
  } else if (!thread) {
    pane = <p className={styles.pick}>{t.notFound}</p>;
  } else {
    pane = (
      <>
        <header className={styles.threadHead}>
          <Link href="/messages" className={styles.back} aria-label={t.back}>‹</Link>
          <Link href={`/friends?user=${thread.other.id}`} className={styles.who}>
            <FriendFace name={thread.other.name} avatarUrl={thread.other.avatarUrl} characterUrl={thread.other.characterUrl} size="small" />
            <span>{thread.other.name}</span>
          </Link>
        </header>
        <div
          className={styles.messages}
          ref={scroller}
          onScroll={(event) => {
            const element = event.currentTarget;
            stickToEnd.current = element.scrollHeight - element.scrollTop - element.clientHeight < 40;
          }}
        >
          {hasEarlier ? <button type="button" className={styles.earlier} onClick={() => void earlier()}>{t.earlier}</button> : null}
          {messages.length === 0 ? <p className={styles.first}>{t.first(thread.other.name)}</p> : null}
          {messages.map((message, index) => {
            const previous = messages[index - 1];
            const newDay = !previous || !sameDay(new Date(previous.createdAt), new Date(message.createdAt));
            return (
              <div key={message.id} className={styles.item}>
                {newDay ? <p className={styles.day}>{day(message.createdAt)}</p> : null}
                <div className={styles.bubbleRow} data-mine={message.fromMe || undefined}>
                  <p className={styles.bubble} data-pending={"pending" in message || undefined}>{message.body}</p>
                  <time className={styles.time} dateTime={message.createdAt}>{"pending" in message ? t.sending : time(message.createdAt)}</time>
                </div>
              </div>
            );
          })}
        </div>
        {thread.canSend ? (
          <form className={styles.composer} onSubmit={(event) => { event.preventDefault(); void send(); }}>
            <textarea
              value={draft}
              rows={1}
              maxLength={MESSAGE_MAX_LENGTH}
              placeholder={t.placeholder}
              aria-label={t.placeholder}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => {
                // Enter sends; Shift+Enter starts a new line; typing with an input method is left alone.
                if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                  event.preventDefault();
                  void send();
                }
              }}
            />
            <button type="submit" disabled={!draft.trim()}>{t.send}</button>
          </form>
        ) : (
          <p className={styles.readOnly}>{t.readOnly}</p>
        )}
        {problem ? <p className={styles.problem} role="alert">{problem}</p> : null}
      </>
    );
  }

  return (
    <div className={styles.page} data-open={openWith ? true : undefined}>
      {list}
      <section className={styles.thread} aria-label={thread?.other.name ?? t.title}>{pane}</section>
    </div>
  );
}
