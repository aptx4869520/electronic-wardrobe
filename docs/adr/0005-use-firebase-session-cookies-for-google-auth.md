# ADR 0005: Use Firebase session cookies for Google authentication

Date: 2026-10-10

## Status

Accepted and live-verified on localhost; Vercel Preview verification remains pending.

## Context

The application shell needs one real account entry: `Log in` while signed out and `Profile` after
authentication. Relabeling the existing Profile link would create a fake state because `/profile`
currently reads the fixed `user_cielo` mock owner. Client-only Firebase state would also be
insufficient: a direct request could still render server data without server authorization.

The product will run on Vercel and later replace mock repositories with Firebase adapters. The
current checkpoint must introduce identity without coupling Firebase types to garment, outfit, or
profile UI.

## Decision

Google sign-in runs through the Firebase Web SDK only on `/login`. The resulting ID token is sent
to the same-origin `/api/auth/session` Route Handler. Firebase Admin verifies the token, requires a
recent sign-in, checks the temporary demo-owner mapping, and exchanges it for a five-day Firebase
session cookie with `HttpOnly`, `SameSite=Lax`, `Path=/`, and `Secure` in production.

The browser Firebase instance uses in-memory persistence and signs out after the exchange, so the
HttpOnly cookie is the only continuing session source. Session creation and deletion require an
exact same-origin request. Raw Firebase errors, tokens, and server credentials never reach the UI.

`/profile` is protected twice: `proxy.ts` performs a fast cookie-presence redirect, while the page
verifies the cookie and resolves owner identity again before repository access. Proxy is an
optimistic navigation guard, not the authorization boundary.

The Header uses a small client session provider that reads the same server session endpoint. This
keeps the shared static shell and public demo routes from becoming request-time routes. The central
navigation contains only Closet and Compose; the right account action becomes Log in or Profile.

## Temporary owner mapping

Only the Firebase UID in the server-only `FIREBASE_DEMO_OWNER_UID` variable may resolve to the
existing `user_cielo` mock archive. Missing configuration and every other UID fail closed. This is
an explicit bridge for one demo owner, not a production ownership model.

When Firebase repositories are implemented, Firebase UID becomes the domain owner ID and the
temporary mapper is removed. Server repository queries must derive owner identity only from the
verified session. Client Firestore access, if introduced, additionally requires Security Rules
that compare document ownership with `request.auth.uid`.

## Scope boundary

- `/profile` is private in this checkpoint.
- `/closet` and `/outfits` remain public demo surfaces so the assignment journey still works before
  a Firebase project is configured.
- Browser-saved looks remain device-local and do not appear in the server-rendered Profile.
- Development provider and credentials are environment-owned and remain outside the repository.
  No Firestore schema, deployment, or Security Rule is introduced by this checkpoint.

## Consequences

- Direct Profile requests cannot render owner data without a valid, linked Firebase session.
- The project still builds without Firebase environment values and presents an honest disabled
  login state instead of simulated success.
- The localhost Google sign-in, session exchange, protected Profile render, and reload persistence
  are accepted; logout/denial and a fixed Vercel Preview-domain pass remain release checks.
- Future Model and Social features remain independent modules; they are not represented by empty
  navigation or placeholder screens in this checkpoint.
