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
import { REFERRAL_POINTS } from "@/features/credits/pricing";
import { formatInviteCode, normalizeInviteCode } from "@/features/friends/invite-code";
import { checkReferralCode } from "@/features/referrals/actions/check-referral-code";
import { keepReferralCode } from "@/features/referrals/referral-cookie";
import { flagFields } from "@/components/required-field/required-field";
import { useMessages } from "@/i18n/client";
import type { Messages } from "@/i18n/messages";
import { createSupabaseBrowserAuthClient } from "@/lib/supabase-auth/browser";

interface LoginPanelProps {
  readonly returnPath: string;
  readonly initialNotice?: string;
  // The ?reason= of the login page; the words come from the dictionary in the visitor's language.
  readonly reason?: string;
  // From a member's sign-up link (?ref=, ADR 0110): opens on making an account with the code filled in.
  readonly referralCode?: string;
}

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

const METHODS: readonly { readonly id: Method; readonly label: "continueWithGoogle" | "continueWithGitHub"; readonly mark: () => React.JSX.Element }[] = [
  { id: "google", label: "continueWithGoogle", mark: GoogleMark },
  { id: "github", label: "continueWithGitHub", mark: GitHubMark },
];

interface AuthFailure {
  readonly code?: string;
  readonly status?: number;
  readonly name?: string;
}

// Supabase Auth's error codes (ADR 0094), in the site's words (the dictionary's login.errors).
function failureMessage(error: AuthFailure, t: Messages["account"]["login"]): string {
  const errors: Readonly<Record<string, string>> = t.errors;
  // The sign-up limit (Before User Created hook) answers 429 with its own message.
  if (error.status === 429 && !error.code?.startsWith("over_")) return t.signUpLimited;
  if (error.name === "AuthRetryableFetchError") return t.errors.network;
  return (error.code && Object.hasOwn(errors, error.code) && errors[error.code]) || t.failed;
}

