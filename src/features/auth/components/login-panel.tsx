"use client";

import {
  GithubAuthProvider,
  GoogleAuthProvider,
  isSignInWithEmailLink,
  linkWithCredential,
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
import { TURNSTILE_HEADER } from "@/features/auth/turnstile-gate";
import { getTurnstileToken } from "@/features/auth/turnstile-client";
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
  AUTH_RATE_LIMITED: "Too many new accounts were made from this network. Please try again later.",
  AUTH_BOT_CHECK_FAILED: "We could not confirm you are not a bot. Reload the page and try again.",
};

function getErrorCode(error: unknown): string {
  return typeof error === "object" && error && "code" in error ? String(error.code) : "";
}

// Sign-in methods (ADR 0032). Each ends with a Firebase user whose ID token the server turns into
// the session; the server does not care which method was used.
type Method = "google" | "github";

// Each provider's own mark, drawn as its brand guidelines show it on sign-in buttons.
function GoogleMark() {
  return (
    <svg viewBox="0 0 48 48" width="20" height="20" aria-hidden="true">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}

function GitHubMark() {
  return (
    <svg viewBox="0 0 16 16" width="20" height="20" aria-hidden="true" fill="currentColor">
      <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0 0 16 8c0-4.42-3.58-8-8-8z" />
    </svg>
  );
}

function MailMark() {
  return (
    <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.5">
      <rect x="2.5" y="4.5" width="15" height="11" rx="2" />
      <path d="M3 5.5l7 5.5 7-5.5" strokeLinejoin="round" />
    </svg>
  );
}

const METHODS: readonly {
  readonly id: Method;
  readonly label: string;
  readonly mark: () => React.JSX.Element;
  readonly provider: () => AuthProvider;
}[] = [
  { id: "google", label: "Continue with Google", mark: GoogleMark, provider: () => new GoogleAuthProvider() },
  { id: "github", label: "Continue with GitHub", mark: GitHubMark, provider: () => new GithubAuthProvider() },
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
  // "guide": one more step is needed (linking, an expired session); "error": sign-in failed.
  const [tone, setTone] = useState<"guide" | "error">("guide");
  const [email, setEmail] = useState("");
  const [linkSentTo, setLinkSentTo] = useState<string | null>(null);
  // Opened an email link in a browser that did not ask for it: the address is needed again.
  const [confirmingLink, setConfirmingLink] = useState(false);
  // A method refused because the email already signs in another way; it is linked to the account
  // the next time the member signs in with that other way (in this page).
  const pending = useRef<{ readonly credential: AuthCredential; readonly label: string } | null>(null);
  // Where Turnstile shows its checkbox, for the few visitors it asks (ADR 0051).
  const turnstileBox = useRef<HTMLDivElement>(null);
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
    const turnstileToken = await getTurnstileToken(turnstileBox.current);
    const response = await fetch("/api/auth/session", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json", ...(turnstileToken ? { [TURNSTILE_HEADER]: turnstileToken } : {}) },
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
      setTone("error");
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
          : GoogleAuthProvider.credentialFromError(error as never);
        if (credential) pending.current = { credential, label: method.label.replace("Continue with ", "") };
        setTone("guide");
        setMessage(
          `This email already signs in another way. Sign in with that way once (Google, GitHub or an email link)`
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
        <h1 id="login-title">Sign in to your wardrobe.</h1>

        <div className={styles.methods}>
          {METHODS.map((method) => (
            <button
              key={method.id}
              className={styles.googleButton}
              type="button"
              onClick={() => signInWith(method)}
              disabled={disabled}
            >
              <method.mark />
              <span>{busy === method.id ? "Connecting…" : method.label}</span>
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
              {confirmingLink ? "Enter the email this link was sent to" : "or get a sign-in link by email"}
            </label>
            <div className={styles.emailRow}>
              <span className={styles.emailMark}><MailMark /></span>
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

        <div ref={turnstileBox} className={styles.turnstile} />

        {!isConfigured ? (
          <p className={styles.notice} role="status">
            Sign-in has not been configured for this environment yet.
          </p>
        ) : message ? (
          <p className={styles.notice} data-tone={tone} role="alert">{message}</p>
        ) : null}
      </div>
    </section>
  );
}
