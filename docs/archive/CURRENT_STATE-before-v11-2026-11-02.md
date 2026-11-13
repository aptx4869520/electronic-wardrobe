# Current State

Updated: 2026-11-02 · Branch: `feature/midterm-integration` · local checkpoint, not deployed.

## 目標
將已確認的平胸中性人台 v10 接入尺寸調整與後續試穿，維持既有會員與穿搭流程。

## 目前狀態
- Active body/profile/base images: `studio-neutral-v10`; 48,162 vertices / 96,320 triangles; binary 2,121,952 bytes.
- Browser and server share the new ID, calibration, semantic masks and placement profile.
- Existing height/shoulders/waist/hips controls remain; default 175 / 38 / 44 / 73 cm reflects this stylized mesh.
- Original Blender source unchanged. Reduced source and offline generator retained in `tools/mannequin/`.
- Existing working-tree changes, old neutral-3 assets and saved try-on history preserved; no commit/push/deployment.
- Earlier feature/cloud status and historical evidence: [previous state](docs/archive/CURRENT_STATE-before-studio-v10-2026-11-02.md). Treat its deployment/cloud statements as historical, not reverified today.

## 已知問題
- Pre-made anonymous demo outfit pictures still show the historical mannequin; no paid regeneration was performed.
- Browser session is anonymous; authenticated complete try-on not rerun. Mobile device performance not verified.
- Extreme conflicting dimensions may be unreachable; existing nearest-reachable UI remains.
- Existing THREE.Clock deprecation warning remains; no new browser console errors during the mannequin check.

## 試過但放棄的做法與原因
- Coarser decimation showed facets under directional light; retained the finer 96,320-triangle derivative.

## 關鍵檔案
- `tools/mannequin/README.md`: source, offline regeneration and helper prerequisites.
- `src/features/try-on/body/body-defaults.ts`, `public/body/studio-neutral-v10.bin`: shared body identity and geometry.
- `src/features/try-on/mannequins/studio-neutral-v10*.ts`: generated placement, masks and base pictures.
- [ADR 0058](docs/adr/0058-studio-neutral-v10-web-mannequin.md): decision and scope.
- [original handoff archive](docs/archive/HANDOFF-before-studio-v10-2026-11-02.md): older acceptance history, including superseded statements.

## 注意事項
- Do not copy old vertex-index deformation scripts onto this topology; regenerate from the approved reduced OBJ.
- Do not remove the user's unrelated uncommitted work or read/copy `.env`/`.mcp.json`.
- Demo outfit images and live member mannequin are separate assets; changing the mesh does not regenerate old photos.

## 下一步
Verify one signed-in member Model size change and new try-on with the owner → expect the approved body and correctly placed garments → if wrong, check active body ID, profile and masks before any approved release.

## 驗證方式
- Reproducible offline exporter rerun successfully; binary/default/profile/images matched installed outputs byte-for-byte. Ten reconstruction samples, two body/mask references and 13 garment placement references passed.
- Reduced OBJ has zero boundary or nonmanifold edges. `git diff --check` passed.
- `npm run check` passed: ESLint, TypeScript, 196 tests (35 files) and production build. 82 tests / 12 files skipped by existing environment gates; DB and paid model integration not run.
- Actual BodyStage/BodyPanel in temporary local harness: new binary fetched at expected size, default render, height change and Reset verified; no console errors. Temporary route removed.
- Narrow harness overflow was observed; it does not establish the authenticated product layout. No mobile acceptance claim.
