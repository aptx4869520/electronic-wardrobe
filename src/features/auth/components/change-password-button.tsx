"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { mountTurnstile, turnstileSiteKey, type TurnstileWidget } from "@/features/auth/turnstile-client";
import { KeyIcon } from "@/components/icons/action-icons";
import reveal from "@/components/reveal-label/reveal-label.module.css";
import styles from "@/features/auth/components/logout-button.module.css";
import { createSupabaseBrowserAuthClient } from "@/lib/supabase-auth/browser";

// Settings → Account, for members who sign in with a password (2026-10-24): Supabase mails a link that
// leads to the page for choosing a new one (ADR 0094). Supabase asks for a Turnstile token here too.
export function ChangePasswordButton({ email }: { readonly email: string }) {
  const supabase = useMemo(() => createSupabaseBrowserAuthClient(), []);
  const [state, setState] = useState<"idle" | "sending" | "sent" | "failed">("idle");
  const box = useRef<HTMLDivElement>(null);
  const turnstile = useRef<Promise<TurnstileWidget | null> | null>(null);
  const showsTurnstile = turnstileSiteKey() !== null;

  useEffect(() => {
    const container = box.current;
    if (!container || !showsTurnstile) return;
    const stop = new AbortController();
    const widget = mountTurnstile(container, stop.signal);
    turnstile.current = widget;
    return () => {
      stop.abort();
      turnstile.current = null;
      void widget.then((mounted) => mounted?.remove());
    };
  }, [showsTurnstile]);

  async function send() {
    setState("sending");
    const captchaToken = (await (await turnstile.current)?.take()) ?? undefined;
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent("/account/new-password")}`,
      captchaToken,
    });
    setState(error ? "failed" : "sent");
  }

  return (
    <div className={styles.logout}>
      {/* The icon alone, its words opening on hover or focus (owner, 2026-11-22). */}
      <button type="button" className={reveal.reveal} onClick={() => void send()} disabled={state === "sending" || state === "sent"}>
        <span className={reveal.label}>{state === "sending" ? "Sending…" : state === "sent" ? "Link sent" : "Change password"}</span>
        <KeyIcon />
      </button>
      {showsTurnstile && state !== "sent" ? <div ref={box} /> : null}
      {state === "sent" ? <p className={styles.note} role="status">Check {email} for a link to choose a new password.</p> : null}
      {state === "failed" ? <p role="alert">The link could not be sent. Try again in a moment.</p> : null}
    </div>
  );
}
