# Current State

Updated: 2026-10-15 · Branch: `feature/midterm-integration` (local, not pushed or deployed)
Earlier checkpoints and validation evidence: [docs/archive/CURRENT_STATE-until-2026-10-15.md](docs/archive/CURRENT_STATE-until-2026-10-15.md).

## 目標
Public midterm release by 2026-10-26 ([PROJECT.md](PROJECT.md)): classmates open the site on their phones,
browse a demo wardrobe without signing in, sign in with Google to build their own wardrobe from their
own photos (background removed), compose looks, and view garments and looks in 3D. Decisions: ADR 0007,
0009, 0010, 0011.

## 目前狀態
- Done and verified: Closet, Compose, and Profile read `getCurrentWardrobe()`. Visitors get the read-only
  mock demo wardrobe (Closet shows a "Demo wardrobe · Sign in" pill; Compose shows "Sign in to save").
  Signed-in members get their own PostgreSQL workspace; looks save through the `saveLook` Server Action.
  Open registration is live; the `FIREBASE_DEMO_OWNER_UID` bridge and browser outfit storage are removed.
- Done: 3D garment and look views (ADR 0010), Remotion title film, PostgreSQL garment/outfit repositories.
- Not started: garment create/edit, image upload (media steps 1–4), background removal, deployment.
- Replicate token is in the ignored `.env.local` and was confirmed valid (account API 200); no paid
  prediction has run yet.

## 已知問題
- Member garments show `/garment-placeholder.svg` until media lands; a new member's Closet is empty and
  Compose has nothing to pick.
- Member path (sign in → empty wardrobe → save look) is not yet exercised in a browser; it needs a
  real Google sign-in on localhost.
- 3D views not yet checked on a physical phone or in Safari.
- Dev-only high-severity audit findings in tooling; `npm audit --omit=dev` was clean earlier.

## 試過但放棄的做法與原因
- Firestore + Firebase Storage trial (`feature/firebase-private-data`, `f06e124`): superseded by ADR 0007/0009; reference only, never merge.
- Browser background removal (`@imgly`, AGPL; BiRefNet-lite, 115 MB): see ADR 0011.
- `export const instant = false` on Closet/Compose: the dev overlay kept the blocking-route error; streaming inside `<Suspense>` is used instead.

## 關鍵檔案
- `src/features/wardrobe/current-wardrobe.ts` — visitor/member/unavailable resolution for every wardrobe page.
- `src/features/wardrobe/member-wardrobe.ts` — DB records → UI types; images plug in via `resolveImages`.
- `src/features/outfits/actions/save-look.ts` and `services/save-outfit.ts` — server save and shared look rules.
- `docs/MEDIA_ARCHITECTURE.md` — the upload workflow the next steps implement.

## 注意事項
- A signed-in member whose workspace fails to load sees an error, never the demo (deliberate).
- `ownerId` on UI `Garment`/`Outfit` is a label (workspace ID or `user_cielo`); never authorize with it.
- Keep worktrees outside iCloud-synced `~/Documents` and `~/Desktop`.
- `.env.local` holds `DATABASE_URL` for local Supabase (127.0.0.1:54322); production needs the pooler URL with `sslmode=verify-full`.

## 下一步
1. Member smoke test: owner signs in on `localhost:3000/login` → expect empty Closet and a Profile with zero
   pieces → if it errors, check `getPersonalWorkspaceSession` result kind and the local DB on 54322.
2. Media step 1: migration adding `width`, `height`, `processor_version` to `assets` plus asset and
   cover-link repositories with integration tests → expect `npm run test:db` green → if migration fails,
   run pgTAP in `supabase/tests`.
3. Media step 2: Supabase Storage adapter on local Storage (private bucket, signed URLs) → upload round-trip test.
4. Background remover adapter (Replicate, ADR 0011) tested on real garment photos; then steps 3–4 (`/closet/new`).
5. Cloud setup with the owner (Supabase project, Vercel env, Firebase authorized domain) → Preview → production switch after approval.

## 驗證方式
- `npm run check` (lint, typecheck, unit tests, build) — passed 2026-10-15 (15 unit tests).
- `TEST_DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54322/postgres npm run test:db` — 24/24 passed.
- Browser (dev server, Chromium): visitor `/closet` demo + pill, `/outfits` sign-in link, `/profile` → 307 to Login.
