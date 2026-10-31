"use client";

import {
  createUserWithEmailAndPassword,
  GithubAuthProvider,
  GoogleAuthProvider,
  isSignInWithEmailLink,
  linkWithCredential,
  sendEmailVerification,
  sendPasswordResetEmail,
  sendSignInLinkToEmail,
  signInWithEmailAndPassword,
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
import { mountTurnstile, turnstileSiteKey, type TurnstileWidget } from "@/features/auth/turnstile-client";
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
  "auth/invalid-credential": "That email and password do not match. Try again, or reset your password.",
  "auth/wrong-password": "That email and password do not match. Try again, or reset your password.",
  "auth/user-not-found": "That email and password do not match. Try again, or reset your password.",
  "auth/email-already-in-use": "This email already has an account. Sign in instead (or with Google or GitHub, if you used them).",
  "auth/weak-password": "Choose a longer password: at least 8 characters.",
  "auth/password-does-not-meet-requirements": "Choose a stronger password: at least 8 characters, with letters and numbers.",
  "auth/too-many-requests": "Too many tries. Wait a few minutes, or reset your password.",
  "auth/missing-password": "Enter your password.",
  AUTH_NOT_CONFIGURED: "Sign-in has not been configured for this environment yet.",
  AUTH_RECENT_LOGIN_REQUIRED: "Please try signing in again.",
  AUTH_INVALID_TOKEN: "The sign-in could not be verified. Please try again.",
  AUTH_UNAVAILABLE: "Sign-in is temporarily unavailable. Please try again.",
  AUTH_RATE_LIMITED: "Too many new accounts were made from this network. Please try again later.",
  AUTH_BOT_CHECK_FAILED: "We could not confirm you are not a bot. Reload the page and try again.",
  AUTH_EMAIL_UNVERIFIED: "Confirm your email first: open the link we sent you, then sign in.",
};

function getErrorCode(error: unknown): string {
  return typeof error === "object" && error && "code" in error ? String(error.code) : "";
}

// Sign-in methods (ADR 0032; email and password added 2026-10-24). Each ends with a Firebase user
// whose ID token the server turns into the session; the server does not care which method was used.
type Method = "google" | "github";
const MIN_PASSWORD = 8;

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

