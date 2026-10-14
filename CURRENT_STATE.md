# Current State

Updated: 2026-10-14

Branch: `feature/3d-presentation` (from `feature/title-film`; local only, not pushed or deployed)

Version: `0.1.0` (pre-demo)

## 3D presentation checkpoint (2026-10-15)

Product direction, audience, deadlines (midterm 2026-10-26, final 2026-11-16), and the teacher's 3D-first
feedback are in [PROJECT.md](PROJECT.md); the approach is [ADR 0010](docs/adr/0010-present-garments-as-double-sided-3d-cards.md).

- Garment detail has a **3D** option next to Front and Back: a double-sided card (front cutout and back
  cutout, slight curve, soft floor shadow) rendered with `three` 0.186.1 and `@react-three/fiber` 9.8.1;
  drag to rotate 360°, zoom, auto-rotation that pauses while dragging and is off under reduced motion.
- The viewer loads only when 3D is opened (`next/dynamic`, client only): Three.js is absent from the
  initial page scripts; the production 3D chunk is 915 KB raw / 240 KB gzip. Loading, texture failure,
  and missing WebGL show the 2D front image.
- Evidence: Playwright Chromium (SwiftShader WebGL) at 1440×900 and 390×844 rendered the canvas,
  rotated 180° to the shirt's real back (yoke, no buttons), and kept the page free of horizontal
  overflow. `npm run check` passed. Not yet checked on a physical phone or in Safari.
- Compose has a 2D/3D switch on the look stage. 3D shows the look as **layered floating tiers** in body
  order (outerwear, top or dress, bottoms, footwear; accessories beside the upper body), each a
  double-sided card with a slight depth offset and a gentle bob, rotated together. The camera frames
  the stack for any number of pieces and any aspect ratio; the 2D flat-lay is the fallback.
- Shared viewer parts live in `src/features/presentation-3d/components/turntable-parts.tsx`; the tier
  layout is the pure function `layoutLook` in `src/features/presentation-3d/look-layout.ts`. Both
  viewers share one production chunk (240 KB gzip). Horizontal drags rotate; vertical swipes scroll.
- Evidence: Playwright Chromium at 1440×900 and 390×844 rendered a five-piece look and a dress look,
  rotated to the side and back, switched back to 2D (canvas removed), with no page errors and no
  horizontal overflow. `npm run check` passed. Touch rotation not yet tried on a physical phone.

## Current milestone

Phase 2A — Firebase Google authentication live-verified on localhost; Vercel verification pending

Approved side slice (2026-10-14): Landing title film on `feature/title-film`, outside the Phase 2A scope by explicit user request.

## Completed

