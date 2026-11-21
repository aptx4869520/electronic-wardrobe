"use client";

import Link from "next/link";
import { useMemo, useState, type FormEvent } from "react";
import styles from "@/features/auth/components/login-panel.module.css";
import { createSupabaseBrowserAuthClient } from "@/lib/supabase-auth/browser";

const MIN_PASSWORD = 8;

// The page a password-reset link leads to (ADR 0094): /auth/callback has signed the member in from
// the link, and here they choose the new password. Supabase hosts no such page, unlike Firebase.
export function NewPasswordForm() {
  const supabase = useMemo(() => createSupabaseBrowserAuthClient(), []);
  const [password, setPassword] = useState("");
  const [state, setState] = useState<"idle" | "saving" | "saved" | "expired" | "weak" | "failed">("idle");

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (password.length < MIN_PASSWORD) {
      setState("weak");
      return;
    }
    setState("saving");
    const { data } = await supabase.auth.getUser();
    if (!data.user) {
      setState("expired");
      return;
    }
    const { error } = await supabase.auth.updateUser({ password });
    if (!error) setState("saved");
    else setState(error.code === "weak_password" || error.code === "same_password" ? "weak" : "failed");
  }

  if (state === "saved") {
    return (
      <p className={styles.sent} role="status">
        Your new password is set. <Link href="/closet">Go to your wardrobe</Link>.
      </p>
    );
  }
  if (state === "expired") {
    return (
      <p className={styles.notice} data-tone="error" role="alert">
        This link has expired or was already used. <Link href="/login">Ask for a new one</Link>.
      </p>
    );
  }
  return (
    <form className={styles.passwordForm} onSubmit={save}>
      <div className={styles.passwordHead}>
        <label htmlFor="new-password" className={styles.fieldLabel}>New password</label>
        <small className={styles.hint}>At least {MIN_PASSWORD} characters</small>
      </div>
      <input
        id="new-password"
        className={styles.textField}
        type="password"
        autoComplete="new-password"
        required
        minLength={MIN_PASSWORD}
        value={password}
        onChange={(event) => setPassword(event.target.value)}
        disabled={state === "saving"}
      />
      <button type="submit" className={styles.primary} disabled={state === "saving" || !password}>
        {state === "saving" ? "Saving…" : "Save new password"}
      </button>
      {state === "weak" ? (
        <p className={styles.notice} data-tone="error" role="alert">
          Choose a stronger password: at least {MIN_PASSWORD} characters, with letters and numbers, and not your current one.
        </p>
      ) : null}
      {state === "failed" ? (
        <p className={styles.notice} data-tone="error" role="alert">The password could not be saved. Try again in a moment.</p>
      ) : null}
    </form>
  );
}
