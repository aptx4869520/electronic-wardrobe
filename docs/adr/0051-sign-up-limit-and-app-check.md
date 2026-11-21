# ADR 0051: A sign-up limit per address, and App Check at sign-in

Date: 2026-10-24

## Status

Accepted by the owner on 2026-10-24 ("好 先做IP頻率限制 人機也可以做"). Two-step verification (MFA) was
not taken: sign-in is Google, GitHub or an email link, so a member's own Google or GitHub two-step
verification already guards the account, and Firebase MFA needs the Identity Platform upgrade.

## Context

Each new account gets sample pieces and a daily try-on allowance (paid model calls), so scripted sign-ups
cost money. An account is created at the session exchange (`POST /api/auth/session`) and, failing that,
by any page on the next visit, so a limit has to act before the session cookie is set.

## Decisions

1. **Sign-up limit**: before the session cookie, an identity with no account is counted against its
   address: at most 30 new accounts per hour and 100 per day (`SIGN_UP_LIMITS`; generous so a class on
   one network is not stopped). Over the limit the exchange answers 429 `AUTH_RATE_LIMITED`; existing
   members are never limited. Counting takes a per-address advisory lock, so simultaneous sign-ups
   cannot all pass. A database failure lets the sign-in through.
2. **Storage**: `public.sign_up_events (address_hash, created_at)`, migration
   `20261024090000_sign_up_events.sql`, RLS on and no API grants. The address (Vercel's `x-real-ip`,
   else the first `x-forwarded-for`) is stored only as an HMAC (`SIGN_UP_HASH_SECRET`, else the
   Supabase service key); rows older than a day are deleted as new ones arrive.
3. **App Check**: with `NEXT_PUBLIC_RECAPTCHA_ENTERPRISE_SITE_KEY` set, the browser starts App Check
   with a score-based reCAPTCHA Enterprise provider (no puzzle; the debug provider on localhost) and
   sends its token with the session exchange. `APP_CHECK_MODE` decides the server's part: `off`
   (default), `monitor` (log failures only) or `enforce` (401 `AUTH_APP_CHECK_FAILED`).
4. **Rollout**: monitor first; enforce at the exchange, and for Firebase Authentication in the Firebase
   console, only once monitoring shows real visitors pass on every domain in use.

## Consequences

- reCAPTCHA Enterprise assessments beyond the free quota are billed (about two per visitor-hour).
- Preview deployments have changing addresses; the reCAPTCHA key's domains must cover the ones used.
- Behind a shared address, the 31st new account in an hour waits; the limit is a constant to raise.

## Addendum (2026-10-24): Cloudflare Turnstile instead of App Check

Accepted by the owner ("好 改用Turnstile 做法1"); replaces decisions 3 and 4 and the reCAPTCHA cost note.

- **Turnstile, checked by our server only.** When `NEXT_PUBLIC_TURNSTILE_SITE_KEY` is set, the login panel
  loads Turnstile just before the session exchange, renders an execute-on-demand widget that appears only
  for visitors Cloudflare is unsure about, and sends its single-use token in `x-turnstile-token`. The
  exchange asks Cloudflare's Siteverify (`TURNSTILE_SECRET_KEY`, the visitor's address, 10 s timeout).
- `TURNSTILE_MODE` is `off` (default), `monitor` (log only) or `enforce` (401 `AUTH_BOT_CHECK_FAILED`).
  If Cloudflare cannot be reached the sign-in goes on, logged; the sign-up limit still applies.
- Why not App Check: Turnstile is free with unlimited verifications, needs no Google reCAPTCHA, and has
  test keys that always pass on localhost. The cost: Firebase's own Auth endpoints (sending email links)
  are not covered; Firebase's own quotas guard those, and the costly step, account creation, is.
- Hostnames: one widget allows ten, each covering its subdomains. Whether `vercel.app` may be added is
  unconfirmed; otherwise list the stable Preview alias and the production domain.

## Addendum (2026-10-24): Turnstile on the page, and email and password

Owner's request, after Cloudflare's own sign-in page. The Turnstile box now shows on the sign-in page
("Let us know you are human") from the moment it opens, usually ticking itself; its token is renewed
before it lapses and replaced after each use, and it sits outside the forms so switching between them
keeps it. Email and password joins Google, GitHub and the email link (now the third choice): sign in,
create an account (at least 8 characters; a confirmation email is sent but not waited for) and
Forgot password (the same answer whether or not the address has an account). The Email/Password
provider must be switched on in Firebase.

## Addendum (2026-11-22): Turnstile only when needed

The owner found the sign-in page busy and chose "需要時才出現". The widget now renders with
`appearance: "interaction-only"`: it still checks every visitor as the page opens and its token still goes
with each request, but nothing shows unless Cloudflare asks that visitor for a click. The "Let us know you
are human" label is gone. Protection is unchanged; visitors no longer see that the page is guarded.
