"use client";

import { useEffect } from "react";
import { useMessages } from "@/i18n/client";
import styles from "@/features/profile/components/profile-shell.module.css";

// "Profile saved", shown once after Edit profile (owner, 2026-11-22). It fades by itself (CSS), and the
// ?saved=1 that brought it is taken off the address so a reload does not show it again.
export function SavedNotice() {
  const t = useMessages().people.profile;
  useEffect(() => {
    const url = new URL(window.location.href);
    if (!url.searchParams.has("saved")) return;
    url.searchParams.delete("saved");
    window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
  }, []);

  return (
    <span className={styles.savedNotice} role="status">
      <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M3.5 8.5l3 3 6-7" />
      </svg>
      {t.savedNotice}
    </span>
  );
}
