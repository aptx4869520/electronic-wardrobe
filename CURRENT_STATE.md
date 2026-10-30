# Current State

Updated: 2026-10-24 · Branch: `feature/midterm-integration` (pushed; Vercel Preview builds from it)
Earlier checkpoints and validation evidence: [docs/archive/CURRENT_STATE-until-2026-10-15.md](docs/archive/CURRENT_STATE-until-2026-10-15.md).

## 目標
Public midterm release by 2026-10-26 ([PROJECT.md](PROJECT.md)): classmates browse a demo wardrobe without
signing in, sign in with Google to build their own wardrobe from photos, compose looks, and see them
in 3D and on a model. Teacher's feedback: a real try-on result (3D, or at least 2D) and clear friend rules.
Decisions: `docs/adr/` 0007, 0009–0052. Principle (owner, 2026-10-16): generate per garment, assemble per look.

## 目前狀態
- Preview works end to end (owner-verified 2026-10-15): branch domain
  `electronic-wardrobe-git-featu-faf08d-aptx4869520-8417s-projects.vercel.app` (Vercel protection on).
- Cloud: Supabase `ieadpsrroowrjdlgnszz` (migrations applied incl. friendships); Vercel `bom1`; Firebase `ew-01-8fa9a`.
- `/model` (ADR 0027): saved looks worn by the barefoot mannequin, shoes included; demo looks use
  pre-made pictures, members' looks are dressed on request (counts toward 3 a day).
