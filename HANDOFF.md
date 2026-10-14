# Handoff

## Current status

The current branch is `feature/database-foundation` at the locally verified account-bootstrap
checkpoint. The assignment-demo journey still covers Landing, Closet, URL-backed garment detail,
same-browser Quiet Canvas Compose, Google Login, and a protected Profile summary. Firebase Auth/session
remains implemented; ADR 0006 selects Supabase PostgreSQL as the first durable data adapter.
The local PostgreSQL migration, server-only connection/transaction boundary, and atomic verified
identity → app user → personal workspace bootstrap now exist. No feature repository, Supabase Cloud
connection, data cutover, or product-route behavior was created. Deployment,
Vercel configuration, and Preview authentication are unverified from this branch; no commit, push, or
release tag was made for this checkpoint. No production/deployed code branch was changed or pushed;
the branch Vercel deploys is not established by local evidence.

The local Phase 1 rendered stabilization matrix is complete. Real localhost Google sign-in,
protected Profile rendering, reload-persistent session, and missing/forged-session denial are
verified. Interactive logout also cleared the active session and denied the next direct Profile
request. The Vercel Preview-domain pass remains deferred and unverified.

The durable contract is in [DATA_PLATFORM.md](./docs/DATA_PLATFORM.md), with execution rules in
[AI_DATA_WORKFLOW.md](./docs/AI_DATA_WORKFLOW.md). ADR 0006 supersedes only ADR 0004/0005's future
Firestore/Firebase data-adapter assumptions; it keeps their current browser persistence and Firebase
authentication/session decisions intact.

The migration applied successfully in both an embedded PostgreSQL compatibility environment and the
native isolated Supabase PostgreSQL stack. The embedded pass covered 12 direct integrity checks;
Supabase CLI `v2.120.0` rebuilt the database from zero, passed all 27 pgTAP checks, and reported no
schema lint errors. No cloud login, project link, push, or deployment occurred.

Local integration tests also verified first/repeated account bootstrap, preservation of the original
profile claims, ten concurrent calls for one Firebase subject, separation of two subjects, rejection
of incomplete ownership state, and transaction rollback. The durable session seam is not used by a
route yet, so the browser-visible behavior remains unchanged.

Title film side slice (2026-10-14): branch `feature/title-film` adds the Landing Film section and its
Remotion source in `video/`. It is local only — not merged, pushed, or deployed. See ADR 0008 and
`video/README.md` for the render workflow.

## Completed

- Repository-backed `/closet` with category filtering and Circle/Grid views.
- Interactive front/back garment detail presentation.
- URL-backed selection through `/closet?item=<stable-garment-id>`.
- Direct-link and reload restoration.
- Browser Back closes a UI-opened modal; Forward reopens it.
- Explicit Close and Escape remove only `item` and preserve `category`.
- Invalid, duplicate, empty, unknown, or inaccessible `item` values are canonicalized without
  exposing whether the record is missing or unauthorized.
- Reusable `GarmentDetailContent` separated from native `GarmentDetailModal` behavior.
- Owner-scoped garment access service separated from presentation components.
- Native dialog focus containment, background inertness, scroll locking, focus restoration,
  safe-area spacing, and explicit keyboard focus styling.
- Server-first `/outfits` workspace with category filtering, add/remove, replacement conflicts,
  Clear, fixed-layer preview, and recorded-look starters.
- Two-column Quiet Canvas UI with neutral selection, compact selected-piece controls, and an
  on-demand native naming dialog.
- Validated create-only `Save look` flow backed by a versioned browser `OutfitRepository`; saved
  records survive same-browser reloads and can be loaded again without overwriting existing looks.
- Compose and Profile omit the shared footer; live computed-style checks confirmed it is not rendered
  on either route.
- Server-rendered `/profile` with repository-derived statistics, resolved outfit previews, and a
  typographic monogram fallback for the unavailable optional avatar.
- Desktop and narrow-screen navigation through Closet, Compose, and Profile.
- Quiet Canvas `/login` with one Google action and explicit unconfigured/error feedback.
- Firebase ID-token exchange through a same-origin Route Handler and five-day HttpOnly session cookie.
- Fast Profile cookie-presence redirect plus authoritative Firebase Admin session verification before repository reads.
- One-UID fail-closed bridge from Firebase identity to the existing `user_cielo` demo archive.
- Header account action that shows Log in or Profile while the central navigation stays limited to Closet and Compose.
- Real Profile logout that clears the server session instead of showing visual-only feedback.
- Dominant left-side fitting canvas with a compact right-side name/brand/color/material/category garment search.
- One-viewport desktop Compose with an independently keyboard-scrollable garment result region; mobile intentionally returns to natural document scrolling.
- Minimal visible Compose copy: semantic section headings remain screen-reader accessible, while the interface exposes only functional search/filter, selection, load, clear, remove, and save controls.
- Deterministic editorial flat-lay zones independent of click order: outerwear left of tops, bottoms and footwear continuing downward, and accessories at right.

