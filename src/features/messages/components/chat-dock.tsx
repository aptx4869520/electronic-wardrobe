"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type MouseEvent } from "react";
import { useAuthSession } from "@/features/auth/components/auth-session-provider";
import { FriendFace } from "@/features/friends/components/friend-face";
import type { ChatPersonView, ConversationView, ThreadView } from "@/features/messages/actions/messages";
import { useMessageInboxSnapshot } from "@/features/messages/client/message-inbox";
import { ChatThread } from "@/features/messages/components/chat-thread";
import { previewOf } from "@/features/messages/components/messages-view";
import { useMessages } from "@/i18n/client";
import popupStyles from "@/features/friends/components/inbox-popup.module.css";
import styles from "@/features/messages/components/chat-dock.module.css";

// Chat on every other page (ADR 0095 phase 2; owner chose sample B, 2026-11-24): on a desktop, a rail
// of round faces at the bottom right, and one floating chat card open at a time beside it; the
// conversations open in this tab are kept for the tab (sessionStorage). On a phone, a round button that
// opens /messages. A new message pops up under the header, as friend notifications do (ADR 0093).

const OPEN_EVENT = "chat:open";
const STORAGE_KEY = "ordrobe:chat-dock";
const MAX_HEADS = 5;
const SHOW_POPUP_MS = 8000;
const DESKTOP = "(min-width: 761px)";
const POP = { type: "spring", stiffness: 520, damping: 26, mass: 0.7 } as const;

let dockReady = false;

// Opens a conversation in the dock when there is one on this page (a desktop, not /messages).
// Returns false when the caller should go to /messages instead.
export function openChat(person: ChatPersonView): boolean {
  if (!dockReady) return false;
  window.dispatchEvent(new CustomEvent<ChatPersonView>(OPEN_EVENT, { detail: person }));
  return true;
}

// A "Message" link that opens the dock on a desktop and /messages elsewhere.
export function MessageLink({ person, className, label, children }: {
  readonly person: ChatPersonView;
  readonly className?: string;
  // For a link that shows only MessageIcon.
  readonly label?: string;
  readonly children: React.ReactNode;
}) {
  return (
    <Link
      href={`/messages?with=${encodeURIComponent(person.id)}`}
      className={className}
      aria-label={label}
      title={label}
      onClick={(event: MouseEvent) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
        if (openChat(person)) event.preventDefault();
      }}
    >
      {children}
    </Link>
  );
}

// The speech bubble used for messages (the phone button, and "Message" on a person).
export function MessageIcon({ size = 24 }: { readonly size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round">
      <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v8a2.5 2.5 0 0 1-2.5 2.5H10l-4.5 4v-4A2.5 2.5 0 0 1 4 13.5z" />
    </svg>
  );
}

function subscribeMedia(notify: () => void) {
  const query = window.matchMedia(DESKTOP);
  query.addEventListener("change", notify);
  return () => query.removeEventListener("change", notify);
}

interface Saved {
  readonly opened: readonly ChatPersonView[];
  readonly active: string | null;
}

function readSaved(): Saved {
  try {
    const parsed = JSON.parse(window.sessionStorage.getItem(STORAGE_KEY) ?? "null") as Saved | null;
    if (parsed && Array.isArray(parsed.opened)) return { opened: parsed.opened.slice(0, MAX_HEADS), active: parsed.active ?? null };
  } catch {
    // Blocked storage: the dock starts empty.
  }
  return { opened: [], active: null };
}