- Created the local Next.js, React, TypeScript, Tailwind, and ESLint repository.
- Established project, Git, architecture, UI tuning, and handoff rules.
- Added centralized visual tokens, motion configuration, and feature flags.
- Added local validation commands and basic CI configuration.
- Documented the future Excel and Notion import boundary.
- Defined `User`, `Garment`, and `Outfit` domain contracts with stable IDs.
- Added deterministic mock data: 1 user, 10 garments, and 3 outfits.
- Implemented mock user, garment, and outfit repositories behind interfaces.
- Added a single repository composition root and runtime mock-data integrity checks.
- Recorded Awwwards craft standards and CSS / Motion / GSAP / Three.js ownership boundaries.
- Replaced the internal foundation page with a complete product-facing Landing route.
- Added a Server-first App Shell with skip link, semantic header, navigation, main landmark, and footer.
- Added one isolated GSAP Hero client island with cleanup and reduced-motion final-state behavior.
- Generated and documented an original monochrome wardrobe editorial asset.
- Connected Landing statistics and featured outfit content to repository data.
- Generated ten original garment photographs and converted them to local 1122 × 1402 WebP assets.
- Built `/closet` as a Server-first route backed by `GarmentRepository`.
- Added six category filters with shareable `?category=` URL state and invalid-value fallback.
- Added a responsive 12/6/2/1-column editorial grid without fake detail links.
- Added Motion layout continuity, reduced-motion handling, category counts, and keyboard-native buttons.
- Documented the Closet color, spacing, crop, hover, timing, and spring controls.
- Re-art-directed the Landing Hero as a full-viewport fictional boutique interior using original wood, stone, concrete, steel, and greenery imagery.
- Added a home-only transparent navigation treatment, restrained spatial Hero copy, bottom index rail, and documented crop/overlay controls.
- Removed the homepage header rule and changed the Hero index rail from a solid canvas strip to an image-overlay gradient so the first image covers the complete viewport.
- Reduced the homepage bottom overlay to one right-aligned, elongated, semi-transparent scroll arrow with an accessible link label.
- Preserved the first Closet iteration at local Git branch `archive/closet-v1` (commit `7d05063`).
- Reframed `/closet` as a persistent left category index with the existing labels, counts, URL filters, and typography.
- Added Circle and Grid display modes with a glass-material toggle, while keeping view state separate from repository and URL filter state.
- Added a 2D elliptical garment orbit with wheel, drag, arrow-key, Home/End, and button controls.
- Added a regular responsive 4/3/2-column Grid view and documented the rail, orbit, grid, glass, and motion tuning points.
- Refined Closet into a borderless single-canvas presentation: narrower category rail, no panel dividers, no Closet footer, and no lower rail metadata.
- Replaced rectangular focus frames on links and buttons with underline, opacity, or state-dot feedback while preserving keyboard-visible states.
- Reduced the Circle orbit and garment scale, compacted the view control into a shared glass bubble, and changed Grid density to 4/3/2 columns.
- Added an interactive garment detail presentation with front/back imagery and repository-backed fields.
- Made `/closet?item=<garment-id>` the source of truth for garment detail, preserving `category` when both are present.
- Added direct-link and reload restoration plus browser Back-to-close and Forward-to-reopen behavior.
- Canonicalized invalid, empty, duplicate, unknown, or inaccessible `item` queries by removing only the invalid selection.
- Split reusable `GarmentDetailContent` from the native `GarmentDetailModal` container so a future standalone page can reuse the same presentation.
- Added an owner-scoped garment access service; URL selection resolves only against the archive loaded by the Server route.
- Moved modal semantics to a native dialog with focus containment, background inertness, explicit scroll locking, focus restoration, safe-area spacing, and visible thumbnail/close focus states.
- Recorded the future `/closet/[id]` plus Intercepting/Parallel Routes migration in ADR 0003 without implementing it early.
- Added `/outfits` as a Server-first owner-scoped workspace with a focused Client Component for composition state.
- Refined Compose into the two-column Quiet Canvas with a dominant fixed-layer preview, image-first picker, compact selected-piece controls, and neutral interaction states.
- Preserved category replacement rules, dress/top/bottom conflict handling, garment filtering, remove/clear controls, and recorded-look starters.
- Replaced the fake Review state with an on-demand native naming dialog and a validated `saveOutfit` create path.
- Added a versioned browser `OutfitRepository` adapter; new looks persist across reloads on the same browser/origin and can be loaded again from Compose.
- Confirmed saved records by repository read-back before success feedback; the flow never overwrites an existing look.
- Recorded the same-device persistence and future authenticated Firebase adapter boundary in ADR 0004.
- Removed the shared footer from Compose and Profile while retaining it on routes where it supports navigation.
- Added `/profile` as a repository-backed collection colophon with a typographic avatar fallback, derived archive statistics, and three resolved outfit previews.
- Added `/login` as a Quiet Canvas Google sign-in surface with honest disabled, cancellation, domain, network, and account-link states.
- Added Firebase Web/Auth and Admin SDK boundaries without importing Firebase from garment, outfit, or profile UI.
- Added a same-origin ID-token exchange that verifies recent Google sign-in and issues a five-day HttpOnly Firebase session cookie.
- Protected `/profile` with a cookie-presence proxy redirect plus server-side session verification before repository access.
- Added a fail-closed `FIREBASE_DEMO_OWNER_UID` to `user_cielo` bridge; unlinked Google accounts cannot read the demo owner archive.
- Reduced the central Header navigation to Closet and Compose; the right account action now resolves to Log in or Profile on desktop and mobile.
- Added a real Profile logout action that clears the server cookie and returns to Login.
- Recorded the identity, session, owner mapping, and deferred Firestore boundary in ADR 0005.
- Connected a dedicated development Firebase project, enabled Google authentication, and linked one demo-owner UID through ignored local environment configuration.
- Live-verified Google sign-in, the server ID-token exchange, protected Profile rendering, and session survival after a browser reload on localhost.
- Connected the App Shell and Landing page into a complete Landing → Closet → Garment detail → Compose → Profile journey, including narrow-screen navigation.
- Preserved the mobile Circle/Grid switch through an in-stage responsive fallback, sanitized saved-look IDs before the client boundary, and announced automatic garment replacements to assistive technology.
- Corrected Closet tuning documentation that had drifted from the current reveal rail, circular orbit, snap delay, and square transparent-asset grid.
- Refined Compose into a dominant left-side fitting canvas and compact searchable garment archive at right; desktop stays within one viewport while garment results scroll independently.
- Added client-side garment search across name, brand, color, material, and category, intersecting with the existing category filters without changing selection or save data.
- Removed decorative Compose headings and guidance from sight while retaining semantic headings and accessible names; only functional controls, states, and errors remain visible.
- Made outfit rendering deterministic as an editorial flat lay: outerwear occupies the upper-left zone beside tops, bottoms and footwear continue downward, and accessories sit at right without obscuring the primary garments. Garment picker focus uses a neutral ink inset instead of a blue outline.
- Moved Clear out of the canvas corner and into the bottom action group as a neutral outlined control; Save look now uses restrained rounding, inset highlight, and elevation, and the removed top control row gives the preview additional height.
- Continued the fitting-stage surface behind Save look, Clear, and selected pieces so the left Compose workspace reads as one uninterrupted canvas instead of two stacked background blocks.
- Kept filtered garment cards at content height so Add/Selected stays beneath each name; selected pieces use a small ink dot and subtle surface instead of a full black frame. Compose and its save dialog now use only neutral ink, 1px underline, surface, and shadow focus feedback without thickening existing rules, while the global focus token is ink rather than blue for future controls.
- Removed the homepage Hero, Compose-section, and final-section text links; the landing page now ends directly on its black final field without the shared footer. The former Hero support line closes that final field, while the arrow-free Log in action mirrors the EW—01 page gutter.
- Added a 10-second Landing title film between the Hero and Archive: authored in a separate Remotion project under `video/`, pre-rendered to WebM, MP4, and a final-frame poster in `public/video/`, and played by a native `<video>` in `LandingFilm` with no new site dependency (ADR 0008).
- The film autoplays once, muted, at half visibility; pauses off-screen and resumes on return; holds the final frame with Replay; and never autoplays under reduced motion. The Hero scroll arrow now targets `#film`.
- Removed the left section-label column (`Film`, `Archive 01`, `Compose 02`) from the Landing Film, Archive, and Compose sections; each section now spans the full page width, and Archive/Compose keep their two content columns (stacking to one column at ≤820px).

