"use client";

import { AFTER_SIGN_IN } from "@/features/auth/safe-return-path";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useAuthSession } from "@/features/auth/components/auth-session-provider";
import { logOut } from "@/features/auth/components/logout-button";
import { getSocialInbox, type SocialInbox } from "@/features/friends/actions/friends";
import styles from "@/components/app-shell/app-shell.module.css";

// What is waiting for a signed-in member (ADR 0030): friend requests to answer and looks friends
// suggested. Read again on every page change, so the count stays current without polling.
function useSocialInbox(enabled: boolean) {
  const pathname = usePathname();
  const [inbox, setInbox] = useState<SocialInbox | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let current = true;
    getSocialInbox()
      .catch(() => null)
      .then((next) => {
        if (current) setInbox(next);
      });
    return () => {
      current = false;
    };
  }, [enabled, pathname]);
  return enabled ? inbox : null;
}

export function AuthNavAction() {
  const pathname = usePathname();
  const { status } = useAuthSession();
  const [loggingOut, setLoggingOut] = useState(false);
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const inbox = useSocialInbox(status === "authenticated");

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
    return <span className={styles.authActionPlaceholder} aria-hidden="true">Profile</span>;
  }

  if (status !== "authenticated") {
    // From the home page or the sign-in page itself, signing in leads to the closet.
    const returnPath = pathname === "/login" || pathname === "/" ? AFTER_SIGN_IN : pathname;
    return (
      <Link className={styles.headerAction} href={`/login?next=${encodeURIComponent(returnPath)}`}>
        Log in
      </Link>
    );
  }

  const requests = inbox?.requests.length ?? 0;
  const suggestions = inbox?.suggestions ?? 0;
  const waiting = requests + suggestions;
  const close = () => setOpen(false);

  // A menu icon opens a light strip under it: Profile, Friends, Points & plans, Log out, and anything waiting.
  // Requests are answered on the profile's Friends section.
  return (
    <div className={styles.profileMenu} ref={menuRef} data-open={open}>
      <button
        type="button"
        className={styles.menuButton}
        aria-expanded={open}
        aria-controls="account-menu"
        aria-label={waiting > 0 ? `Account menu, ${waiting} waiting` : "Account menu"}
        onClick={(event) => {
          setOpen((value) => !value);
          // A pointer press should not leave the button focused (the keyboard keeps focus).
          if (event.detail > 0) event.currentTarget.blur();
        }}
      >
        <span className={styles.menuIcon} aria-hidden="true" />
        {waiting > 0 ? <span className={styles.inboxDot} aria-hidden="true" /> : null}
      </button>
      <nav id="account-menu" className={styles.profileMenuPanel} aria-label="Account" hidden={!open}>
        {requests > 0 ? (
          <Link href="/friends" onClick={close} data-waiting>
            {requests === 1 ? "1 request" : `${requests} requests`}
          </Link>
        ) : null}
        {suggestions > 0 ? (
          <Link href="/friends" onClick={close} data-waiting>
            {suggestions === 1 ? "1 suggestion" : `${suggestions} suggestions`}
          </Link>
        ) : null}
        <Link href="/profile" onClick={close} aria-current={pathname === "/profile" ? "page" : undefined}>Profile</Link>
        <Link href="/friends" onClick={close} aria-current={pathname === "/friends" ? "page" : undefined}>Friends</Link>
        <Link href="/plans" onClick={close} aria-current={pathname === "/plans" ? "page" : undefined}>Points &amp; plans</Link>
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
          {loggingOut ? "Logging out…" : "Log out"}
        </button>
      </nav>
    </div>
  );
}