export function LoginPanel({ returnPath, initialNotice, reason, referralCode }: LoginPanelProps) {
  const t = useMessages().account.login;
  const reasons: Readonly<Record<string, string>> = t.reasons;
  const router = useRouter();
  const { status } = useAuthSession();
  const isConfigured = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
  const supabase = useMemo(() => (isConfigured ? createSupabaseBrowserAuthClient() : null), [isConfigured]);
  const [busy, setBusy] = useState<Method | "email" | "password" | "reset" | "resend" | null>(null);
  const [message, setMessage] = useState((reason && Object.hasOwn(reasons, reason) ? reasons[reason] : undefined) ?? initialNotice ?? "");
  // "guide": one more step is needed; "error": the request failed.
  const [tone, setTone] = useState<"guide" | "error">("guide");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  // Signing in with a password, making an account with one, or asking for an email link instead.
  const [mode, setMode] = useState<"sign-in" | "create" | "link">(referralCode ? "create" : "sign-in");
  // Someone else's referral code, while making an account (ADR 0110).
  const [referralOpen, setReferralOpen] = useState(Boolean(referralCode));
  const [referral, setReferral] = useState(referralCode ? formatInviteCode(referralCode) : "");
  const [referralState, setReferralState] = useState<"idle" | "known" | "not-found">("idle");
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
    setMessage(failureMessage(error, t));
    setBusy(null);
  }

  // Whether the code is anyone's. A check that cannot be made does not stand in the way.
  async function checkReferral(): Promise<boolean> {
    if (!referral.trim()) return true;
    const found = await checkReferralCode(referral).catch(() => "unavailable" as const);
    setReferralState(found === "unavailable" ? "idle" : found);
    return found !== "not-found";
  }

  // Before a sign-up leaves the page: the code goes with it, or an earlier one is cleared. Signing in
  // carries none. Not ok when the code is nobody's, so the bonus is not lost without a word.
  async function carryReferral(): Promise<{ readonly ok: boolean; readonly code: string | null }> {
    if (mode !== "sign-in" && !await checkReferral()) {
      setReferralOpen(true);
      setTone("guide");
      setMessage(t.referralFix);
      setBusy(null);
      return { ok: false, code: null };
    }
    const code = mode !== "sign-in" ? normalizeInviteCode(referral) : null;
    keepReferralCode(code);
    return { ok: true, code };
  }

  async function signInWith(method: Method) {
    if (!supabase) return;
    setBusy(method);
    setMessage("");
    if (!(await carryReferral()).ok) return;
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
    const carried = await carryReferral();
    if (!carried.ok) return;
    // shouldCreateUser: a member and a new address get the same answer (ADR 0094).
    const { error } = await supabase.auth.signInWithOtp({
      email: address,
      options: {
        shouldCreateUser: true,
        emailRedirectTo: callback(returnPath),
        captchaToken: await captchaToken(),
        ...(carried.code ? { data: { referral_code: carried.code } } : {}),
      },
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
      setMessage(t.errors.weak_password);
      return;
    }
    setBusy("password");
    setMessage("");
    setUnconfirmed(null);
    if (mode === "create") {
      const carried = await carryReferral();
      if (!carried.ok) return;
      const { data, error } = await supabase.auth.signUp({
        email: address,
        password,
        options: {
          emailRedirectTo: callback(returnPath),
          captchaToken: await captchaToken(),
          // Kept with the account as well: the link may be opened in another browser.
          ...(carried.code ? { data: { referral_code: carried.code } } : {}),
        },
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
        setMessage(t.existingAccount);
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
    setMessage(t.resent(unconfirmed));
    setBusy(null);
  }

  async function resetPassword() {
    if (!supabase) return;
    const address = email.trim();
    if (!address) {
      const field = document.getElementById("sign-in-email");
      if (field) flagFields([field]);
      setTone("guide");
      setMessage(t.enterEmailFirst);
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
    setMessage(t.resetSent(address));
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
        <h1 id="login-title">{sentTo ? t.titleCheckEmail : mode === "create" ? t.titleCreate : t.titleSignIn}</h1>

        {/* Signing in or making an account (2026-11-22): two tabs at the top, so the current one is plain. */}
        {sentTo || mode === "link" ? null : (
          <div className={styles.tabs} role="group" aria-label={t.modeGroup}>
            <button type="button" aria-pressed={mode === "sign-in"} onClick={() => switchMode("sign-in")}>{t.tabSignIn}</button>
            <button type="button" aria-pressed={mode === "create"} onClick={() => switchMode("create")}>{t.tabCreate}</button>
          </div>
        )}

        {/* Once a link is on its way, the page shows only that, so the next step is plain. */}
        {sentTo ? null : (
          <>
            {/* An email link can make an account too, so a code already given stays in sight there. */}
            {mode === "create" || (mode === "link" && referralOpen) ? (
              <div className={styles.referral} data-open={referralOpen || undefined}>
                {referralOpen ? null : (
                  <button type="button" className={styles.textButton} disabled={disabled} onClick={() => setReferralOpen(true)}>{t.haveReferral}</button>
                )}
                <div className={styles.referralGrow}>
                  <div>
                    <label htmlFor="referral-code" className={styles.fieldLabel}>{t.referral}</label>
                    <input
                      id="referral-code"
                      className={styles.textField}
                      value={referral}
                      autoComplete="off"
                      autoCapitalize="characters"
                      spellCheck={false}
                      maxLength={12}
                      placeholder="K7QM-2XPA"
                      disabled={disabled}
                      aria-describedby="referral-hint"
                      aria-invalid={referralState === "not-found" || undefined}
                      onChange={(event) => {
                        setReferral(event.target.value);
                        setReferralState("idle");
                        setMessage("");
                      }}
                      onBlur={() => void checkReferral()}
                    />
                    <small id="referral-hint" className={styles.referralHint} data-state={referralState} role="status">
                      {referralState === "known"
                        ? t.referralKnown(REFERRAL_POINTS.signup)
                        : referralState === "not-found" ? t.referralNotFound : t.referralHint(REFERRAL_POINTS.signup, REFERRAL_POINTS.firstPurchase)}
                    </small>
                  </div>
                </div>
              </div>
            ) : null}

            <div className={styles.methods}>
              {METHODS.map((method) => (
                <button key={method.id} className={styles.providerButton} type="button" onClick={() => void signInWith(method.id)} disabled={disabled}>
                  <method.mark />
                  <span>{busy === method.id ? t.connecting : t[method.label]}</span>
                </button>
              ))}
            </div>

            <p className={styles.divider}><span>{t.or}</span></p>
          </>
        )}

        {sentTo ? (
          <div className={styles.verify} role="status">
            <p>
              {sentTo.kind === "confirm"
                ? <>{t.confirmSentBefore}<strong>{sentTo.address}</strong>{t.confirmSentAfter}</>
                : <>{t.linkSentBefore}<strong>{sentTo.address}</strong>{t.linkSentAfter}</>}
            </p>
            {mailbox ? (
              <a className={styles.primary} href={mailbox.url} target="_blank" rel="noopener noreferrer">{t.openMailbox(mailbox.name)}</a>
            ) : null}
            <p className={styles.switch}>
              {t.notThere}{" "}
              <button
                type="button"
                className={styles.textButton}
                onClick={() => {
                  setSentTo(null);
                  switchMode("sign-in");
                }}
              >
                {t.wrongAddress}
              </button>
            </p>
          </div>
        ) : mode === "link" ? (
          <form className={styles.emailForm} onSubmit={sendLink}>
            <label htmlFor="sign-in-email" data-required-mark className={styles.fieldLabel}>{t.email}</label>
            <div className={styles.emailRow}>
              <span className={styles.emailMark}><MailMark /></span>
              <input
                id="sign-in-email"
                type="email"
                autoComplete="email"
                required
                placeholder={t.emailPlaceholder}
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                disabled={disabled}
              />
              <button type="submit" disabled={disabled}>
                {busy === "email" ? "…" : t.sendLink}
              </button>
            </div>
          </form>
        ) : (
          <form id="password-form" className={styles.passwordForm} onSubmit={withPassword}>
            <label htmlFor="sign-in-email" data-required-mark className={styles.fieldLabel}>{t.email}</label>
            <input
              id="sign-in-email"
              className={styles.textField}
              type="email"
              autoComplete="email"
              required
              placeholder={t.emailPlaceholder}
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              disabled={disabled}
            />
            <div className={styles.passwordHead}>
              <label htmlFor="sign-in-password" data-required-mark className={styles.fieldLabel}>{t.password}</label>
              {mode === "sign-in" ? (
                <button type="button" className={styles.textButton} onClick={() => void resetPassword()} disabled={disabled}>
                  {busy === "reset" ? t.sending : t.forgotPassword}
                </button>
              ) : (
                <small className={styles.hint}>{t.minPassword(MIN_PASSWORD)}</small>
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
                aria-label={showPassword ? t.hidePassword : t.showPassword}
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
            {t.notConfigured}
          </p>
        ) : message ? (
          <p className={styles.notice} data-tone={tone} role="alert">
            {message}
            {unconfirmed ? (
              <>
                {" "}
                <button type="button" className={styles.textButton} onClick={() => void resendConfirmation()} disabled={busy !== null}>
                  {busy === "resend" ? t.sending : t.sendAgain}
                </button>
              </>
            ) : null}
          </p>
        ) : null}

        {sentTo ? null : mode === "link" ? (
          <p className={styles.switch}>
            <button type="button" className={styles.textButton} onClick={() => switchMode("sign-in")}>
              {t.usePasswordInstead}
            </button>
          </p>
        ) : (
          <>
            <button type="submit" form="password-form" className={styles.primary} disabled={disabled}>
              {busy === "password" ? "…" : mode === "create" ? t.submitCreate : t.submitSignIn}
            </button>
            <p className={styles.switch}>
              <button type="button" className={styles.textButton} onClick={() => switchMode("link")}>
                {t.emailLinkInstead}
              </button>
            </p>
          </>
        )}

        <p className={styles.legal}>
          {t.legalBefore}<Link href="/terms">{t.terms}</Link>{t.legalAnd}
          <Link href="/privacy">{t.privacy}</Link>{t.legalAfter}
        </p>
      </div>
    </section>
  );
}
