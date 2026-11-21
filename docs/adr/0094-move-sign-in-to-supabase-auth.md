# ADR 0094: Move sign-in from Firebase Authentication to Supabase Auth

Date: 2026-11-21

## Status

Accepted by the owner on 2026-11-21 ("同意搬遷，舊測試資料清掉，從本機驗證開始"). Replaces the Firebase
parts of ADR 0005 (session cookies), ADR 0032 (sign-in methods) and ADR 0051 (App Check) once the move
is done; those ADRs stay as the record of how it worked before.

## Context

Friend chat (ADR 0095) needs the browser to hear Supabase Realtime, and later features (presence, direct
uploads) need the same. With Firebase sign-in that works only through Supabase's third-party auth: the
Firebase project registered in Supabase, a `role: authenticated` claim added to every Firebase user
(blocking functions need the Identity Platform upgrade; otherwise an Admin SDK script and a forced token
refresh), and both Firebase and Supabase may bill monthly active users as the member count grows.
Firebase is used for sign-in only (5 files, about 1,150 lines in `src/features/auth`). There are no real
members yet, so this is the cheapest moment to move (Firebase's own scrypt password hashes would
otherwise need a first-sign-in bridge to carry over).

## Decision

1. Members sign in with Supabase Auth: Google, GitHub, email link and email with password, as now.
   Accounts live in `auth.users`; `app_users` is tied to them.
2. The old test data was removed on 2026-11-21 after the owner saw the list ("資料全部刪除"): every
   `public` table emptied in one transaction, and the 146 files in `garment-images/workspaces` deleted
   through the Storage API (bucket kept). A data dump and the files were saved in the session's scratch
   folder first. The 5 Firebase users are kept until the new sign-in is live ("Firebase 先保留").
3. Realtime is used as a doorbell only (ADR 0095): a private channel `inbox:<member id>` that only that
   member may listen to and only the server may ring; message content is always fetched through the
   server, which checks friendship and blocks each time.

## Validation so far (local Supabase, 2026-11-21)

- Email and password: sign up, sign in, wrong password refused.
- Email link: sent, opened, signed in; the same address lands on the password account (one wardrobe
  per person, as ADR 0032); a link asked for an unknown address does not create an account.
- Private Realtime channel with one policy on `realtime.messages`: the member subscribes; another member
  and a signed-out visitor are refused; a member's own send to someone else's channel is refused
  (`httpSend`: Unauthorized); the server's broadcast reaches only the member (about one second).
- Next.js (branch `spike/supabase-auth`, `@supabase/ssr` 0.12.7, `@supabase/supabase-js` 2.117.3, local
  only): sign-up in the browser, then a server component (`getClaims`) and a route handler (`getUser`)
  both see the member; sign-out clears both; an email link uses PKCE (`pkce_` token) and
  `/spike-auth/callback` exchanges the code for the cookies; a bad or missing code is refused; the
  browser client with the cookie session subscribes to its own `inbox:<id>` and hears a server ring.
- Found on the way: (a) with `cacheComponents` a page reading the session must render it inside
  `<Suspense>` (no `export const dynamic`); (b) the callback must redirect with a relative `Location`,
  since the dev server's own request URL says `localhost` while the cookies live on `127.0.0.1`;
  (c) local development needs `allowedDevOrigins: ["127.0.0.1"]`; (d) the session cookie is readable by
  page scripts (needed by the browser client), unlike today's httpOnly Firebase session cookie, so a
  script injection could take a session; (e) the public-env guard cannot see a legacy JWT
  service-role key (its role is base64), so production should use the new `sb_publishable_` and
  `sb_secret_` keys, which the guard already tells apart.
- GitHub (local OAuth app "Electronic Wardrobe (Local)", callback `http://127.0.0.1:54321/auth/v1/callback`,
  ID and secret from the git-ignored root `.env` through `env()` in `supabase/config.toml`): the owner
  signed in in the browser pane; the PKCE callback set the session; server component and route handler
  saw the member. One account per email, both ways: an email link for a GitHub account's address lands
  on that account; a GitHub sign-in for an address that already has a confirmed email account links
  GitHub to it (identities `email, github`, still one account).
- Required before switching, found here: email confirmation must be on in production
  (`enable_confirmations`). Locally a password sign-up is confirmed at once; with that in production,
  anyone could pre-register someone else's address with a password and gain that account when its
  owner later signs in with GitHub or Google. Supabase links only confirmed emails, so confirmation
  closes this.
