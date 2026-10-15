"use client";

import { useState } from "react";
import styles from "@/features/profile/components/profile-page.module.css";

export function LogoutButton() {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [message, setMessage] = useState("");

  async function handleLogout() {
    setIsSubmitting(true);
    setMessage("");

    try {
      const response = await fetch("/api/auth/session", {
        method: "DELETE",
        credentials: "same-origin",
      });
      if (!response.ok) throw new Error("logout failed");
      // A full page load, not a client navigation: the client router cache still holds pages
      // rendered for the signed-in member, and a soft navigation could show them again.
      window.location.replace("/login");
    } catch {
      setMessage("Log out could not be completed. Please try again.");
      setIsSubmitting(false);
    }
  }

  return (
    <div className={styles.logoutControl}>
      <button type="button" onClick={handleLogout} disabled={isSubmitting}>
        {isSubmitting ? "Logging out…" : "Log out"} <span aria-hidden="true">↘</span>
      </button>
      {message ? <p role="alert">{message}</p> : null}
    </div>
  );
}
