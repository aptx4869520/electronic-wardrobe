"use client";

import { useState } from "react";
import { LeaveIcon } from "@/components/icons/action-icons";
import reveal from "@/components/reveal-label/reveal-label.module.css";
import styles from "@/features/auth/components/logout-button.module.css";
import { useMessages } from "@/i18n/client";
import { createSupabaseBrowserAuthClient } from "@/lib/supabase-auth/browser";

// Ends the session on this device (ADR 0094), then loads the login page in full: the client router
// cache still holds pages rendered for the signed-in member, and a soft navigation could show them again.
export async function logOut(): Promise<void> {
  const { error } = await createSupabaseBrowserAuthClient().auth.signOut({ scope: "local" });
  if (error) throw new Error("logout failed");
  window.location.replace("/login");
}

export function LogoutButton() {
  const t = useMessages().account.logout;
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [message, setMessage] = useState("");

  async function handleLogout() {
    setIsSubmitting(true);
    setMessage("");

    try {
      await logOut();
    } catch {
      setMessage(t.failed);
      setIsSubmitting(false);
    }
  }

  return (
    <div className={styles.logout}>
      {/* The icon alone, its words opening on hover or focus (owner, 2026-11-22). */}
      <button type="button" className={reveal.reveal} onClick={handleLogout} disabled={isSubmitting}>
        <span className={reveal.label}>{isSubmitting ? t.loggingOut : t.action}</span>
        <LeaveIcon />
      </button>
      {message ? <p role="alert">{message}</p> : null}
    </div>
  );
}
