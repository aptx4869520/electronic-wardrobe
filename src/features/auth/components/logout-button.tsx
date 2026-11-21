"use client";

import { useState } from "react";
import { LeaveIcon } from "@/components/icons/action-icons";
import styles from "@/features/auth/components/logout-button.module.css";
import { createSupabaseBrowserAuthClient } from "@/lib/supabase-auth/browser";

// Ends the session on this device (ADR 0094), then loads the login page in full: the client router
// cache still holds pages rendered for the signed-in member, and a soft navigation could show them again.
export async function logOut(): Promise<void> {
  const { error } = await createSupabaseBrowserAuthClient().auth.signOut({ scope: "local" });
  if (error) throw new Error("logout failed");
  window.location.replace("/login");
}

export function LogoutButton() {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [message, setMessage] = useState("");

  async function handleLogout() {
    setIsSubmitting(true);
    setMessage("");

    try {
      await logOut();
    } catch {
      setMessage("Log out could not be completed. Please try again.");
      setIsSubmitting(false);
    }
  }

  return (
    <div className={styles.logout}>
      <button type="button" onClick={handleLogout} disabled={isSubmitting}>
        {isSubmitting ? "Logging out…" : "Log out"}
        <LeaveIcon />
      </button>
      {message ? <p role="alert">{message}</p> : null}
    </div>
  );
}
