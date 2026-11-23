"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  openThread,
  sendMessage,
  type MessageView,
  type ThreadView,
} from "@/features/messages/actions/messages";
import { useInboxRing } from "@/features/messages/client/inbox-ring";
import { ShareCard } from "@/features/messages/components/share-card";
import { SharePicker } from "@/features/messages/components/share-picker";
import { MESSAGE_MAX_LENGTH } from "@/features/messages/message-limits";
import type { ShareKind } from "@/features/messages/repositories/postgres-message-repository";
import { useLocale, useMessages } from "@/i18n/client";
import styles from "@/features/messages/components/chat.module.css";

// One conversation (ADR 0095), used by /messages and by the chat card docked on other pages. New
// messages arrive by the doorbell: a ring makes it ask the server again (and mark them read).

interface Pending extends MessageView { readonly pending: true }
type Shown = MessageView | Pending;

const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString();
import { READ_EVENT } from "@/features/messages/client/message-inbox";

function mergeMessages(kept: readonly Shown[], latest: readonly MessageView[]): Shown[] {
  const byId = new Map<string, Shown>();
  for (const message of kept) if (!("pending" in message)) byId.set(message.id, message);
  for (const message of latest) byId.set(message.id, message);
  const pending = kept.filter((message) => "pending" in message);
  return [...[...byId.values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id)), ...pending];
}