function EyeMark({ open }: { readonly open: boolean }) {
  return (
    <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
      <path d="M2 10s3-5.5 8-5.5S18 10 18 10s-3 5.5-8 5.5S2 10 2 10z" />
      <circle cx="10" cy="10" r="2.4" />
      {open ? null : <path d="M3.5 16.5l13-13" />}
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
  const [busy, setBusy] = useState<Method | "email" | "password" | "reset" | "verify" | "resend" | null>(null);
  const [message, setMessage] = useState(initialNotice ?? "");
  // "guide": one more step is needed (linking, an expired session); "error": sign-in failed.
  const [tone, setTone] = useState<"guide" | "error">("guide");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  // Signing in with a password, making an account with one, or asking for an email link instead.
  const [mode, setMode] = useState<"sign-in" | "create" | "link">("sign-in");
  const [linkSentTo, setLinkSentTo] = useState<string | null>(null);
  // Opened an email link in a browser that did not ask for it: the address is needed again.
  const [confirmingLink, setConfirmingLink] = useState(false);
  // A password account whose address is not confirmed yet: the address the link went to. The Firebase
  // user stays signed in on this page so "I've confirmed it" can carry on without the password.
  const [verifying, setVerifying] = useState<string | null>(null);
  // A method refused because the email already signs in another way; it is linked to the account
  // the next time the member signs in with that other way (in this page).
  const pending = useRef<{ readonly credential: AuthCredential; readonly label: string } | null>(null);
  // Turnstile's box, shown on the page while it is open (ADR 0051).
  const turnstileBox = useRef<HTMLDivElement>(null);
  const turnstile = useRef<Promise<TurnstileWidget | null> | null>(null);
  const isConfigured = getFirebaseClientConfig().configured;
  const showsTurnstile = turnstileSiteKey() !== null;

  useEffect(() => {
    const box = turnstileBox.current;
    if (!box || !showsTurnstile) return;
    const stop = new AbortController();
    const widget = mountTurnstile(box, stop.signal);
    turnstile.current = widget;
    return () => {
      stop.abort();
      turnstile.current = null;
      void widget.then((mounted) => mounted?.remove());
    };
  }, [showsTurnstile]);

  useEffect(() => {
    if (status === "authenticated") router.replace(returnPath);
  }, [returnPath, router, status]);

  // Turns a signed-in Firebase user into the site's session, then loads the page in full so
  // nothing rendered for the previous visitor survives in the router cache.
  async function finish(auth: Auth, user: User, refresh = false) {
    if (pending.current) {
      await linkWithCredential(user, pending.current.credential).catch(() => undefined);
      pending.current = null;
    }
    // Refreshed after the address is confirmed, so the token says so.
    const idToken = await user.getIdToken(refresh);
    const turnstileToken = await (await turnstile.current)?.take() ?? null;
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

  async function withPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const address = email.trim();
    if (mode === "create" && password.length < MIN_PASSWORD) {
      setTone("error");
      setMessage(errorMessages["auth/weak-password"]);
      return;
    }
    setBusy("password");
    setMessage("");
    let auth: Auth | undefined;
    try {
      auth = await getFirebaseClientAuth();
      const credential = mode === "create"
        ? await createUserWithEmailAndPassword(auth, address, password)
        : await signInWithEmailAndPassword(auth, address, password);
      // A new account gets an email to confirm the address, and comes in once it is confirmed.
      if (mode === "create") await sendVerification(credential.user).catch(() => undefined);
      if (!credential.user.emailVerified) {
        setVerifying(credential.user.email ?? address);
        setTone("guide");
        setMessage(mode === "create" ? "" : "This address is not confirmed yet.");
        setBusy(null);
        return;
      }
      await finish(auth, credential.user);
    } catch (error) {
      if (auth) await signOut(auth).catch(() => undefined);
      fail(error);
    }
  }

  // The link in the email brings the member back here to sign in, wherever they open it.
  function sendVerification(user: User) {
    return sendEmailVerification(user, { url: `${window.location.origin}/login?next=${encodeURIComponent(returnPath)}` })
      // A domain Firebase does not list for return links: the email still confirms, without the way back.
      .catch((error: unknown) => (getErrorCode(error) === "auth/unauthorized-continue-uri" ? sendEmailVerification(user) : Promise.reject(error)));
  }

  async function confirmVerified() {
    setBusy("verify");
    setMessage("");
    let auth: Auth | undefined;
    try {
      auth = await getFirebaseClientAuth();
      const user = auth.currentUser;
      if (!user) {
        leaveVerification("Your session here ended. Sign in with your password to carry on.");
        return;
      }
      await user.reload();
      if (!user.emailVerified) {
        setTone("guide");
        setMessage("Not confirmed yet. Open the link in the email (look in spam too), then press this again.");
        setBusy(null);
        return;
      }
      await finish(auth, user, true);
    } catch (error) {
      // Confirmed, but the sign-in here is too old to turn into a session: the password once more.
      if (getErrorCode(error) === "AUTH_RECENT_LOGIN_REQUIRED") {
        if (auth) await signOut(auth).catch(() => undefined);
        leaveVerification("Your email is confirmed. Enter your password once more to come in.");
        return;
      }
      fail(error);
    }
  }

  async function resendVerification() {
    setBusy("resend");
    setMessage("");
    try {
      const user = (await getFirebaseClientAuth()).currentUser;
      if (!user) {
        leaveVerification("Your session here ended. Sign in with your password to get a new link.");
        return;
      }
      await sendVerification(user);
      setTone("guide");
      setMessage(`A new link is on its way to ${verifying}.`);
      setBusy(null);
    } catch (error) {
      fail(error);
    }
  }

  // Back to the password form (another address, or a sign-in that has to be redone).
  function leaveVerification(notice = "") {
    setVerifying(null);
    setMode("sign-in");
    setPassword("");
    setTone("guide");
    setMessage(notice);
    setBusy(null);
  }

  async function resetPassword() {
    const address = email.trim();
    if (!address) {
      setTone("guide");
      setMessage("Enter your email above, then press Forgot password again.");
      return;
    }
    setBusy("reset");
    setMessage("");
    try {
      const auth = await getFirebaseClientAuth();
      await sendPasswordResetEmail(auth, address);
      setTone("guide");
      // The same words whether or not the address has an account, so this cannot be used to find one.
      setMessage(`If ${address} has a password here, a link to choose a new one is on its way.`);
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

        <p className={styles.divider}><span>or</span></p>

        {verifying ? (
          <div className={styles.verify} role="status">
            <p>
              Confirm your email: we sent a link to <strong>{verifying}</strong>. Open it, then come back
              and press the button below.
            </p>
            <button type="button" className={styles.primary} onClick={() => void confirmVerified()} disabled={busy !== null}>
              {busy === "verify" ? "Checking…" : "I’ve confirmed it"}
            </button>
            <p className={styles.switch}>
              <button type="button" className={styles.textButton} onClick={() => void resendVerification()} disabled={busy !== null}>
                {busy === "resend" ? "Sending…" : "Send the link again"}
              </button>
              {" · "}
              <button
                type="button"
                className={styles.textButton}
                onClick={() => {
                  void getFirebaseClientAuth().then((auth) => signOut(auth)).catch(() => undefined);
                  leaveVerification();
                }}
                disabled={busy !== null}
              >
                Use another email
              </button>
            </p>
          </div>
        ) : linkSentTo ? (
          <p className={styles.sent} role="status">
            Check {linkSentTo} for a sign-in link. Open it in this browser to come straight back in.
          </p>
        ) : mode === "link" || confirmingLink ? (
          <form
            className={styles.emailForm}
            onSubmit={confirmingLink
              ? (event) => {
                  event.preventDefault();
                  void completeLink(email.trim());
                }
              : sendLink}
          >
            <label htmlFor="sign-in-email" className={styles.fieldLabel}>
              {confirmingLink ? "Enter the email this link was sent to" : "Email"}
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
            {confirmingLink ? null : (
              <button type="button" className={styles.textButton} onClick={() => setMode("sign-in")}>
                Use a password instead
              </button>
            )}
          </form>
        ) : (
          <form id="password-form" className={styles.passwordForm} onSubmit={withPassword}>
            <label htmlFor="sign-in-email" className={styles.fieldLabel}>Email</label>
            <input
              id="sign-in-email"
              className={styles.textField}
              type="email"
              autoComplete="email"
              required
              placeholder="you@example.com"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              disabled={disabled}
            />
            <div className={styles.passwordHead}>
              <label htmlFor="sign-in-password" className={styles.fieldLabel}>Password</label>
              {mode === "sign-in" ? (
                <button type="button" className={styles.textButton} onClick={() => void resetPassword()} disabled={disabled}>
                  {busy === "reset" ? "Sending…" : "Forgot password?"}
                </button>
              ) : (
                <small className={styles.hint}>At least {MIN_PASSWORD} characters</small>
              )}
            </div>
            <div className={styles.passwordRow}>
              <input
                id="sign-in-password"
                className={styles.textField}
                type={showPassword ? "text" : "password"}
                autoComplete={mode === "create" ? "new-password" : "current-password"}
                required
                minLength={mode === "create" ? MIN_PASSWORD : undefined}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                disabled={disabled}
              />
              <button
                type="button"
                className={styles.reveal}
                aria-label={showPassword ? "Hide password" : "Show password"}
                aria-pressed={showPassword}
                onClick={() => setShowPassword((value) => !value)}
              >
                <EyeMark open={showPassword} />
              </button>
            </div>
          </form>
        )}

        {showsTurnstile ? <p className={styles.humanLabel}>Let us know you are human</p> : null}
        {/* Outside the forms, so it stays (and keeps its token) when the member switches between them. */}
        {showsTurnstile ? <div ref={turnstileBox} className={styles.turnstile} /> : null}

        {verifying || linkSentTo || mode === "link" || confirmingLink ? null : (
          <>
            <button type="submit" form="password-form" className={styles.primary} disabled={disabled || !email.trim() || !password}>
              {busy === "password" ? "…" : mode === "create" ? "Create account" : "Sign in"}
            </button>
            <p className={styles.switch}>
              {mode === "create" ? "Already have an account?" : "New here?"}{" "}
              <button
                type="button"
                className={styles.textButton}
                onClick={() => {
                  setMode(mode === "create" ? "sign-in" : "create");
                  setMessage("");
                }}
              >
                {mode === "create" ? "Sign in" : "Create an account"}
              </button>
              {" · "}
              <button type="button" className={styles.textButton} onClick={() => setMode("link")}>
                Email me a link instead
              </button>
            </p>
          </>
        )}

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
