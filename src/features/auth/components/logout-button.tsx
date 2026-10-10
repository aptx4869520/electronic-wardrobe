"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useAuthSession } from "@/features/auth/components/auth-session-provider";
import styles from "@/features/profile/components/profile-page.module.css";

export function LogoutButton() {
  const router = useRouter();
  const { refresh } = useAuthSession();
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
      await refresh();
      router.replace("/login");
      router.refresh();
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
