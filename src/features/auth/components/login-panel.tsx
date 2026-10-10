"use client";

import { GoogleAuthProvider, signInWithPopup, signOut } from "firebase/auth";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useAuthSession } from "@/features/auth/components/auth-session-provider";
import { getFirebaseClientConfig } from "@/features/auth/config/client";
import { getFirebaseClientAuth } from "@/features/auth/firebase-client";
import type { AuthErrorResponse } from "@/features/auth/types";
import styles from "@/features/auth/components/login-panel.module.css";

interface LoginPanelProps {
  readonly returnPath: string;
  readonly initialNotice?: string;
}

const errorMessages: Record<string, string> = {
  "auth/popup-blocked": "Your browser blocked the sign-in window. Allow pop-ups and try again.",
  "auth/network-request-failed": "Check your connection and try again.",
  "auth/unauthorized-domain": "Sign-in is unavailable on this domain.",
  AUTH_NOT_CONFIGURED: "Sign-in has not been configured for this environment yet.",
  AUTH_ACCOUNT_NOT_LINKED: "This Google account is not linked to this archive.",
  AUTH_RECENT_LOGIN_REQUIRED: "Please try signing in again.",
  AUTH_INVALID_TOKEN: "The sign-in could not be verified. Please try again.",
  AUTH_UNAVAILABLE: "Sign-in is temporarily unavailable. Please try again.",
};

function getErrorCode(error: unknown): string {
  return typeof error === "object" && error && "code" in error ? String(error.code) : "";
}

export function LoginPanel({ returnPath, initialNotice }: LoginPanelProps) {
  const router = useRouter();
  const { status, refresh } = useAuthSession();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [message, setMessage] = useState(initialNotice ?? "");
  const isConfigured = getFirebaseClientConfig().configured;

  useEffect(() => {
    if (status === "authenticated") router.replace(returnPath);
  }, [returnPath, router, status]);

  async function handleLogin() {
    setIsSubmitting(true);
    setMessage("");
    let auth: Awaited<ReturnType<typeof getFirebaseClientAuth>> | undefined;

    try {
      auth = await getFirebaseClientAuth();
      const credential = await signInWithPopup(auth, new GoogleAuthProvider());
      const idToken = await credential.user.getIdToken();
      const response = await fetch("/api/auth/session", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken }),
      });

      if (!response.ok) {
        const body = await response.json() as AuthErrorResponse;
        throw Object.assign(new Error(body.error), { code: body.error });
      }

      await signOut(auth);
      await refresh();
      router.replace(returnPath);
      router.refresh();
    } catch (error) {
      if (auth) await signOut(auth).catch(() => undefined);
      const code = getErrorCode(error);
      if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request") {
        setMessage("");
      } else {
        setMessage(errorMessages[code] ?? "Sign-in could not be completed. Please try again.");
      }
      setIsSubmitting(false);
    }
  }

  return (
    <section className={styles.panel} aria-labelledby="login-title" aria-busy={isSubmitting}>
      <div className={styles.index} aria-hidden="true">EW—01 / ACCOUNT</div>
      <div className={styles.copy}>
        <p className={styles.eyebrow}>Personal archive</p>
        <h1 id="login-title">Sign in to your wardrobe.</h1>
        <p className={styles.description}>
          Continue with the Google account linked to this private collection.
        </p>
        <button
          className={styles.googleButton}
          type="button"
          onClick={handleLogin}
          disabled={!isConfigured || isSubmitting || status === "authenticated"}
        >
          <span>{isSubmitting ? "Connecting…" : "Continue with Google"}</span>
          <span aria-hidden="true">↘</span>
        </button>
        {!isConfigured ? (
          <p className={styles.notice} role="status">
            Sign-in has not been configured for this environment yet.
          </p>
        ) : message ? (
          <p className={styles.notice} role="alert">{message}</p>
        ) : null}
      </div>
      <p className={styles.privacy}>Authentication is handled by Google through Firebase.</p>
    </section>
  );
}