- Compose `/outfits` 2D / 360° (try-on moved to Model, ADR 0038): in 360° every clothing piece is a photo relief built in the
  browser from cutouts + depth maps (demo pieces at real lengths, ADR 0028; members' via upload, ADR 0025);
  demo shoes and bag keep generated models. Paired top/outer are spaced by width; dragging to the limit flips.
- Member try-on on Model ("Try it on" on a saved look, ADR 0026, 0038): step-by-step on the server, kept per look, 3 new a
  day; picked shoes go on the bare feet. Verified locally (fake models; real runs ≈60 s). Cloud migration `20261017090000` applied 2026-10-16 (RLS on, no API grants).
- Home: hero, full-screen film (a Kyoto-style shop drawn into a monitor, ADR 0034, 0035), then a scroll-driven wardrobe (doors open, rail of 3D reliefs on hangers, ADR 0029).
- Friends (ADR 0023, 0030): invite link (+ new link), accept/decline, per-friend sharing, header inbox,
  friend's Closet / Looks / Suggest a look, per-piece "hide from friends", blocks. Cloud migration
  `20261017120000` applied 2026-10-18 (RLS on, no API grants); verified locally (DB tests), not with two real accounts.
- Sign-in (ADR 0032): Google, GitHub and email link on /login. GitHub configured by the owner
  2026-10-18; email link must be switched on in the Firebase console before it works.
- Profile `/profile?section=` (ADR 0031): side menu with Overview, Profile (name/@username/bio), Friends,
  Suggestions, Privacy, Account. Layout checked with fake data; not yet signed in on the Preview.
- Outfit calendar `/calendar` (ADR 0043): one saved look a day, worn or planned; Model's "Wear today".
  Migration `20261022090000_outfit_days` applied to the cloud 2026-10-22 (RLS on, 0 API grants). Cloud
  history repaired the same day: 20261017090000 and 20261017120000 had been run in the SQL editor and
  are now recorded as applied, so `supabase db push --linked` works again.
- Sample pieces (ADR 0044): a new account gets 4 neutral pieces + "Sample look" at first sign-in
  (`welcomeNewAccount` in `POST /api/auth/session`), labelled "Sample", hidden from friends. Migration
  `20261022120000_garment_samples` applied to the cloud 2026-10-22. Profile → Account "Add all demo
  pieces" copies the 10 demo pieces + 3 looks (skips samples already there); shown only where
  `DEMO_IMPORT_ENABLED=1` (to be set on Vercel Preview by the owner). Verified locally (DB + Storage tests).
- Wishlist (ADR 0045): Save on a friend's piece; Closet → Mine | Wishlist. Migration
  `20261022150000_saved_pieces` applied to the cloud 2026-10-22 (RLS on, 0 API grants).
- `/friends` page and Profile = Overview / Settings / Guide (ADR 0046); old `section=` links redirect.
  /friends is a hub with capped sections and whole lists at `?list=friends|inbox` (ADR 0046 addenda); friend
  codes are 8 characters (ADR 0023 addendum), migration `20261024150000_short_friend_codes`. Scanning a QR
  code (10-minute pass) makes friends at once; a typed code does only when its owner turns on Settings →
  Privacy → "Add by code without asking" (migration `20261024170000_friend_code_auto_accept_and_qr_pass`).
- Bags category and kinds of bags/accessories, worn by kind in try-on (ADR 0047). Migration
  `20261023090000_bags_and_subcategories` applied to the cloud 2026-10-23 (1 bag-named accessory moved).
- Profile → Overview is a wardrobe dashboard (wears from the calendar, prices, styles; ADR 0048). Migration
  `20261023120000_garment_price_and_styles` applied to the cloud 2026-10-23.
- Loading outlines (`loading.tsx` on each signed-in route) and a top bar from the first press of any
  link (`NavigationProgress`); functions already run in bom1 beside the database (`vercel.json`).
- Email and password sign-in and an always-shown Turnstile box (ADR 0051 addendum); needs the
  Email/Password provider on in Firebase. One style per piece, own words allowed (ADR 0048 addendum):
  migration `20261024120000_garment_custom_style` applied to the cloud 2026-10-24.
- Members can replace their profile picture (ADR 0049; no migration, served by `/api/avatar/[userId]`).
- Selects are `MorphSelect` (no native `<select>` left); Guide focuses one answer at a time (ADR 0050).
- Sign-up limit per address and Cloudflare Turnstile at sign-in (ADR 0051 + addendum). Migration `20261024090000_sign_up_events`
  applied to the cloud 2026-10-24 (RLS on, 0 API grants). Turnstile is off until its keys and `TURNSTILE_MODE` are set.
- Production (`electronic-wardrobe-01.vercel.app`) serves `feature/midterm-integration` since 2026-10-24
  (deployed by API from `095b568`); Vercel's Production Branch setting still names `feature/closet-grid`.

## 已知問題
- Not yet confirmed on the Preview: background removal after the token rotation, depth maps on a new
  upload, and the relief loading signed Storage images (CORS `*` seen locally).
- Member try-on: one trouser mask width for all (very wide trousers come out straight/flared).
  Experiment toward a replacement (2026-10-28, not in the site yet): layers placed by code from one
  measurement + photo proportions, flux-canny only for shading — `~/Git/electronic-wardrobe-assets/scripts/real_experiment.py`
  (hung tops and trousers both one mesh; results in `out/experiments/real/sizes-sheet.jpg`; with the owner's real sizes, lengths from one measurement
  came within ~1–4%, while rise, hem width and a drop shoulder's sleeve were off 13–27%). 2026-10-29: the
  optional rise/inseam, hem width and sleeve length now correct those (sleeve finds the shoulder seam:
  frog shirt 67.5 → 60 cm); rise shows 85% from the front + 3 cm crotch drop (the waist sat at the elbows);
  arm mask no longer slits the hips. Canny alignment 93–96%. `out/experiments/real/hem-sleeve-sheet.jpg`.
  Tops: the neck goes over them and nothing rises above the shoulders' slope (a hung photo's inner
  back collar + hanger hid the neck): `neck-sheet.jpg`. `real_experiment.py check` prints each photo's
  readings (cm) against known sizes. Owner chose (2026-10-29, ADR to write in phase 1): port the warp to
  TypeScript on the server, sizes in one `garments.measurements` jsonb; first phase 0 = 5–10 more of the
  owner's hung pieces with shop sizes through `check`/`build`, before any site change.
  Phase 0 run 2026-10-30 (10 pieces, 7 looks, `phase0-sheet.jpg`): one size alone does NOT hold —
  tops' length from the shoulder alone was −8…+18%, trousers' from the waist −14% (elastic band
  stretched by the hanger). With shoulder + sleeve most tops were within ±6%; misses come from measuring
  from the piece's top (hook, hanger, stand collar). Fixed: the fly/crotch search on tilted pairs (one
  leg was flung aside). Owner chose (2026-10-30) two required sizes, width for across + length for
  down: tops 肩幅 + 着丈 (from the back neck = first row ≥30% of shoulder width, skipping hook/hanger),
  trousers ウエスト + 総丈 (or 股上 + 股下); 袖丈, 股上, 裾幅 optional. Done in the experiment: photos'
  height:width ran 0.87–1.16 of the real piece; sleeve read from the photo alone improved from
  −9…+17% to −6…+7%; long coat no longer reaches the ankles. `two-sizes-sheet.jpg` (before above,
  after below; composites only, not shaded). ADR 0052 records it with 6 phases. Phase 1 (ADR) and
  phase 2 done: `src/features/try-on/layering/` (placeTop, placeTrousers, warpMesh; not wired in yet)
  matches Python on all 13 pieces (12 IoU 1.0000, vest 0.9956; `layering.test.ts`, fixtures from
  assets `scripts/export_layering_fixtures.py`). Phase 3 code done (ADR 0052 addendum): migration
  `20261030090000_garment_measurements` (applied LOCALLY only; cloud needs the owner's approval and must
  run before any deploy of this code, which selects `g.measurements`), kinds trousers/skirt/shorts and
  sleeveless, `garments/measurements.ts` (parse/required), `setGarmentMeasurements`, record row "Sizes"
  (`garment-sizes-control.tsx`). Read-only row checked in the browser; the editing form is unverified
  (needs a signed-in member). Next: phase 4, the layered plan kind in try-on-plan/try-on-service.
