"use client";

import { AFTER_SIGN_IN } from "@/features/auth/safe-return-path";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { useAuthSession } from "@/features/auth/components/auth-session-provider";
import { logOut } from "@/features/auth/components/logout-button";
import { getSocialInbox, type InboxItem, type SocialInbox } from "@/features/friends/actions/friends";
import { FriendFace } from "@/features/friends/components/friend-face";
import { InboxPopup } from "@/features/friends/components/inbox-popup";
import { decideNotice, readSeen, writeSeen, type InboxNotice } from "@/features/friends/inbox-notice";
import { useMessageInbox } from "@/features/messages/client/message-inbox";
import { ThemeToggle } from "@/features/preferences/components/theme-toggle";
import { useMessages } from "@/i18n/client";
import type { Messages } from "@/i18n/messages";
import styles from "@/components/app-shell/app-shell.module.css";

// How often an open, visible page asks whether anything new is waiting (ADR 0093).
const INBOX_POLL_MS = 60_000;

// What is waiting for a signed-in member (ADR 0030): friend requests to answer and looks friends
// suggested. Read again on every page change, every minute while the page is in view, and when the
// member comes back to it; whatever arrived since this browser last looked pops up (ADR 0093).
function useSocialInbox(enabled: boolean) {
  const pathname = usePathname();
  const [inbox, setInbox] = useState<SocialInbox | null>(null);
  const [notice, setNotice] = useState<InboxNotice | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let current = true;
    const load = () => {
      getSocialInbox()
        .catch(() => null)
        .then((next) => {
          if (!current || !next) return;
          setInbox(next);
          const decision = decideNotice(next, readSeen(), pathname === "/friends");
          writeSeen(decision.seen);
          if (decision.notice) setNotice(decision.notice);
        });
    };
    load();
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") load();
    }, INBOX_POLL_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible") load();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      current = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [enabled, pathname]);
  const dismiss = useCallback(() => setNotice(null), []);
  return { inbox: enabled ? inbox : null, notice: enabled ? notice : null, dismiss };
}

// The menu's line for one kind of waiting item: the newest sender's face and name (ADR 0093).
function waitingLabel(items: readonly InboxItem[], t: Messages["account"]["navAction"]): string {
  const [first] = items;
  const others = items.length - 1;
  return first.kind === "request" ? t.requestFrom(first.name, others) : t.looksFrom(first.name, others);
}

export function AuthNavAction() {
  const messages = useMessages().account;
  const t = messages.navAction;
  const logoutWords = messages.logout;
  const pathname = usePathname();
  const { status } = useAuthSession();
  const [loggingOut, setLoggingOut] = useState(false);
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const { inbox, notice, dismiss } = useSocialInbox(status === "authenticated");
  const unread = useMessageInbox(status === "authenticated")?.unread ?? 0;

  // A press outside the menu, or Escape, closes it.
  useEffect(() => {
    if (!open) return;
    function onPointer(event: PointerEvent) {
      if (!menuRef.current?.contains(event.target as Node)) setOpen(false);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (status === "loading") {
    return <span className={styles.authActionPlaceholder} aria-hidden="true">{t.profile}</span>;
  }

  if (status !== "authenticated") {
    // From the home page or the sign-in page itself, signing in leads to the closet.
    const returnPath = pathname === "/login" || pathname === "/" ? AFTER_SIGN_IN : pathname;
    return (
      <span className={styles.visitorActions}>
        <Link className={styles.headerAction} href={`/login?next=${encodeURIComponent(returnPath)}`}>
          {t.logIn}
        </Link>
        <ThemeToggle className={styles.themeIcon} />
      </span>
    );
  }

  const requests = inbox?.requests ?? [];
  const suggestions = inbox?.suggestions ?? [];
  const waiting = requests.length + suggestions.length + unread;
  const close = () => setOpen(false);

  // A menu icon opens a strip beside it: Profile, Friends, Points (the Points page), Log out, and anything waiting.
  // Requests are answered on the profile's Friends section.
  return (
    // The light/dark switch sits to the right of the menu button (owner, 2026-11-24), faint until hovered.
    <span className={styles.visitorActions}>
    <div className={styles.profileMenu} ref={menuRef} data-open={open}>
      {/* The pop-up sits where the menu opens, so the open menu takes its place (it shows the same items). */}
      <InboxPopup notice={open ? null : notice} onDone={dismiss} />
      <button
        type="button"
        className={styles.menuButton}
        aria-expanded={open}
        aria-controls="account-menu"
        aria-label={waiting > 0 ? t.menuWaiting(waiting) : t.menu}
        onClick={(event) => {
          if (!open) dismiss();
          setOpen((value) => !value);
          // A pointer press should not leave the button focused (the keyboard keeps focus).
          if (event.detail > 0) event.currentTarget.blur();
        }}
      >
        <span className={styles.menuIcon} aria-hidden="true" />
        {waiting > 0 ? <span className={styles.inboxDot} aria-hidden="true" /> : null}
      </button>
      <nav id="account-menu" className={styles.profileMenuPanel} aria-label={t.account} hidden={!open}>
        {[requests, suggestions].map((items) => items.length > 0 ? (
          <Link key={items[0].kind} href="/friends" onClick={close} data-waiting data-face>
            <FriendFace name={items[0].name} avatarUrl={items[0].avatarUrl} characterUrl={items[0].characterUrl} size="small" />
            {waitingLabel(items, t)}
          </Link>
        ) : null)}
        <Link href="/profile" onClick={close} aria-current={pathname === "/profile" ? "page" : undefined}>{t.profile}</Link>
        <Link href="/friends" onClick={close} aria-current={pathname === "/friends" ? "page" : undefined}>{t.friends}</Link>
        <Link href="/messages" onClick={close} aria-current={pathname === "/messages" ? "page" : undefined}
          aria-label={unread > 0 ? t.messagesUnread(unread) : undefined} data-unread={unread > 0 || undefined}>
          {t.messages}
          {unread > 0 ? <span className={styles.unreadCount} aria-hidden="true">{unread > 99 ? "99+" : unread}</span> : null}
        </Link>
        <Link href="/plans" onClick={close} aria-current={pathname === "/plans" ? "page" : undefined}>{t.points}</Link>
        <button
          type="button"
          disabled={loggingOut}
          onClick={async () => {
            setLoggingOut(true);
            try {
              await logOut();
            } catch {
              setLoggingOut(false);
            }
          }}
        >
          {loggingOut ? logoutWords.loggingOut : logoutWords.action}
        </button>
      </nav>
    </div>
    <ThemeToggle className={styles.themeIcon} />
    </span>
  );
}
