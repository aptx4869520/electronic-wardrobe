"use client";

import { sendPasswordResetEmail } from "firebase/auth";
import { useState } from "react";
import { getFirebaseClientAuth } from "@/features/auth/firebase-client";
import styles from "@/features/auth/components/logout-button.module.css";

// Settings → Account, for members who sign in with a password (2026-10-24): Firebase mails a link to
// choose a new one. The site never sees either password.
export function ChangePasswordButton({ email }: { readonly email: string }) {
  const [state, setState] = useState<"idle" | "sending" | "sent" | "failed">("idle");

  async function send() {
    setState("sending");
    try {
      await sendPasswordResetEmail(await getFirebaseClientAuth(), email);
      setState("sent");
    } catch {
      setState("failed");
    }
  }

  return (
    <div className={styles.logout}>
      <button type="button" onClick={() => void send()} disabled={state === "sending" || state === "sent"}>
        {state === "sending" ? "Sending…" : state === "sent" ? "Link sent" : "Change password"}
      </button>
      {state === "sent" ? <p className={styles.note} role="status">Check {email} for a link to choose a new password.</p> : null}
      {state === "failed" ? <p role="alert">The link could not be sent. Try again in a moment.</p> : null}
    </div>
  );
}
