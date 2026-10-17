"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { useAuthSession } from "@/features/auth/components/auth-session-provider";
import { logOut } from "@/features/auth/components/logout-button";
import {
  acceptFriendRequest,
  getSocialInbox,
  removeFriendship,
  type SocialInbox,
} from "@/features/friends/actions/friends";
import styles from "@/components/app-shell/app-shell.module.css";

// What is waiting for a signed-in member (ADR 0030): friend requests to answer and looks friends
// suggested. Read again on every page change, so the count stays current without polling.
function useSocialInbox(enabled: boolean) {
  const pathname = usePathname();
  const [inbox, setInbox] = useState<SocialInbox | null>(null);
  const refresh = useCallback(async () => {
    const next = await getSocialInbox().catch(() => null);
    setInbox(next);
  }, []);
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
  return { inbox: enabled ? inbox : null, refresh };
}

export function AuthNavAction() {
  const pathname = usePathname();
  const router = useRouter();
  const { status } = useAuthSession();
  const [loggingOut, setLoggingOut] = useState(false);
  const [answering, setAnswering] = useState(false);
  const { inbox, refresh } = useSocialInbox(status === "authenticated");

  if (status === "loading") {
    return <span className={styles.authActionPlaceholder} aria-hidden="true">Profile</span>;
  }

  if (status !== "authenticated") {
    const returnPath = pathname === "/login" ? "/profile" : pathname;
    return (
      <Link className={styles.headerAction} href={`/login?next=${encodeURIComponent(returnPath)}`}>
        Log in
      </Link>
    );
  }

  const waiting = (inbox?.requests.length ?? 0) + (inbox?.suggestions ?? 0);

  async function answer(friendshipId: string, accept: boolean) {
    setAnswering(true);
    await (accept ? acceptFriendRequest(friendshipId) : removeFriendship(friendshipId)).catch(() => undefined);
    await refresh();
    setAnswering(false);
    router.refresh();
  }

  // Pointing at (or tabbing into) Profile opens a short menu; on touch screens Profile is a plain link.
  return (
    <div className={styles.profileMenu}>
      <Link
        className={styles.headerAction}
        href="/profile"
        aria-current={pathname === "/profile" ? "page" : undefined}
        aria-label={waiting > 0 ? `Profile, ${waiting} waiting` : undefined}
        onClick={(event) => {
          if (event.detail > 0) event.currentTarget.blur();
        }}
      >
        Profile
        {waiting > 0 ? <span className={styles.inboxBadge} aria-hidden="true">{waiting}</span> : null}
      </Link>
      <div className={styles.profileMenuPanel}>
        {inbox?.requests.map((request) => (
          <div className={styles.menuRequest} key={request.friendshipId}>
            <span>{request.name} wants to be friends</span>
            <div>
              <button type="button" disabled={answering} onClick={() => answer(request.friendshipId, true)}>Accept</button>
              <button type="button" disabled={answering} onClick={() => answer(request.friendshipId, false)}>Decline</button>
            </div>
          </div>
        ))}
        {inbox && inbox.suggestions > 0 ? (
          <Link href="/profile?section=suggestions">
            {inbox.suggestions === 1 ? "1 look suggested by a friend" : `${inbox.suggestions} looks suggested by friends`}
          </Link>
        ) : null}
        <Link href="/profile?section=friends">Friends</Link>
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
      </div>
    </div>
  );
}
