"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { finishSignIn, notifyExistingAccount } from "@/features/auth/actions/sign-in";
import { useAuthSession } from "@/features/auth/components/auth-session-provider";
import { mailboxFor } from "@/features/auth/mailbox-link";
import { GitHubMark, GoogleMark, MailMark } from "@/features/auth/components/provider-marks";
import { mountTurnstile, turnstileSiteKey, type TurnstileWidget } from "@/features/auth/turnstile-client";
import styles from "@/features/auth/components/login-panel.module.css";
import { createSupabaseBrowserAuthClient } from "@/lib/supabase-auth/browser";

interface LoginPanelProps {
  readonly returnPath: string;
  readonly initialNotice?: string;
}

// Supabase Auth's error codes (ADR 0094), in the site's words.
const errorMessages: Record<string, string> = {
  invalid_credentials: "That email and password do not match. Try again, or reset your password.",
  email_not_confirmed: "Confirm your email first: open the link we sent you, then sign in.",
  weak_password: "Choose a stronger password: at least 8 characters, with letters and numbers.",
  email_address_invalid: "Enter a valid email address.",
  validation_failed: "Check the email address and try again.",
  captcha_failed: "We could not confirm you are not a bot. Reload the page and try again.",
  over_email_send_rate_limit: "An email was sent to this address a moment ago. Wait a minute, then try again.",
  over_request_rate_limit: "Too many tries. Wait a few minutes, then try again.",
  signup_disabled: "New accounts cannot be made right now.",
  user_banned: "This account cannot sign in.",
  network: "Check your connection and try again.",
};
// The sign-up limit (Before User Created hook) answers 429 with its own message.
const SIGN_UP_LIMITED = "Too many new accounts were made from this network. Please try again later.";

// Sign-in methods (ADR 0032, moved to Supabase Auth in ADR 0094). Google and GitHub leave the page and
// come back through /auth/callback; Supabase links them to an existing account with the same address.
type Method = "google" | "github";
const MIN_PASSWORD = 8;

function EyeMark({ open }: { readonly open: boolean }) {
  return (
    <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
      <path d="M2 10s3-5.5 8-5.5S18 10 18 10s-3 5.5-8 5.5S2 10 2 10z" />
      <circle cx="10" cy="10" r="2.4" />
      {open ? null : <path d="M3.5 16.5l13-13" />}
    </svg>
  );
}

const METHODS: readonly { readonly id: Method; readonly label: string; readonly mark: () => React.JSX.Element }[] = [
  { id: "google", label: "Continue with Google", mark: GoogleMark },
  { id: "github", label: "Continue with GitHub", mark: GitHubMark },
];

interface AuthFailure {
  readonly code?: string;
  readonly status?: number;
  readonly name?: string;
}

function failureMessage(error: AuthFailure): string {
  if (error.status === 429 && !error.code?.startsWith("over_")) return SIGN_UP_LIMITED;
  if (error.name === "AuthRetryableFetchError") return errorMessages.network;
  return (error.code && errorMessages[error.code]) || "Sign-in could not be completed. Please try again.";
}