export function useDayLabel() {
  const t = useMessages().people.messages;
  const locale = useLocale();
  const time = useCallback((iso: string) => new Date(iso).toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" }), [locale]);
  const day = useCallback((iso: string) => {
    const date = new Date(iso);
    const now = new Date();
    if (sameDay(date, now)) return t.today;
    if (sameDay(date, new Date(now.getTime() - 86_400_000))) return t.yesterday;
    return date.toLocaleDateString(locale, { month: "long", day: "numeric", year: date.getFullYear() === now.getFullYear() ? undefined : "numeric" });
  }, [locale, t.today, t.yesterday]);
  return { time, day, sameDay };
}

export function ChatThread({ otherId, initial, compact = false, onSent, onThread }: {
  readonly otherId: string;
  // The conversation as the server already read it (/messages), or null to read it now (the dock).
  readonly initial: ThreadView | null;
  readonly compact?: boolean;
  readonly onSent?: () => void;
  readonly onThread?: (thread: ThreadView | null) => void;
}) {
  const t = useMessages().people.messages;
  const { time, day } = useDayLabel();
  const [thread, setThread] = useState<ThreadView | null | undefined>(initial ?? undefined);
  const [messages, setMessages] = useState<Shown[]>(() => [...(initial?.messages ?? [])]);
  const [hasEarlier, setHasEarlier] = useState(initial?.hasEarlier ?? false);
  const [draft, setDraft] = useState("");
  const [problem, setProblem] = useState("");
  const [picking, setPicking] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  const stickToEnd = useRef(true);
  const reportThread = useRef(onThread);
  useEffect(() => { reportThread.current = onThread; }, [onThread]);

  const refresh = useCallback(async () => {
    const latest = await openThread(otherId).catch(() => null);
    setThread((current) => latest ?? (current === undefined ? null : current));
    if (latest) {
      setMessages((kept) => mergeMessages(kept, latest.messages));
      setHasEarlier((was) => was || latest.hasEarlier);
      window.dispatchEvent(new Event(READ_EVENT));
    }
    reportThread.current?.(latest);
  }, [otherId]);

  // The dock reads the conversation when it opens; /messages already has it (and marked it read).
  useEffect(() => {
    if (initial) { window.dispatchEvent(new Event(READ_EVENT)); return; }
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reads the server once on opening
    void refresh();
  }, [initial, refresh]);
  // A ring while the tab is out of view waits: messages count as read only once the member can see them.
  const missed = useRef(false);
  useInboxRing(() => {
    if (document.visibilityState === "visible") void refresh();
    else missed.current = true;
  });
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState !== "visible" || !missed.current) return;
      missed.current = false;
      void refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [refresh]);

  // Stay at the newest message unless the member scrolled up to read.
  useLayoutEffect(() => {
    const element = scroller.current;
    if (element && stickToEnd.current) element.scrollTop = element.scrollHeight;
  }, [messages, thread]);

  async function earlier() {
    const first = messages.find((message) => !("pending" in message));
    if (!first) return;
    const element = scroller.current;
    const fromBottom = element ? element.scrollHeight - element.scrollTop : 0;
    const page = await openThread(otherId, { at: first.createdAt, id: first.id }).catch(() => null);
    if (!page) return;
    stickToEnd.current = false;
    setMessages((kept) => mergeMessages(kept, page.messages));
    setHasEarlier(page.hasEarlier);
    requestAnimationFrame(() => { if (element) element.scrollTop = element.scrollHeight - fromBottom; });
  }

  async function send(share: { readonly kind: ShareKind; readonly refId: string } | null = null) {
    const body = draft.trim();
    if (!body && !share) return;
    if (body.length > MESSAGE_MAX_LENGTH) { setProblem(t.tooLong(MESSAGE_MAX_LENGTH)); return; }
    const pending: Pending = { id: `pending-${Date.now()}`, fromMe: true, kind: share?.kind ?? "text", body, createdAt: new Date().toISOString(), pending: true };
    stickToEnd.current = true;
    setDraft(""); setProblem(""); setPicking(false);
    setMessages((kept) => [...kept, pending]);
    const result = await sendMessage(otherId, body, share).catch(() => null);
    setMessages((kept) => kept.filter((message) => message.id !== pending.id));
    if (result?.ok) {
      setMessages((kept) => mergeMessages(kept, [result.message]));
      onSent?.();
      return;
    }
    setDraft(body);
    const reason = result?.ok === false ? result.reason : "failed";
    setProblem(reason === "too-fast" ? t.tooFast : reason === "not-allowed" ? t.notAllowed : reason === "invalid" && share ? t.cannotShare : t.failed);
    if (reason === "not-allowed") setThread((current) => (current ? { ...current, canSend: false } : current));
  }

  if (thread === undefined) return <p className={styles.pick}>{t.loading}</p>;
  if (thread === null) return <p className={styles.pick}>{t.notFound}</p>;

  return (
    <div className={styles.thread} data-compact={compact || undefined}>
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
          const pending = "pending" in message;
          return (
            <div key={message.id} className={styles.item}>
              {newDay ? <p className={styles.day}>{day(message.createdAt)}</p> : null}
              <div className={styles.bubbleRow} data-mine={message.fromMe || undefined}>
                <div className={styles.stack}>
                  {message.share ? <ShareCard share={message.share} /> : null}
                  {pending && message.kind !== "text" ? <div className={styles.share} data-pending /> : null}
                  {message.body ? <p className={styles.bubble} data-pending={pending || undefined}>{message.body}</p> : null}
                </div>
                <time className={styles.time} dateTime={message.createdAt}>{pending ? t.sending : time(message.createdAt)}</time>
              </div>
            </div>
          );
        })}
      </div>
      {picking ? <SharePicker onPick={(share) => void send(share)} onClose={() => setPicking(false)} /> : null}
      {thread.canSend ? (
        <form className={styles.composer} onSubmit={(event) => { event.preventDefault(); void send(); }}>
          <button type="button" className={styles.plus} aria-label={t.shareTitle} aria-expanded={picking} onClick={() => setPicking((open) => !open)}>+</button>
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
          <button type="submit" className={styles.send} disabled={!draft.trim()}>{t.send}</button>
        </form>
      ) : (
        <p className={styles.readOnly}>{t.readOnly}</p>
      )}
      {problem ? <p className={styles.problem} role="alert">{problem}</p> : null}
    </div>
  );
}