## Remaining before the assignment-demo tag

- Obtain explicit release approval before creating the assignment-demo commit or tag.
- Repeat authentication on one fixed authorized Vercel Preview domain only when deployment is approved.

CSV, Excel, and Notion-export import remain intentionally deferred to the next milestone.

## Temporary implementation

- Server repository instances remain in-memory singletons for deterministic seed data. User-created Compose looks use the versioned browser adapter until authenticated cloud persistence replaces it.
- The asset set is original generated demo photography, not user-uploaded content.
- Garment detail is a query-backed Closet modal for `v0.1`; there is no independent `/closet/[id]` page yet.
- Circle/Grid mode and carousel position remain local state; garment detail identity is URL state.
- A single verified Firebase UID may map to the fixed `user_cielo` demo owner. This temporary bridge is authentication and authorization for the mock archive, but not the production ownership model.
- Closet and Compose remain public demo routes; Profile is private. This preserves the assignment journey until all three surfaces share authenticated Firebase repositories.
- Unsaved Compose selection resets on reload by design. Explicitly saved looks persist only in the same browser/origin and are not yet reflected in the Server-rendered Profile.
- Profile uses a `CY` monogram because the optional mock avatar path has no local asset yet.

## Architecture debt

- P2: Import adapters are documented but not implemented.
- P1: Replace browser-only Outfit persistence with an authenticated Firebase adapter so Compose and Profile share cross-device data.
- P1: Replace the one-UID demo owner bridge with Firebase UID document ownership when Firestore repositories are implemented.
- P1: Public wardrobe and social navigation will require the ADR 0003 hybrid-routing migration and a real access policy.

