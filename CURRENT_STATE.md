# Current State

Updated: 2026-10-15 · Branch: `feature/midterm-integration` (local, not pushed or deployed)
Earlier checkpoints and validation evidence: [docs/archive/CURRENT_STATE-until-2026-10-15.md](docs/archive/CURRENT_STATE-until-2026-10-15.md).

## 目標
Public midterm release by 2026-10-26 ([PROJECT.md](PROJECT.md)): classmates open the site on their phones,
browse a demo wardrobe without signing in, sign in with Google to build their own wardrobe from their
own photos (background removed), compose looks, and view garments and looks in 3D. Decisions: ADR 0007,
0009, 0010, 0011.

## 目前狀態
- Done and verified locally: visitors browse the read-only demo wardrobe; signed-in members (any Google
  account) get their own PostgreSQL workspace. Members add pieces at `/closet/new` (front photo
  required, back optional), the background is removed through Replicate, and the cutout appears in
  Closet, garment detail (2D and 3D), and Compose; looks save via `saveLook`; pieces can be deleted.
- Media steps 1–4 done: asset metadata migration, private `garment-images` bucket, Storage adapter,
  background remover, sharp processing, upload service, Server Actions, UI.
- Not started: editing a piece's details or replacing its photos from the UI, cloud setup, deployment.

## 已知問題
- Once, a back photo fell back to the plain photo right after a server code edit (hot reload is the
  likely cause, unconfirmed); four later uploads were all cut out. Fallbacks now log a warning.
- Replicate throttles to 6/min (burst 1) while credit is below US$5; the owner plans to top up.
- 3D views not yet checked on a physical phone or in Safari; HEIC uploads untested on iPhone.
- Dev-only high-severity audit findings in tooling; `npm audit --omit=dev` was clean earlier.

## 試過但放棄的做法與原因
- Firestore + Firebase Storage trial (`feature/firebase-private-data`, `f06e124`): superseded by ADR 0007/0009; reference only, never merge.
- Browser background removal (`@imgly`, AGPL; BiRefNet-lite, 115 MB): see ADR 0011.
- `export const instant = false` on Closet/Compose: the dev overlay kept the blocking-route error; streaming inside `<Suspense>` is used instead.

## 關鍵檔案
- `src/features/wardrobe/current-wardrobe.ts` — visitor/member/unavailable resolution for every wardrobe page.
- `src/features/wardrobe/member-wardrobe.ts` — DB records → UI types; images plug in via `resolveImages`.
- `src/features/outfits/actions/save-look.ts` and `services/save-outfit.ts` — server save and shared look rules.
- `src/features/media/services/garment-image-upload.ts` — begin/finalize, removal, fallback, read URLs, cleanup.
- `docs/MEDIA_ARCHITECTURE.md` — the media model and the implemented removal pipeline.

## 注意事項
- A signed-in member whose workspace fails to load sees an error, never the demo (deliberate).
- `ownerId` on UI `Garment`/`Outfit` is a label (workspace ID or `user_cielo`); never authorize with it.
- Keep worktrees outside iCloud-synced `~/Documents` and `~/Desktop`.
- `.env.local` holds `DATABASE_URL` for local Supabase (127.0.0.1:54322); production needs the pooler URL with `sslmode=verify-full`.

## 下一步
1. Owner: top up Replicate so the balance stays ≥ US$5; create the Supabase cloud project (Tokyo or
   Singapore) → then apply migrations to it and set Vercel env vars together.
2. Edit details / replace photos from garment detail (reuses `begin`/`finalize`) → browser test.
3. Preview deployment: Vercel env (DATABASE_URL pooler + `sslmode=verify-full`, SUPABASE_URL,
   SUPABASE_SERVICE_ROLE_KEY, REPLICATE_API_TOKEN, Firebase), Firebase authorized domain → sign in
   on the Preview URL with two accounts and a real phone → if sign-in fails, check authorized domains.
4. Production switch after the owner approves the Preview.

## 驗證方式
- `npm run check` — passed 2026-10-15 (24 unit tests).
- Integration (local Supabase): `TEST_DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54322/postgres
  TEST_SUPABASE_URL=http://127.0.0.1:54321 TEST_SUPABASE_SERVICE_ROLE_KEY=<SECRET_KEY from supabase status>
  npm run test:db` — 41/41. pgTAP via `supabase test db --local` — 32/32.
- Browser (dev server, signed-in member): add piece with two real photos → cutouts in detail and 3D;
  delete removes records and objects; Compose save persists; visitor routes unchanged.