- Try-on shoe step shortens floor-length trousers to show the boots (ADR 0026 addendum); "Try on again" redoes a picture.
- Looks with a dress use nano-banana-pro for every step (costlier, ADR 0026 addendum). Next.js 16.4.2 (16.4.0 had a critical advisory).
- Relief sizes are per category (a long coat shows as long as a blazer); no back photo → mirrored front.
- Garments uploaded before 2026-10-16 have no depth map (rounded relief only) until the photo is replaced.
- Hanger mask model cold-starts (30–83 s); hooks are now also trimmed without it (ADR 0036). Pieces added before 2026-10-19 keep the hook until re-photographed.
- Not yet tested on a physical phone or Safari; HEIC uploads untested on iPhone.
- Opening film (ADR 0035): owner finds the generated result not good enough; deferred until after the
  midterm. Phones show it whole (16:9 with bands).
- Friend rules are explained in Profile → Guide (first version, ADR 0030 addendum); finish it with the friend features.
- Not yet checked: link preview (OG image), Replicate balance for demo day (throttles under US$5).

## 試過但放棄的做法與原因
- Reshaping 3D garments onto a mannequin (tore meshes, ADR 0015); 360° orbit of worn outfits (ADR 0018).
- TRELLIS models for members: shards and blotches; Hunyuan 3D 3.1 failed on the provider.
- Rodin whole-outfit 3D: cost grows with every combination; replaced by per-garment reliefs (ADR 0025).
- Browser background removal (AGPL / 115 MB, ADR 0011); Firestore trial (superseded by ADR 0007/0009).

## 關鍵檔案
- `src/features/presentation-3d/relief/` — relief algorithm (port of `build_relief.py`), loader, category sizes.
- `src/features/model-studio/components/model-stage.tsx` — 3D stage (pieces: GLB or relief); `model-garments.ts`.
- `src/features/media/services/garment-image-upload.ts` — upload, removal, hanger mask, depth map.
- `src/features/try-on/` — plan, repository, step-by-step service, actions, Compose view; embedded mannequin.
- `src/features/friends/` — friendships repository, actions, panel, friend closet.
- Assets pipeline: `~/Git/electronic-wardrobe-assets/scripts` (`tryon.py`, `publish_tryon.py`, `build_relief.py`).

## 注意事項
- CI (`.github/workflows/ci.yml`, 2026-10-27) runs four jobs on every push and pull request: lint + types +
  unit tests + build; database tests on a local Supabase (CLI 2.122.0); `npm audit --omit=dev --audit-level=high`;
  gitleaks over the pushed commits (false positives in `.gitleaksignore`). `npm run typecheck` runs
  `next typegen` first: a fresh checkout has no `.next`, so `LayoutProps` was missing and CI's typecheck failed.
  To block merging on it, the owner sets branch protection on GitHub (required status checks).
