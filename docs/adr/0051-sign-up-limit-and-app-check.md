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