- Google (local web client "Electronic Wardrobe (Local)" in its own Google Cloud project, consent screen
  External in Testing with the owner as test user, redirect `http://127.0.0.1:54321/auth/v1/callback`,
  `skip_nonce_check = false` since the redirect PKCE flow uses no nonce): the owner chose the account in
  the pane; server component and route handler saw the member. An email link for that address landed
  on the Google account; signing in with GitHub (same address) linked GitHub to it (identities
  `google, github`, still one account).
- The first Google try came back with `bad_oauth_state` ("OAuth state has expired"): the owner took a
  while on Google's account, unverified-app and consent screens. The real login page must catch this
  `error_code` on its return and offer "Try again" instead of landing on the home page.
- Strict run with production settings (email confirmation on, CAPTCHA on, sign-up hook on), local:
  - CAPTCHA (Turnstile, `[auth.captcha]`): sign-up, email link and password sign-in without a token are
    refused (`captcha_failed`); with Cloudflare's always-fail test secret a sign-up with a token is
    refused and makes no account. Cloudflare's always-pass test secret accepts any token, so refusing a
    forged token can only be checked with the real keys (Preview). The existing browser widget
    (`turnstile-client.ts`) still loads and returns a token; its token goes to Supabase as
    `captchaToken`, and the server-side check (`turnstile-gate.ts`) is no longer needed.
  - Email confirmation: no session at sign-up; password sign-in refused until confirmed.
  - Duplicate sign-up for a confirmed address: refused with `user_already_exists`, no second account,
    the first password still works and the second does not.
  - Sign-up limit in the Before User Created hook (a Postgres function, granted to
    `supabase_auth_admin` only, its log table RLS-protected): two new accounts per network per hour pass,
    the third gets 429 and makes no account; the first GitHub sign-in also passes through it. Locally
    the hook sees Docker's address (172.18.0.1); that it sees the visitor's real address must be
    checked on Preview.
  - Pre-account takeover, attempted: an attacker registered the owner's address with their own
    password (never confirmed); the owner then signed in with GitHub. Supabase kept the row but dropped
    the unconfirmed email identity: identities `github` only, confirmed, and the attacker's password is
    refused. The attacker's sign-up metadata may survive, so `app_users` must never take names or
    other fields from `user_metadata`.
- Content-Security-Policy (`src/lib/security/content-security-policy.ts`, report-only, production build):
  no violations on `/`, `/login`, `/plans` and the spike page; the Supabase API and the Turnstile script
  and widget are allowed; a request and an image to an outside host are reported, which is the point:
  a stolen session cannot be sent out by fetch or image. Inline scripts stay allowed (nonces do not fit
  cacheComponents), so this narrows (d) but does not remove it. Signed-in pages were not checked; run
  report-only on Preview after the switch before enforcing.
- Decided 2026-11-21 ("同意用 B"): a sign-up form always answers "check your email"; when the address
  already has an account, the mail says so and names its sign-in methods. Supabase's own responses
  reveal existing accounts (`user_already_exists`; "signups not allowed for otp"), so password sign-up
  goes through our server and email links use `shouldCreateUser: true` (plan: proposal 0002).
- Revised 2026-11-21 after phase 0 ("同意接受風險，用簡化設計"): anyone calling Supabase Auth directly can
  still tell whether an address has an account (a repeated sign-up returns a user with 0 identities; an
  email link with `shouldCreateUser: false` answers `otp_disabled` for unknown addresses), and no
  setting turns that off. Each such probe needs a solved Turnstile challenge. The owner accepted this.
  So sign-up stays in the browser (the hook then sees the visitor's real address; `Sb-Forwarded-For`
  did not reach the hook), our pages always use `shouldCreateUser: true` and always say "check your
  email", and when Supabase answers that the address exists our server mails "you already have an
  account" (at most one per address per hour; Supabase sends nothing itself). Phone confirmation is
  also on, so a repeated sign-up no longer returns `user_already_exists`. Password reset and wrong
  passwords do not reveal accounts. The cloud project signs with ES256, so `getClaims()` verifies
  locally. Production needs its own GitHub and Google OAuth apps, the Google
  consent screen published, real Turnstile keys, and custom SMTP.

## Implementation (2026-11-21, branch `feature/supabase-auth`, local only)