- Signing in leads to `/closet` unless `next` names a page (`AFTER_SIGN_IN`, 2026-10-27); the header's
  Log in from `/` also goes there. A piece's record edits each written field in place (`setGarmentDetail`).
- MorphSelect panels open inside the `<dialog>` they sit in: a modal dialog is drawn above `<body>`, so a
  panel portalled there opened unseen (the record's Style and Kind lists before 2026-10-27).
- `app_users_invite_code_format` still allows the old long codes. Production now runs 3672b4a (deployed
  2026-10-25, Vercel `dpl_Cm1JVu9F8UERnifqEyBTm8oNFys5`), so a migration allowing only
  `^[2-9A-HJ-NP-Z]{8}$` can follow (cloud migrations need the owner's approval).
- Try-on daily limit is 3 per member by default (2026-10-25); `TRY_ON_DAILY_LIMIT` overrides it (anything
  unreadable keeps 3). Accounts in `TRY_ON_UNLIMITED_EMAILS` (comma-separated, set on Vercel, never in the
  repo) have no limit, and only with an address Firebase has verified. Never set the limit off on Production.
  The whole site makes at most 40 new pictures per rolling day (`TRY_ON_SITE_DAILY_LIMIT`), checked under one
  site-wide advisory lock; listed accounts pass it but still count toward it.
- Values exported from a "use client" file are client references on the server; shared constants
  live in plain modules (the /profile crash of 2026-10-20 came from this).
- Depth maps have no DB row: `depth.png` lives beside `display.webp` and is signed/removed with it (`depthKeyOf`).
- Only Depth Anything V2 **Small** may be used (Base/Large are non-commercial licences).
- Never paste multi-line or secret values into `NEXT_PUBLIC_*`; env changes on Vercel need a redeploy.
- Do not run `next build` while `next dev` runs (stale header until restart).
- The in-app browser throttles WebGL while hidden; a blank 3D screenshot is not proof of a bug.
- Replicate throttles hard (429) while the balance is under US$5; send predictions one at a time.

## 下一步
Cloud test on the Preview first (started 2026-10-18), fix what it finds, then release. Each step:
0. Sample pieces: sign in with a NEW account on the Preview → closet shows 4 "Sample" pieces and
   Model a "Sample look". Empty → Vercel logs "Sample pieces skipped". Demo import: set
   `DEMO_IMPORT_ENABLED=1` (Preview) → redeploy → Profile → Account → "Add all demo pieces" → 10 pieces,
   3 looks; pressing again says nothing to add. Fails → logs "Demo import failed".
1. Try-on: sign in → Compose → top + bottoms (+ shoes) → Save look → "See it on the model" →
   "Try it on" → picture in about a minute; reopening the look shows the kept picture. Fails → Vercel logs "Try-on failed" / "request failed".
2. Upload one garment (owner did 2026-10-19: hook, offset, form fixed in ADR 0036; re-test) → cutout, then Compose 360° relief with folds. Flat → logs "Depth map skipped";
   missing → browser console CORS errors on Storage URLs.
3. Friends with two accounts: invite → accept → view closet/looks → suggest a look → unshare → block.
4. Sign-in: finish linking GitHub (Google sign-in on the same page); switch on Email link in Firebase.
5. AI touch-up (ADR 0040): open a hung piece → "AI touch-up" → about 30 s → compare → Keep → the
   photo and its 360° update. Fails → logs "Touch-up could not start" / "Touch-up step failed".
   Add friend-rule copy if missing.
6. Phone/Safari check on production (limit 3 is set; the owner's address is unlimited).
7. After the midterm: redo the opening film and its 9:16 cut (ADR 0035).

## 驗證方式
- `npm run check` — passed 2026-10-18 (73 unit tests, build OK).
- `npm run test:db` with `TEST_DATABASE_URL`/`TEST_SUPABASE_URL`/`TEST_SUPABASE_SERVICE_ROLE_KEY` on local Supabase — 50/50.
- Browser (local): Compose 360° with demo garments forced through reliefs + depth maps rendered correctly.
