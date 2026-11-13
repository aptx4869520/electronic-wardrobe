# Current State

Updated: 2026-11-02 · `feature/midterm-integration` · local only, not deployed.

## 目標
以原先確認的中性平胸人台為起點，修正頭頂與亮度、頭頸、肩臂及鼠蹊銜接，保留尺寸控制。

## 目前狀態
- Active body/profile/images: `studio-neutral-v14`, 48,162 vertices / 96,320 triangles, 4,146,028-byte binary.
- Restarted from original approved v10 source positions. Source head/neck, shoulder and branching groin topology retained; original `.blend` untouched. Protected hands retained.
- Removed v13 replacement egg head and lower biharmonic cage; continuous native lower-body sizing, middle-trunk rounding and source depth centreline avoid the rejected joins. Actual trunk bounds drive arm clearance.
- Default height / shoulder points / chest / waist / hips: 175 / 36 / 82 / 60 / 86 cm. Adult limits retained from ADR 0061; starting silhouette is deliberately slender rather than a population mean.
- Interactive hemisphere fill brightened; key softened. Two measured drag corrections reduce release movement. Browser/server use the same builder; all generated body/profile/mask/placement assets installed together with new ID.
- No dependencies, DB/schema/cloud changes, paid inference, commit/push or deployment. Previous local state preserved in `docs/archive/CURRENT_STATE-before-v14-2026-11-02.md`.

## 已知問題
- Five measurements approximate shape: no independent thigh/arm girths, bust projection, body asymmetry or cloth/fit simulation. Large/uncommon combinations remain stylized, especially limb/pelvis proportions; reduced source mesh retains some faceting.
- Authenticated paid try-on and physical mobile-device performance not rerun. Pre-generated anonymous demo outfit photos unchanged. Existing THREE.Clock deprecation warning remains.

## 試過但放棄的做法與原因
- v13 lower cage and replacement head passed numerical checks but produced owner-reported visual seams; removed.
- Simply enlarging original sections brought back rib ridges; round only the middle trunk while preserving source junctions.
- Forcing pelvis depth to the trunk centre introduced an abdominal trough; preserve its smoothed source centreline.

## 關鍵檔案
- `docs/adr/0062-restore-approved-native-mannequin.md`: decision and limitations; `tools/mannequin/README.md`: isolated rebuild.
- `tools/mannequin/export_studio_body_v14.py`, `surface_reference.py`: original-source preparation and independent Python reference.
- `src/features/try-on/body/body-surface.ts`, `body-model.ts`: native sizing, centering, pose and measured correction.
- `src/features/try-on/components/body-stage.tsx`: interactive lighting. `body.test.ts`: source head/neck, crown, hand, hip and shoulder regressions.

## 注意事項
`model.base` is raw; use `buildBody`/`shapeBody`. Native binary array meanings are documented in body-surface.ts; keep Python/TS and staged assets consistent. Do not restore v13 groin projection. Preserve unrelated dirty files and sensitive configuration. Temporary QA route removed before final build.

## 下一步
Owner reviews refreshed local `/model` after Reset at the restored default and their own five measurements → expect bright rounded head and continuous source joins → if a residual artifact remains, compare that exact measured combination with the saved enlarged browser evidence before further sculpting.

## 驗證方式
- Final `npm run check` passed: lint, types, 211 tests and production build (18 routes; no QA route). 82 tests gated/skipped; no paid/DB checks claimed.
- Independent Python reference: ten reconstructions, four body/mask/profile references and thirteen garment-placement references. Four final meshes finite with zero zero-area faces.
- Real BodyStage/BodyPanel harness: default, slim, small-chest, large-waist, narrow-shoulder/large-torso and broad-shoulder cases; enlarged source head/shoulders/groin reviewed. Final girths matched presets.
- 390px viewport had 390px document width and no console errors. Next runtime reported no errors. `git diff --check` passed.
- Evidence/backup/hashes: `/Users/cieloyu/.codex/.chatgpt-projects/g-p-6ac345d834708191bd85fb433feb03e6/output/body-v14/`; screenshots are real browser renders, crops have no retouching.
