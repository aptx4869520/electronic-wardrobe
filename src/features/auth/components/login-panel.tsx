"use client";

import {
  GithubAuthProvider,
  GoogleAuthProvider,
  isSignInWithEmailLink,
  linkWithCredential,
  OAuthProvider,
  sendSignInLinkToEmail,
  signInWithEmailLink,
  signInWithPopup,
  signOut,
  type Auth,
  type AuthCredential,
  type AuthProvider,
  type User,
} from "firebase/auth";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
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
  "auth/operation-not-allowed": "This sign-in method is not switched on yet. Try another one.",
  "auth/invalid-email": "Enter a valid email address.",
  "auth/invalid-action-code": "This sign-in link has expired or was already used. Ask for a new one.",
  "auth/expired-action-code": "This sign-in link has expired. Ask for a new one.",
  AUTH_NOT_CONFIGURED: "Sign-in has not been configured for this environment yet.",
  AUTH_RECENT_LOGIN_REQUIRED: "Please try signing in again.",
  AUTH_INVALID_TOKEN: "The sign-in could not be verified. Please try again.",
  AUTH_UNAVAILABLE: "Sign-in is temporarily unavailable. Please try again.",
};

function getErrorCode(error: unknown): string {
  return typeof error === "object" && error && "code" in error ? String(error.code) : "";
}

// Sign-in methods (ADR 0032). Each ends with a Firebase user whose ID token the server turns into
// the session; the server does not care which method was used.
type Method = "google" | "github" | "apple";

const METHODS: readonly { readonly id: Method; readonly label: string; readonly provider: () => AuthProvider }[] = [
  { id: "google", label: "Continue with Google", provider: () => new GoogleAuthProvider() },
  { id: "github", label: "Continue with GitHub", provider: () => new GithubAuthProvider() },
  {
    id: "apple",
    label: "Continue with Apple",
    provider: () => {
      const apple = new OAuthProvider("apple.com");
      apple.addScope("email");
      apple.addScope("name");
      return apple;
    },
  },
];

// The address an email link was sent to, kept in this browser so opening the link here completes
// the sign-in without asking again.
const EMAIL_KEY = "ew-sign-in-email";

function rememberEmail(email: string | null) {
  try {
    if (email) window.localStorage.setItem(EMAIL_KEY, email);
    else window.localStorage.removeItem(EMAIL_KEY);
  } catch {
    // Storage blocked: the member types the address again when they open the link.
  }
}

function rememberedEmail(): string | null {
  try {
    return window.localStorage.getItem(EMAIL_KEY);
  } catch {
    return null;
  }
}

