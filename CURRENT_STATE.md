# Current State

Updated: 2026-10-16 · Branch: `feature/midterm-integration` (pushed; Vercel Preview builds from it)
Earlier checkpoints and validation evidence: [docs/archive/CURRENT_STATE-until-2026-10-15.md](docs/archive/CURRENT_STATE-until-2026-10-15.md).

## 目標
Public midterm release by 2026-10-26 ([PROJECT.md](PROJECT.md)): classmates browse a demo wardrobe without
signing in, sign in with Google to build their own wardrobe from photos (background and hanger removed),
compose looks, and view them in 3D. A Model page shows AI-generated 3D demo garments on an invisible
body. Decisions: ADR 0007, 0009, 0010–0022. Friends: ADR 0023 (minimal version built).

## 目前狀態
- Preview works end to end (owner-verified 2026-10-15): branch domain
  `electronic-wardrobe-git-featu-faf08d-aptx4869520-8417s-projects.vercel.app` (Vercel protection on).
  Google sign-in, empty member wardrobe, upload, Compose, 3D, logout (full page reload) all work.
- Cloud: Supabase `ieadpsrroowrjdlgnszz` (ap-south-1, migrations applied, matches local); Vercel
  functions pinned to `bom1`; Firebase project `ew-01-8fa9a` (not `react-accounting-pt`).
- 3D is sway-and-flip (ADR 0013); no reduced-motion variants anywhere.
- `/model` opens on AI try-on pictures ("On a model", ADR 0022): 10 pre-made IDM-VTON pictures of
  every top/dress/bottom combination on a faceless mannequin; outerwear, shoes and bags in 3D only.
- `/model` 3D view (ADR 0014–0021): 10 demo garments at real sizes, stacked shoes → bottoms (+bag) → upper body
  with 6 cm gaps; front/back photos; ±35° sway, tap or Show back to flip; a top/dress worn with
  outerwear is laid behind it, offset sideways (ADR 0021); Size slider per worn piece (80–120 %, in the URL). Shirt,
  graphite trousers and ink denim are photo reliefs (ADR 0019); the other 7 are TRELLIS.
- Production (`electronic-wardrobe-01.vercel.app`) still serves old `feature/closet-grid`.

## 已知問題
- Background removal on the Preview after the Replicate token rotation is not yet confirmed by a new upload.
- Hanger mask model cold-starts (30–83 s); mitigated by warm-up and a 25 s budget.
- Not yet tested on a physical phone or in Safari; HEIC uploads untested on iPhone.
- Garments uploaded before a fix keep their old image; delete and re-upload to reprocess.
- Model: the 8 TRELLIS garments still show shards and blotches; relief shirt has a small dark patch at
  its back's lower corners; real sizes are hand-set per garment (`place_garments.py`).

## 試過但放棄的做法與原因
- Firestore trial (`feature/firebase-private-data`): superseded by ADR 0007/0009; never merge.
- Browser background removal (AGPL / 115 MB models): ADR 0011. firebase-admin 14: ERR_REQUIRE_ESM on Vercel; pinned 13.10.0.
- Free 360° orbit for flat cards: edge-on sliver; replaced by sway-and-flip (ADR 0013).
- Reshaping 3D garments onto the mannequin (shrinkwrap, conform-and-push): tore meshes (ADR 0015).
- Auto front/back by matching renders to photos: wrong for shoes and trousers (ADR 0016). Voxel
  remesh + rebake to remove holes: bake missed the source; the holes were inward faces instead.
- Larger-area-covers rule for layers: wrong for blazer over wide trousers (ADR 0017).
- 360° orbit of worn outfits: sides are generated guesses and break up; trimmed trousers under
  outerwear: hidden by the blazer's painted lining (ADR 0018).

## 關鍵檔案
- `src/features/wardrobe/current-wardrobe.ts` — visitor/member/unavailable resolution.
- `src/features/media/services/garment-image-upload.ts` — upload, removal, hanger mask, fallback.
- `src/features/presentation-3d/sway-motion.ts` + `components/turntable-parts.tsx` — 3D motion.
- `src/lib/config/public-env-guard.ts` — build fails if a NEXT_PUBLIC_ value looks like a secret.
- `src/features/model-studio/` — Model page; assets from `~/Git/electronic-wardrobe-assets/scripts`
  (for reliefs first `.venv/bin/python scripts/estimate_depth.py <names>` and `build_relief.py -- <names>`;
  then `place_garments.py` and `gltf-transform optimize` each GLB in `out/placed` (not `under-*`) into
  `public/models/garments`). `fit_garments.py` and `nest_inner.py` are retired.

## 注意事項
- Never paste multi-line or secret values into `NEXT_PUBLIC_*` (an `.env` blob leaked once; keys rotated).
- Env changes on Vercel need a redeploy (an empty commit to the branch is enough).
- `DATABASE_SSL_ROOT_CERT` (Supabase root CA) is required for verify-full TLS to the pooler.
- `ownerId` on UI types is a label only; never authorize with it.
- Do not run `next build` while `next dev` is running: the dev server then serves a stale header
  (hydration mismatch) until restarted.
- The in-app browser pane throttles WebGL when hidden; a blank 3D screenshot is not proof of a bug.
- Layering: outerwear and a top are offset (`pairOuterShift`/`pairInnerShift` in `motion.ts`); the
  depth step (`LAYER`, `layerDepthStep`) covers small overlaps; do not scale garments in code.

## 下一步
0. Friends (ADR 0023): apply `supabase/migrations/20261016150000_friendships.sql` to the cloud database
   (owner approval) → profile shows a Friends panel; then test invite → accept → view → unshare with
   two Google accounts. If the panel is missing, the migration is not applied.
1. Owner uploads one new hanging garment on the Preview → expect cutout without background or hanger →
   if not, check Vercel Logs for "fell back" or "Hanger removal skipped".
2. Edit details / replace photos from garment detail (reuses begin/finalize) → browser test.
3. Production: copy Preview env vars to Production, add `electronic-wardrobe-01.vercel.app` to Firebase
   `ew-01-8fa9a` authorized domains, switch the production branch (owner approval) → smoke test.
4. Real-phone and Safari pass with a second Google account.

## 驗證方式
- `npm run check` — passed 2026-10-16 (53 unit tests; Model tests cover URLs, sizes, stacking, layers, model files).
- Integration (local Supabase): `TEST_DATABASE_URL=… TEST_SUPABASE_URL=… TEST_SUPABASE_SERVICE_ROLE_KEY=… npm run test:db` — 41/41.
- Preview probes: forged session cookie → 200 `{viewer:null}`; forged ID token → 401.