export function ChatDock() {
  const { status } = useAuthSession();
  const signedIn = status === "authenticated";
  const pathname = usePathname();
  const router = useRouter();
  const t = useMessages().people.messages;
  const desktop = useSyncExternalStore(subscribeMedia, () => window.matchMedia(DESKTOP).matches, () => false);
  const onMessagesPage = pathname === "/messages" || pathname.startsWith("/login");
  const inbox = useMessageInboxSnapshot();
  const [saved, setSaved] = useState<Saved>({ opened: [], active: null });
  const [restored, setRestored] = useState(false);
  const [popup, setPopup] = useState<ConversationView | null>(null);
  const seen = useRef<Set<string> | null>(null);
  const { opened, active } = saved;
  const usable = signedIn && desktop && !onMessagesPage;

  // The dock opened in this tab comes back after a reload.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- sessionStorage is read in the browser only
    setSaved(readSaved());
    setRestored(true);
  }, []);
  useEffect(() => {
    if (!restored) return;
    try { window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(saved)); } catch { /* blocked storage */ }
  }, [saved, restored]);

  const open = useCallback((person: ChatPersonView) => {
    setSaved((current) => ({
      opened: [person, ...current.opened.filter((other) => other.id !== person.id)].slice(0, MAX_HEADS),
      active: person.id,
    }));
    setPopup(null);
  }, []);

  useEffect(() => {
    dockReady = usable;
    if (!usable) return;
    const onOpen = (event: Event) => open((event as CustomEvent<ChatPersonView>).detail);
    window.addEventListener(OPEN_EVENT, onOpen);
    return () => { dockReady = false; window.removeEventListener(OPEN_EVENT, onOpen); };
  }, [usable, open]);

  // A message not seen before pops up, unless its conversation is already open in front of the member.
  useEffect(() => {
    if (!inbox) return;
    const ids = inbox.waiting.flatMap((c) => (c.lastId ? [c.lastId] : []));
    if (seen.current === null) { seen.current = new Set(ids); return; }
    const fresh = inbox.waiting.find((c) => c.lastId && !seen.current!.has(c.lastId)
      && !(usable && active === c.other.id) && !onMessagesPage);
    ids.forEach((id) => seen.current!.add(id));
    if (fresh) setPopup(fresh);
  }, [inbox, usable, active, onMessagesPage]);

  useEffect(() => {
    if (!popup) return;
    const timer = window.setTimeout(() => setPopup(null), SHOW_POPUP_MS);
    return () => window.clearTimeout(timer);
  }, [popup]);

  const update = useCallback((thread: ThreadView | null) => {
    if (!thread) return;
    setSaved((current) => ({
      ...current,
      opened: current.opened.map((person) => (person.id === thread.other.id ? thread.other : person)),
    }));
  }, []);

  if (!signedIn) return null;

  const waiting = new Map((inbox?.waiting ?? []).map((c) => [c.other.id, c]));
  const heads = [...opened, ...(inbox?.waiting ?? []).map((c) => c.other).filter((person) => !opened.some((other) => other.id === person.id))]
    .slice(0, MAX_HEADS);
  const current = opened.find((person) => person.id === active) ?? null;
  const unread = inbox?.unread ?? 0;

  const popupView = (
    <div className={popupStyles.region} aria-live="polite" role="status" data-chat-popup>
      <AnimatePresence>
        {popup ? (
          <motion.div
            key={popup.lastId}
            className={popupStyles.popup}
            initial={{ opacity: 0, y: -12, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1, transition: POP }}
            exit={{ opacity: 0, y: -8, scale: 0.97, transition: { duration: 0.18 } }}
          >
            <FriendFace name={popup.other.name} avatarUrl={popup.other.avatarUrl} characterUrl={popup.other.characterUrl} size="large" />
            <p className={popupStyles.text}>
              <strong>{t.popup(popup.other.name)}</strong>
              <span className={styles.popupPreview}>{previewOf(popup, t)}</span>
            </p>
            <button
              type="button"
              className={popupStyles.view}
              onClick={() => {
                if (usable) open(popup.other);
                else { setPopup(null); router.push(`/messages?with=${encodeURIComponent(popup.other.id)}`); }
              }}
            >
              {t.message}
            </button>
            <button type="button" className={popupStyles.close} aria-label={t.close} onClick={() => setPopup(null)}>×</button>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );

  if (!desktop) {
    return (
      <>
        {popupView}
        {onMessagesPage ? null : (
          <Link href="/messages" className={styles.fab} aria-label={t.fab(unread)}>
            <MessageIcon />
            {unread > 0 ? <span className={styles.count}>{unread > 99 ? "99+" : unread}</span> : null}
          </Link>
        )}
      </>
    );
  }
  if (onMessagesPage) return popupView;

  return (
    <>
      {popupView}
      <div className={styles.dock} aria-label={t.chats} role="region">
        <AnimatePresence>
          {current ? (
            <motion.section
              key={current.id}
              className={styles.card}
              aria-label={current.name}
              initial={{ opacity: 0, x: 16, scale: 0.97 }}
              animate={{ opacity: 1, x: 0, scale: 1, transition: POP }}
            >
              <header className={styles.cardHead}>
                <FriendFace name={current.name} avatarUrl={current.avatarUrl} characterUrl={current.characterUrl} size="small" />
                <Link href={`/messages?with=${encodeURIComponent(current.id)}`} className={styles.cardName} title={t.openPage}>{current.name}</Link>
                <button type="button" className={styles.cardButton} aria-label={t.minimize} onClick={() => setSaved((s) => ({ ...s, active: null }))}>–</button>
                <button
                  type="button"
                  className={styles.cardButton}
                  aria-label={t.closeChat(current.name)}
                  onClick={() => setSaved((s) => ({ opened: s.opened.filter((person) => person.id !== current.id), active: null }))}
                >
                  ×
                </button>
              </header>
              <ChatThread key={current.id} otherId={current.id} initial={null} compact onThread={update} />
            </motion.section>
          ) : null}
        </AnimatePresence>
        {heads.length > 0 ? (
          <ul className={styles.rail}>
            {heads.map((person) => {
              const count = waiting.get(person.id)?.unread ?? 0;
              return (
                <li key={person.id}>
                  <button
                    type="button"
                    className={styles.head}
                    data-active={person.id === active || undefined}
                    aria-label={count > 0 ? `${t.openChat(person.name)} (${t.unread(count)})` : t.openChat(person.name)}
                    aria-pressed={person.id === active}
                    onClick={(event) => {
                      if (person.id === active) setSaved((s) => ({ ...s, active: null }));
                      else open(person);
                      // A pointer press should not leave the face focused: the site dims a focused button,
                      // which kept a closed chat looking open (owner, 2026-11-25). The keyboard keeps focus.
                      if (event.detail > 0) event.currentTarget.blur();
                    }}
                  >
                    <FriendFace name={person.name} avatarUrl={person.avatarUrl} characterUrl={person.characterUrl} size="large" />
                    {count > 0 ? <span className={styles.count}>{count > 99 ? "99+" : count}</span> : null}
                  </button>
                </li>
              );
            })}
          </ul>
        ) : null}
      </div>
    </>
  );
}