export function LoginPanel({ returnPath, initialNotice }: LoginPanelProps) {
  const router = useRouter();
  const { status } = useAuthSession();
  const [busy, setBusy] = useState<Method | "email" | null>(null);
  const [message, setMessage] = useState(initialNotice ?? "");
  const [email, setEmail] = useState("");
  const [linkSentTo, setLinkSentTo] = useState<string | null>(null);
  // Opened an email link in a browser that did not ask for it: the address is needed again.
  const [confirmingLink, setConfirmingLink] = useState(false);
  // A method refused because the email already signs in another way; it is linked to the account
  // the next time the member signs in with that other way (in this page).
  const pending = useRef<{ readonly credential: AuthCredential; readonly label: string } | null>(null);
  const isConfigured = getFirebaseClientConfig().configured;

  useEffect(() => {
    if (status === "authenticated") router.replace(returnPath);
  }, [returnPath, router, status]);

  // Turns a signed-in Firebase user into the site's session, then loads the page in full so
  // nothing rendered for the previous visitor survives in the router cache.
  async function finish(auth: Auth, user: User) {
    if (pending.current) {
      await linkWithCredential(user, pending.current.credential).catch(() => undefined);
      pending.current = null;
    }
    const idToken = await user.getIdToken();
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
    window.location.replace(returnPath);
  }

  function fail(error: unknown) {
    const code = getErrorCode(error);
    if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request") {
      setMessage("");
    } else {
      setMessage(errorMessages[code] ?? `Sign-in could not be completed${code ? ` (${code})` : ""}. Please try again.`);
    }
    setBusy(null);
  }

  async function signInWith(method: (typeof METHODS)[number]) {
    setBusy(method.id);
    setMessage("");
    let auth: Auth | undefined;
    try {
      auth = await getFirebaseClientAuth();
      const credential = await signInWithPopup(auth, method.provider());
      await finish(auth, credential.user);
    } catch (error) {
      if (auth) await signOut(auth).catch(() => undefined);
      if (getErrorCode(error) === "auth/account-exists-with-different-credential") {
        const credential = method.id === "github"
          ? GithubAuthProvider.credentialFromError(error as never)
          : OAuthProvider.credentialFromError(error as never);
        if (credential) pending.current = { credential, label: method.label.replace("Continue with ", "") };
        setMessage(
          `This email already signs in another way. Sign in with that way once (Google, GitHub, Apple or an email link)`
          + ` and ${pending.current?.label ?? "this method"} will be added to the same wardrobe.`,
        );
        setBusy(null);
        return;
      }
      fail(error);
    }
  }

  async function sendLink(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const address = email.trim();
    setBusy("email");
    setMessage("");
    try {
      const auth = await getFirebaseClientAuth();
      await sendSignInLinkToEmail(auth, address, {
        url: `${window.location.origin}/login?next=${encodeURIComponent(returnPath)}`,
        handleCodeInApp: true,
      });
      rememberEmail(address);
      setLinkSentTo(address);
      setBusy(null);
    } catch (error) {
      fail(error);
    }
  }

  async function completeLink(address: string) {
    let auth: Auth | undefined;
    try {
      auth = await getFirebaseClientAuth();
      setBusy("email");
      const credential = await signInWithEmailLink(auth, address, window.location.href);
      rememberEmail(null);
      await finish(auth, credential.user);
    } catch (error) {
      if (auth) await signOut(auth).catch(() => undefined);
      fail(error);
    }
  }

  // Arriving from the link in the email: finish signing in with the address saved when it was sent.
  useEffect(() => {
    if (!isConfigured) return;
    let active = true;
    (async () => {
      const auth = await getFirebaseClientAuth().catch(() => null);
      if (!active || !auth || !isSignInWithEmailLink(auth, window.location.href)) return;
      const saved = rememberedEmail();
      if (saved) await completeLink(saved);
      else setConfirmingLink(true);
    })();
    return () => {
      active = false;
    };
    // completeLink only reads values fixed for this page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isConfigured]);

  const disabled = !isConfigured || busy !== null || status === "authenticated";

  return (
    <section className={styles.panel} aria-labelledby="login-title" aria-busy={busy !== null}>
      <div className={styles.copy}>
        <p className={styles.eyebrow}>Personal archive</p>
        <h1 id="login-title">Sign in to your wardrobe.</h1>
        <p className={styles.description}>
          Use Google, GitHub, Apple or a link sent to your email. The first time creates your wardrobe.
        </p>

        <div className={styles.methods}>
          {METHODS.map((method) => (
            <button
              key={method.id}
              className={styles.googleButton}
              type="button"
              onClick={() => signInWith(method)}
              disabled={disabled}
            >
              <span>{busy === method.id ? "Connecting…" : method.label}</span>
              <span aria-hidden="true">↘</span>
            </button>
          ))}
        </div>

        {linkSentTo ? (
          <p className={styles.sent} role="status">
            Check {linkSentTo} for a sign-in link. Open it in this browser to come straight back in.
          </p>
        ) : (
          <form
            className={styles.emailForm}
            onSubmit={confirmingLink
              ? (event) => {
                  event.preventDefault();
                  void completeLink(email.trim());
                }
              : sendLink}
          >
            <label htmlFor="sign-in-email" className={styles.emailLabel}>
              {confirmingLink ? "Enter the email this link was sent to" : "Or get a sign-in link by email"}
            </label>
            <div className={styles.emailRow}>
              <input
                id="sign-in-email"
                type="email"
                autoComplete="email"
                required
                placeholder="you@example.com"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                disabled={disabled}
              />
              <button type="submit" disabled={disabled || !email.trim()}>
                {busy === "email" ? "…" : confirmingLink ? "Sign in" : "Send link"}
              </button>
            </div>
          </form>
        )}

        {!isConfigured ? (
          <p className={styles.notice} role="status">
            Sign-in has not been configured for this environment yet.
          </p>
        ) : message ? (
          <p className={styles.notice} role="alert">{message}</p>
        ) : null}
      </div>
    </section>
  );
}