## Known issues
- Fixed 2026-10-15: the Closet circle view's intermittent hydration mismatch. Cause: pre-hydration orbit styles (`x`, `y`, `scale`, `opacity` from `Math.cos`/`Math.sin`) were serialized at full float precision, and server/client results can differ in the last bit (`0.43920473174376634` vs `0.4392047317437663`). `garment-circle-view.tsx` now rounds those static values (0.01 px, 1e-4); post-hydration Motion values are unchanged. Verified: headless Chromium, `/closet` and `/closet?item=garment_column_dress` at 1440×900 and 390×844, zero errors in 32 runs (5 of 12 failed before), including a simulated 1-ULP trig difference; rest and post-rotation screenshots pixel-identical to pre-fix; `npm run check` passed. Keep any new SSR-rendered float styles rounded.

- The full dependency audit reports development-only high severity findings from tooling transitive dependencies. `npm audit --omit=dev` reports zero production vulnerabilities. Do not run `npm audit fix --force` without reviewing breaking changes.
- The local Chromium matrix passed for Compose, Garment Detail, Profile, shared navigation, reduced motion, the documented viewports, landscape mobile, and a 720 × 450 viewport equivalent to 200% of 1440 × 900.
- Browser-created outfits are same-device data. They do not appear in Profile, live-sync across open tabs, synchronize across devices, or survive clearing site data; ADR 0004 records the Firebase migration seam.
- Firebase credentials remain intentionally absent from the repository and exist only in the ignored local environment. Localhost sign-in is verified; Vercel environment configuration and Preview-domain authorization remain pending.
- Browser extension attributes observed in the shared preview caused a hydration warning; the diff identifies injected `wotdisconnected` / `data-demoway-document-id` attributes rather than application markup.
- Avatar imagery remains optional and unavailable; Profile intentionally renders a typographic monogram fallback.
- The title film is 16:9; at phone width its small grid labels become decorative while the final title stays readable. A 4:5 mobile render is a possible follow-up.
- Remotion is free for individuals and teams of up to three; a larger company adopting the project would need a Remotion company license.
- Transparent Closet cutout and back PNG sources total approximately 35 MB; Next Image optimizes delivery, but actual Builder transfer cost should be measured during browser stabilization before production use.

## Do not touch

- Do not import Firebase into garment, outfit, or profile UI; keep it inside the authentication or future data adapter boundary.
- Do not bypass the `saveOutfit` validation service or repository adapter when extending persistence.
- Do not bypass `getOwnerSession()` or accept owner identity from client input for protected data.
- Do not add social, AI, 3D, analytics, upload, or deployment work without a separately approved functional slice.

## Validation

- Title film — `npm run check` passed (lint, TypeScript, production build; `/` stays static). Remotion `tsc` and ESLint passed in `video/`. Rendered files verified with ffprobe: 1920 × 1080, 30 fps, 10.0 s, H.264 1.28 MB and VP9 1.05 MB, no audio track. Headless Chromium confirmed autoplay at half visibility, off-screen pause and resume, Replay after the final frame, no autoplay under reduced motion, playback at 390 × 844 without horizontal overflow, and the Hero arrow target `#film`.