## Product route map

```text
/                                           Landing
/closet                                     Closet archive
/closet?category=tops                       shareable category
/closet?item=garment_white_poplin_shirt     URL-backed detail modal
/outfits                                    Quiet Canvas with same-browser saved looks
/login                                      Google sign-in and configuration/error state
/profile                                    authenticated personal archive summary
```

## URL contract

```text
/closet
/closet?category=tops
/closet?item=garment_white_poplin_shirt
/closet?category=tops&item=garment_white_poplin_shirt
```

- `category` controls the archive filter. Missing or invalid values resolve to `all`.
- `item` controls the detail modal. It must appear exactly once and match a stable ID in the
  owner-scoped archive.
- Opening an item uses `pushState` and preserves all other query parameters.
- Close and Escape use `replaceState`, removing only `item`.
- Back/Forward are driven by URL changes; component-local state is not the detail identity.
- A valid item may open even when it is outside the active category. Closing returns to the same
  filtered archive.

## Architecture seams

- `src/app/closet/page.tsx` loads the accessible archive through `loadGarmentArchive`.
- `ClosetGrid` owns URL/history orchestration and resolves `item` against that archive.
- `GarmentDetailModal` owns dialog lifecycle only.
- `GarmentDetailContent` owns reusable front/back imagery and garment fields only.
- Neither detail component imports a repository or reads the URL.
- `src/app/outfits/page.tsx` composes the Server route; `loadOutfitWorkspace` hides the
  cross-repository join and owner scope behind one interface, then serializes only garment IDs
  resolved from that accessible archive.
- `OutfitBuilder` owns interaction state and depends on the repository contract plus `saveOutfit`;
  storage details remain inside `LocalStorageOutfitRepository`.
- `src/features/auth` owns Firebase configuration, token exchange support, session reads, the
  temporary identity-to-owner mapping, and the dormant personal-workspace session seam; feature UI
  receives only narrow auth state.
- `src/app/profile/page.tsx` verifies the owner session before its single-use Server summary
  composition, avoiding a shallow Profile service.
- Existing User, Garment, Outfit, and repository contracts remain unchanged.

The current owner bridge still authorizes exactly the UID in `FIREBASE_DEMO_OWNER_UID` to read
`user_cielo`. It remains demo-only. `getVerifiedFirebaseSession()` now separates Firebase proof from
that bridge, while `getPersonalWorkspaceSession()` can produce a durable app-user/personal-workspace
context without accepting a client owner ID. No current route calls the durable seam. Public
wardrobes and social sharing still require their own viewer/owner access policy.

## Deferred hybrid routing

The query-backed modal is accepted for `v0.1`, not a permanent restriction. ADR 0003 records the
future migration to `/closet/[id]` plus Next.js Intercepting and Parallel Routes. The hard-navigation
page and soft-navigation modal must reuse the current access service and detail content.

## Temporary decisions

- Server mock repositories are process-local in-memory singletons; restart restores seed records.
- User-created outfits are versioned same-browser records. They do not synchronize to Profile,
  other devices, or other origins; ADR 0004 records current behavior and ADR 0006 supersedes its
  future Firebase data-adapter assumption.
- There is no independent `/closet/[id]` page, route metadata, route loading state, or route 404 yet.
- Generated garment assets remain local demo media.
- Circle/Grid display mode and carousel position remain local state.
- Unsaved Outfit Builder selection resets on reload; explicitly saved looks remain available in the
  same browser and origin.
- Profile uses a `CY` monogram until a valid avatar asset is added.
- Closet and Compose remain public demo routes; Profile alone is protected until a server PostgreSQL
  adapter gives all personal surfaces one authenticated workspace boundary.
- Firebase Auth uses ignored local development configuration; no credentials or linked UID are
  checked into the repository. Missing values still keep Login disabled and owner data closed.
- The unused durable session auto-creates a personal workspace for any valid Firebase-project user;
  the active mock session still allowlists one UID. Decide open registration versus an explicit
  allowlist/invitation policy before wiring the durable session into a route.

## Browser acceptance matrix

### URL and history

