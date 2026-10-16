"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { useAuthSession } from "@/features/auth/components/auth-session-provider";
import { logOut } from "@/features/auth/components/logout-button";
import styles from "@/components/app-shell/app-shell.module.css";

export function AuthNavAction() {
  const pathname = usePathname();
  const { status } = useAuthSession();
  const [loggingOut, setLoggingOut] = useState(false);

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

  // Pointing at (or tabbing into) Profile opens a short menu; on touch screens Profile is a plain link.
  return (
    <div className={styles.profileMenu}>
      <Link
        className={styles.headerAction}
        href="/profile"
        aria-current={pathname === "/profile" ? "page" : undefined}
        onClick={(event) => {
          if (event.detail > 0) event.currentTarget.blur();
        }}
      >
        Profile
      </Link>
      <div className={styles.profileMenuPanel}>
        <Link href="/profile#friends">Friends</Link>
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