- `npm run check` — passed after the Outfit Builder and Profile implementation: ESLint, TypeScript, and the production build all completed successfully.
- Quiet Canvas data phase — ESLint and TypeScript passed after adding the versioned repository adapter and validated save service.
- Quiet Canvas UI phase — ESLint and TypeScript passed after the two-column refactor and native naming dialog.
- Quiet Canvas integration — created `Quiet Friday`, read it back, reloaded the browser, loaded the same two garment IDs, verified Escape focus restoration, category replacement, and no horizontal overflow at 390 × 844.
- Quiet Canvas production build — passed with `/outfits` remaining statically prerendered; browser persistence is hydrated by the focused Client Component.
- Production route output — `/`, `/_not-found`, `/closet`, and `/outfits` are prerendered; `/api/auth/session`, `/login`, and `/profile` run at request time.
- Production HTTP smoke checks — `/`, `/closet`, and `/outfits` returned HTTP 200; an unauthenticated `/profile` request returned HTTP 307 to Login.
- Garment detail asset smoke checks — the mapped front and back image URLs both returned HTTP 200.
- Ten garment WebP URLs — HTTP 200; 59–180 KB each.
- `npm audit --omit=dev` — zero production vulnerabilities.
- `git diff --check` — passed.
- Mock-data validation — runs whenever the mock repository composition root is created; rejects duplicate IDs, unknown owners, missing garments, and duplicate outfit references.
- Asset delivery — 1122 × 1402 WebP at quality 82, total approximately 1.25 MB.
- Preview resilience — production build output uses `.next-build`, leaving live development CSS chunks unchanged.
- CSS Modules — rendered HTML contains scoped App Shell, Landing, and Closet class names through Next.js native processing.
- Browser acceptance — Compose create/reload/load and category replacement passed; the hidden-picker removal case now restores focus to the active filter.
- Compose workspace acceptance — 1440 × 900, 1024 × 768, 844 × 390, and 390 × 844 passed with no horizontal overflow; desktop document scroll remains fixed, the result region scrolls independently, and mobile restores natural page scrolling.
- Compose search acceptance — multi-word search, category intersection, empty results, hidden-selection removal focus, saved-look loading, and Save dialog focus restoration passed.
- Compose flat-lay acceptance — Slate Blazer remained left of Acid Rib Knit, Wide Ink Denim and Technical Mesh Trainers continued downward, and Structural Tote stayed at right; desktop and 390 × 844 rendering passed without a blue garment focus outline.
- Garment Detail acceptance — direct link, reload, invalid-query cleanup, Circle/Grid open, Back/Forward, Escape/Close focus restoration, focus trapping, mobile scroll, reduced motion, and the documented responsive matrix passed.
- Profile/navigation acceptance — repository content, current-page indication, footer removal, mobile/desktop header reachability, and no horizontal overflow passed.
- Auth denial checks — missing and forged cookies redirected Profile to Login without rendering owner data; the session endpoint returned an anonymous viewer for a forged cookie.
- Auth logout check — the authenticated Profile cleared its session, returned to Login, and a new direct Profile request was denied without rendering owner data.
- Footer visibility — live browser checks confirmed `display: none` and no rendered footer box on both `/outfits` and `/profile`.
- Auth lint and clean TypeScript — passed after adding the session boundary and responsive account navigation.
- Auth production build — passed without Firebase environment values and preserved the intended static/request-time route split above.
- Auth fail-closed HTTP checks — missing session resolved to an anonymous `{ viewer: null }` state, cross-origin token POST returned `403`, same-origin token exchange without server configuration returned `503`, and Profile content did not render without authentication.
- Auth rendered check — Chromium confirmed direct `/profile` navigation resolves to `/login?next=/profile&reason=session`, the unconfigured message and disabled Google action are visible, and the 390 × 844 header retains Closet, Compose, and Log in without horizontal overflow.
- Live Firebase auth — the development Google provider created the linked user, the server exchanged its ID token for the HttpOnly session cookie, `/profile` rendered the owner archive, and a full browser reload preserved the authenticated Profile state.

## Next recommended task

Try both 3D views on a physical phone and in Safari, tune `MOTION.turntable` with the owner, then decide
whether a dedicated model page is worth building before the 2026-10-26 midterm.