- Directly open a valid `item` URL and confirm the correct garment modal appears.
- Reload that URL and confirm the same garment is restored.
- Open from Circle and Grid, then Back to close and Forward to reopen.
- Close and Escape must preserve the active `category` and remain in Closet.
- Verify empty, duplicate, unknown, and non-owned item IDs close safely and remove `item`.

### Keyboard and dialog

- Open from Circle and Grid using keyboard activation.
- Confirm initial focus lands on the visible Close control.
- Tab and Shift+Tab must remain within the native dialog.
- Escape, Close, and browser Back must restore focus to the triggering garment.
- A direct-link close with no trigger must focus the Closet collection region.
- Background header, filters, garments, wheel, and touch interaction must be unavailable while
  the modal is open.

### Responsive and motion

- Inspect at 1440×900, 1024×768, 768×1024, 390×844, 320×568, landscape mobile, and 200% zoom.
- Confirm the Close control remains visible and the mobile detail panel scrolls through Notes.
- Confirm front/back thumbnails expose pressed state and visible keyboard focus.
- Confirm reduced motion removes transition delay without changing behavior.

### Outfit Builder

- Load each recorded and browser-saved look and confirm the preview and selected list resolve the
  same garment IDs.
- Add and remove by pointer and keyboard; verify same-category replacement and dress/top/bottom
  conflicts.
- Filter every category, Clear, and confirm `Save look` stays disabled for an empty composition.
- Confirm naming appears only after `Save look`; empty names cannot submit, Escape returns focus,
  and a failed write keeps the dialog open without showing success.
- Save a new name, confirm it appears in the saved-look selector, reload, and load the same garment
  IDs again. Loading and modifying an existing look must create a new record rather than overwrite.
- Confirm live announcements are concise, focus remains visible, jump links work on narrow screens,
  transparent garments are not cropped, and the device-only persistence note remains visible.

### Profile and navigation

- Confirm Cielo Yu, `@cielo`, bio, 10 pieces, 6 categories, and 3 recorded looks are visible from
  repository data.
- Confirm the monogram replaces the absent avatar and outfit previews do not overlap their text.
- Confirm Closet, Compose, and Profile remain reachable at every width with no horizontal overflow.
- Confirm skip link, current-page indication, Open closet, and Compose a look are keyboard- and
  touch-operable.

### Authentication

- With no Firebase environment values, confirm Login is disabled with an explicit unconfigured
  status and direct Profile navigation returns to `/login?next=/profile&reason=session`.
- With development credentials, sign in through the one linked Google account and confirm Header
  changes from Log in to Profile without exposing email or display name.
- Confirm an unlinked Firebase UID receives `AUTH_ACCOUNT_NOT_LINKED` and no session cookie.
- Confirm Profile never renders `user_cielo` data for missing, forged, expired, revoked, or unlinked sessions.
- Confirm Log out clears `ew_session`, returns to Login, and a subsequent Profile request is denied.
- Repeat at desktop and 390 × 844 on localhost and one fixed Vercel Preview domain; confirm the
  domain is authorized in Firebase before testing.

### Build and smoke

- Run `npm run lint`, `npm run typecheck`, and `npm run build`.
- Confirm `/`, `/closet`, `/outfits`, `/profile`, a valid combined query, and an invalid item query
  return HTTP 200.
- Confirm front/back image requests return successfully.

## Known limitations

- Browser-created outfits are local to one browser/origin and are not included in the Server-rendered
  Profile; authenticated PostgreSQL persistence remains unimplemented.
- Live Google authentication is verified on localhost. Vercel environment variables, one fixed
  authorized Preview domain, and its authentication pass remain pending.
- The local rendered acceptance matrix passed; repeat it on a Preview domain only when deployment is approved.
- Transparent cutout/back PNG sources total approximately 35 MB; measure and convert only after
  confirming actual transfer cost in the implemented multi-item Builder.
- Development-only dependency audit findings remain; production dependencies are the release gate.
- Server-rendered float styles must be rounded. `Math.cos`/`Math.sin` results differ in the last bit
  between Node, V8 JIT tiers, and JavaScriptCore, so full-precision SSR style strings cause
  intermittent hydration mismatches. `GarmentCircleView` rounds its pre-hydration orbit styles
  (0.01 px, 1e-4); see `CURRENT_STATE.md` Known issues.

## Validation performed

- Server account boundary — seven database-configuration unit cases passed, including rejection of
  duplicate SSL modes and driver host/TLS overrides. Native local PostgreSQL
  integration passed first/repeat bootstrap, provider-profile preservation, ten-call concurrency,
  separate accounts, fail-closed incomplete ownership, and late-failure rollback.