- Phase 1: migration `20261121090000_supabase_auth_sign_up_limit.sql` (Before User Created hook; Vault
  key `sign_up_hash_secret`), DB-tested. Phase 2: `getClaims()` session, `/auth/callback`, proxy refresh
  on every route, names and pictures only from Google/GitHub identities, receipts from the confirmed
  Supabase address. Phase 3: Supabase login page, `/account/new-password`, sign-out, "already
  registered" mail (option B), report-only CSP; Firebase code and packages removed.
- Checked in the browser against local Supabase: password sign-up, confirmation link, account with
  sample pieces; a repeated sign-up shows the same words and its password does not work; sign-out;
  password sign-in; email link for a new address; password reset to the new page (old password then
  refused); GitHub with GitHub's name and picture; `/profile` while signed out; callback errors and an
  expired OAuth state at the home page; a link opened in another browser. CSP with a signed-in member:
  no violations once Supabase Storage and Google/GitHub pictures were allowed (React's dev build needs
  `eval`, allowed in development only).
- Found and handled: Supabase reports a confirmation-link session as `amr` `email/signup` (and a reset
  as `recovery`); a proxy redirect must be absolute, so it is built from the browser's Host header; two
  reset requests in a row leave only the newer link usable (PKCE).
- Known limits: a member who signed up with an email link is shown "Password" as their method on that
  first visit (Supabase does not tell the two apart); the "already registered" mail and the database
  role's access to `auth.users` were not exercised locally (no Resend key) and must be checked on
  Preview.

- Cloud, 2026-11-21 (owner: "同意，套用雲端 migration"): `20261121090000` applied with `db push --linked`
  (the only pending one) and read back in `migration list`; the Vault key `sign_up_hash_secret` was made
  in the database from random bytes, never shown. Read back: the function exists as security definer,
  only `supabase_auth_admin` may run it; one call inside a rolled-back block returned `{}` and recorded
  one hashed row (so Vault and pgcrypto work there), and no row was left. The hook is not switched on
  in the dashboard yet, so nothing uses it.

## Preview checks (2026-11-22, branch `feature/supabase-auth`, cloud project)

- Turnstile: a real token passes and a forged one is refused (Cloudflare `invalid-input-response`, so
  the cloud secret itself is right); sign-up and email links without a token get `captcha_failed`.
- Password rule: 8 letters with no digit refused by the cloud (`weak_password`).
- Email and password sign-up: confirmation mail from `Ordrobe <support@ordrobe.com>` through Resend,
  SPF, DKIM (`d=ordrobe.com`) and DMARC pass; the first one landed in spam (new domain), later ones in
  the inbox. The email link signs in when opened in the same browser.
- GitHub and Google: both secrets work, and both joined the same account (one row in Users, providers
  Email, GitHub, Google).
- Sign-up hook: one row at the sign-up, and its keyed hash equals the owner's own public address, so
  the hook sees the visitor's real address; linking GitHub and Google added no rows.
- Found and fixed: `app_metadata.provider` names only the first way into an account, so an email
  account signed in with GitHub came out as method "other" and lost its confirmed address (which
  turns off the unlimited try-on list). The session now reads `app_metadata.providers`; a session
  through an account with both Google and GitHub is "google-or-github". Settings → Account shows every
  linked way in and the address half hidden behind an eye.

- Owner, 2026-11-22, on signing up again with a registered address: keep one screen for both cases
  ("同一畫面，但文字說清楚"), now saying both: a new address gets a confirmation link, an existing
  account gets an email saying how to sign in. The "already registered" email has the account emails' look.
- Replaced the same day (owner: "改成直接告知已註冊"), superseding decision B of 2026-11-21 for the
  sign-up page: signing up with a registered address now says "This email already has an account"
  and turns to signing in with the address kept; the reminder email is still sent. Why: Supabase's own
  API already tells whether an address has an account (accepted above), so the uniform answer only
  hid it from people using the page; a wardrobe account is not sensitive to have; and members who
  forgot they had signed up were left confused. Each probe still needs a solved Turnstile and is rate
  limited. Password reset and wrong passwords still do not reveal accounts.

## Consequences

- One provider for data, files, Realtime and accounts; RLS can use `auth.uid()` directly.
- App Check with reCAPTCHA Enterprise is replaced; Supabase Auth offers hCaptcha or Turnstile.
- Supabase Auth sends sign-in mail; production needs custom SMTP (Resend is already used, ADR 0085).
- Everything depends on Supabase being up, as the data already did.