export function LoginPanel({ returnPath, initialNotice }: LoginPanelProps) {
  const router = useRouter();
  const { status } = useAuthSession();
  const isConfigured = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
  const supabase = useMemo(() => (isConfigured ? createSupabaseBrowserAuthClient() : null), [isConfigured]);
  const [busy, setBusy] = useState<Method | "email" | "password" | "reset" | "resend" | null>(null);
  const [message, setMessage] = useState(initialNotice ?? "");
  // "guide": one more step is needed; "error": the request failed.
  const [tone, setTone] = useState<"guide" | "error">("guide");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  // Signing in with a password, making an account with one, or asking for an email link instead.
  const [mode, setMode] = useState<"sign-in" | "create" | "link">("sign-in");
  // After a sign-up or an email-link request: always the same words (option B, ADR 0094).
  const [sentTo, setSentTo] = useState<{ readonly address: string; readonly kind: "confirm" | "link" } | null>(null);
  // A password sign-in refused because the address is not confirmed: offer the link again.
  const [unconfirmed, setUnconfirmed] = useState<string | null>(null);
  // Turnstile's box, shown on the page while it is open; its token goes to Supabase (ADR 0094).
  const turnstileBox = useRef<HTMLDivElement>(null);
  const turnstile = useRef<Promise<TurnstileWidget | null> | null>(null);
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

  // Each request takes a fresh Turnstile token (each works once).
  const captchaToken = async () => (await (await turnstile.current)?.take()) ?? undefined;
  const callback = (next: string) => `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`;

  function fail(error: AuthFailure) {
    setTone("error");
    setMessage(failureMessage(error));
    setBusy(null);
  }

  async function signInWith(method: Method) {
    if (!supabase) return;
    setBusy(method);
    setMessage("");
    const { error } = await supabase.auth.signInWithOAuth({ provider: method, options: { redirectTo: callback(returnPath) } });
    // On success the browser is already leaving for Google or GitHub.
    if (error) fail(error);
  }

  async function sendLink(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase) return;
    const address = email.trim();
    setBusy("email");
    setMessage("");
    // shouldCreateUser: a member and a new address get the same answer (ADR 0094).
    const { error } = await supabase.auth.signInWithOtp({
      email: address,
      options: { shouldCreateUser: true, emailRedirectTo: callback(returnPath), captchaToken: await captchaToken() },
    });
    if (error) {
      fail(error);
      return;
    }
    setSentTo({ address, kind: "link" });
    setBusy(null);
  }

  async function withPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase) return;
    const address = email.trim();
    if (mode === "create" && password.length < MIN_PASSWORD) {
      setTone("error");
      setMessage(errorMessages.weak_password);
      return;
    }
    setBusy("password");
    setMessage("");
    setUnconfirmed(null);
    if (mode === "create") {
      const { data, error } = await supabase.auth.signUp({
        email: address,
        password,
        options: { emailRedirectTo: callback(returnPath), captchaToken: await captchaToken() },
      });
      if (error) {
        fail(error);
        return;
      }
      setPassword("");
      setBusy(null);
      // An address that already has an account comes back with no identities. Since 2026-11-22 (owner:
      // "改成直接告知已註冊", ADR 0094) the page says so and turns to signing in, the address kept; the
      // owner still gets the email naming the ways in, in case it was not them.
      if (data.user && (data.user.identities?.length ?? 0) === 0) {
        void notifyExistingAccount(address);
        setMode("sign-in");
        setTone("guide");
        setMessage("This email already has an account. Sign in below, or use Forgot password.");
        return;
      }
      setSentTo({ address, kind: "confirm" });
      return;
    }
    const { error } = await supabase.auth.signInWithPassword({ email: address, password, options: { captchaToken: await captchaToken() } });
    if (error) {
      if (error.code === "email_not_confirmed") setUnconfirmed(address);
      fail(error);
      return;
    }
    await finishSignIn().catch(() => undefined);
    // A full load, so nothing rendered for the previous visitor survives in the router cache.
    window.location.replace(returnPath);
  }

  async function resendConfirmation() {
    if (!supabase || !unconfirmed) return;
    setBusy("resend");
    const { error } = await supabase.auth.resend({
      type: "signup",
      email: unconfirmed,
      options: { emailRedirectTo: callback(returnPath), captchaToken: await captchaToken() },
    });
    if (error) {
      fail(error);
      return;
    }
    setTone("guide");
    setMessage(`A new link is on its way to ${unconfirmed}.`);
    setBusy(null);
  }

  async function resetPassword() {
    if (!supabase) return;
    const address = email.trim();
    if (!address) {
      setTone("guide");
      setMessage("Enter your email above, then press Forgot password again.");
      return;
    }
    setBusy("reset");
    setMessage("");
    const { error } = await supabase.auth.resetPasswordForEmail(address, {
      redirectTo: callback("/account/new-password"),
      captchaToken: await captchaToken(),
    });
    if (error && error.code !== "over_email_send_rate_limit") {
      fail(error);
      return;
    }
    setTone("guide");
    // The same words whether or not the address has an account, so this cannot be used to find one.
    setMessage(`If ${address} has a password here, a link to choose a new one is on its way.`);
    setBusy(null);
  }

  const disabled = !isConfigured || busy !== null || status === "authenticated";
  const mailbox = sentTo ? mailboxFor(sentTo.address) : null;

  function switchMode(next: "sign-in" | "create" | "link") {
    setMode(next);
    setMessage("");
    setUnconfirmed(null);
  }

  return (
    <section className={styles.panel} aria-labelledby="login-title" aria-busy={busy !== null}>
      <div className={styles.copy}>
        <h1 id="login-title">{sentTo ? "Check your email." : mode === "create" ? "Create your wardrobe." : "Sign in to your wardrobe."}</h1>

        {/* Signing in or making an account (2026-11-22): two tabs at the top, so the current one is plain. */}
        {sentTo || mode === "link" ? null : (
          <div className={styles.tabs} role="group" aria-label="Sign in or create an account">
            <button type="button" aria-pressed={mode === "sign-in"} onClick={() => switchMode("sign-in")}>Sign in</button>
            <button type="button" aria-pressed={mode === "create"} onClick={() => switchMode("create")}>Create account</button>
          </div>
        )}

        {/* Once a link is on its way, the page shows only that, so the next step is plain. */}
        {sentTo ? null : (
          <>
            <div className={styles.methods}>
              {METHODS.map((method) => (
                <button key={method.id} className={styles.providerButton} type="button" onClick={() => void signInWith(method.id)} disabled={disabled}>
                  <method.mark />
                  <span>{busy === method.id ? "Connecting…" : method.label}</span>
                </button>
              ))}
            </div>

            <p className={styles.divider}><span>or</span></p>
          </>
        )}

        {sentTo ? (
          <div className={styles.verify} role="status">
            <p>
              {sentTo.kind === "confirm"
                ? <>We sent a link to <strong>{sentTo.address}</strong>. Open it to confirm your email and come in.</>
                : <>We sent a sign-in link to <strong>{sentTo.address}</strong>. Open it in this browser to come straight back in.</>}
            </p>
            {mailbox ? (
              <a className={styles.primary} href={mailbox.url} target="_blank" rel="noopener noreferrer">{mailbox.label}</a>
            ) : null}
            <p className={styles.switch}>
              Not there? Check spam.{" "}
              <button
                type="button"
                className={styles.textButton}
                onClick={() => {
                  setSentTo(null);
                  switchMode("sign-in");
                }}
              >
                Wrong address?
              </button>
            </p>
          </div>
        ) : mode === "link" ? (
          <form className={styles.emailForm} onSubmit={sendLink}>
            <label htmlFor="sign-in-email" className={styles.fieldLabel}>Email</label>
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
                {busy === "email" ? "…" : "Send link"}
              </button>
            </div>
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

        {/* Outside the forms, so it stays (and keeps its token) when the member switches between them.
            It takes no room unless Cloudflare asks this visitor to tick it (2026-11-22). */}
        {showsTurnstile ? <div ref={turnstileBox} className={styles.turnstile} /> : null}

        {/* Messages sit right above the button they answer (2026-11-22). */}
        {!isConfigured ? (
          <p className={styles.notice} role="status">
            Sign-in has not been configured for this environment yet.
          </p>
        ) : message ? (
          <p className={styles.notice} data-tone={tone} role="alert">
            {message}
            {unconfirmed ? (
              <>
                {" "}
                <button type="button" className={styles.textButton} onClick={() => void resendConfirmation()} disabled={busy !== null}>
                  {busy === "resend" ? "Sending…" : "Send the link again"}
                </button>
              </>
            ) : null}
          </p>
        ) : null}

        {sentTo ? null : mode === "link" ? (
          <p className={styles.switch}>
            <button type="button" className={styles.textButton} onClick={() => switchMode("sign-in")}>
              Use a password instead
            </button>
          </p>
        ) : (
          <>
            <button type="submit" form="password-form" className={styles.primary} disabled={disabled || !email.trim() || !password}>
              {busy === "password" ? "…" : mode === "create" ? "Create account" : "Sign in"}
            </button>
            <p className={styles.switch}>
              <button type="button" className={styles.textButton} onClick={() => switchMode("link")}>
                Email me a sign-in link instead
              </button>
            </p>
          </>
        )}

        <p className={styles.legal}>
          By continuing you agree to the <Link href="/terms">terms</Link> and{" "}
          <Link href="/privacy">privacy policy</Link>.
        </p>
      </div>
    </section>
  );
}