- Current checkpoint — ESLint, clean TypeScript, unit tests, and production build passed. The route
  classification remained `/`, `/closet`, and `/outfits` static; auth, Login, and Profile dynamic.
- Database documentation checkpoint — `git diff --check` and changed-Markdown internal link/path review passed; no build, migration, cloud test, or runtime check was run for this docs-only change.
- PostgreSQL compatibility checkpoint — the complete migration applied in an isolated in-memory
  PGlite/PostgreSQL environment; all nine tables had RLS enabled, and 12 positive/negative checks
  passed for bootstrap, identity uniqueness, personal-workspace uniqueness, same-workspace asset and
  outfit links, canonical image roles, valid asset roles, duplicate outfit membership, last-owner
  rejection, and valid owner transfer.
- Supabase CLI `v2.120.0` generated the local configuration. A local Colima/Docker runtime then
  completed `db reset --local`, all 27 pgTAP checks, and `db lint --local --level warning`; lint
  returned no schema errors. No cloud login, project link, push, or deployment was attempted.
- `npm run check` — passed: ESLint, TypeScript, and the production build completed successfully.
- Quiet Canvas lint and no-cache TypeScript checks passed after both the data and UI phases.
- Production build passed after the persistence integration; `/outfits` remains statically generated.
- Chromium integration passed: create `Quiet Friday`, read back, reload, load the same two pieces,
  Escape focus restoration, dress replacement, and 390 × 844 no-overflow inspection.
- Production route output — `/`, `/_not-found`, `/closet`, and `/outfits` are statically generated;
  `/api/auth/session`, `/login`, and `/profile` run at request time.
- Production HTTP smoke — `/`, `/closet`, and `/outfits` returned HTTP 200; unauthenticated
  `/profile` returned HTTP 307 to Login before owner data rendered.
- Previous Garment Detail valid/invalid query and front/back image smoke checks remain passed on
  this working tree.
- Auth-specific lint, clean TypeScript, and production build passed without Firebase configuration.
- Production output keeps `/`, `/closet`, and `/outfits` static; `/api/auth/session`, `/login`, and
  `/profile` are request-time routes.
- HTTP checks returned an anonymous `{ viewer: null }` state for a missing session, `403` for a
  token POST without a valid same-origin header, and `503` for a same-origin exchange without server configuration.
- Chromium at 390 × 844 showed Closet, Compose, and Log in together with no horizontal overflow;
  direct Profile navigation resolved to Login and never rendered the owner archive.
- Live localhost Firebase auth created the linked Google user, exchanged a fresh ID token for the
  HttpOnly session, rendered the protected Profile, and preserved it across a full browser reload.
- Missing and forged cookies both redirected Profile to Login without owner data; the forged-cookie
  session read returned an anonymous viewer.
- Interactive logout returned to Login; a subsequent direct Profile request redirected to
  `/login?next=%2Fprofile&reason=session` without rendering owner data.
- Garment Detail passed direct-link, reload, invalid-query cleanup, Circle/Grid history, focus-cycle,
  focus-restoration, responsive, mobile-scroll, and reduced-motion checks. Profile and shared
  navigation passed the documented desktop, tablet, mobile, and landscape widths without overflow.
- `npm run check` passed after the return-path, modal focus-cycle, Compose focus-restoration, and
  Profile current-page fixes.
- Compose search and layout passed at 1440 × 900, 1024 × 768, 844 × 390, and 390 × 844. The
  desktop document remained fixed while the focused result region scrolled; multi-word/category
  intersection, no-results, saved-look loading, and Save dialog focus restoration also passed.
- The Slate Blazer + Acid Rib Knit + Wide Ink Denim + Technical Mesh Trainers reference combination
  passed desktop and mobile visual checks, including reverse click order and fixed category sorting.
- Circle hydration fix (2026-10-15): zero console errors in 32 headless Chromium loads of `/closet`
  and `/closet?item=garment_column_dress` at 1440 × 900 and 390 × 844 (5 of 12 failed before),
  including a simulated 1-ULP trig difference, and in the in-app Chromium pane. Node and macOS
  JavaScriptCore (`jsc`) differ in 6 of 55 raw orbit values for 1–10 garments but match in all 55
  after rounding; the nearest value sits 2.3e-6 from a rounding boundary. Safari itself was not opened.

## Single next step

Integration branch `feature/midterm-integration` combines the 3D views (ADR 0010) with the
PostgreSQL data platform, garment and outfit repositories, and media decisions (ADR 0006, 0007, 0009).
Next: route cutover to PostgreSQL, own-photo upload, and public deployment for the midterm.
PostgreSQL is final per ADR 0007; use `feature/firebase-private-data` only as a porting reference.
