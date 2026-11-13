# Current State

Updated: 2026-11-02 · `feature/midterm-integration` · local only, not deployed.

## 目標
完成肋骨／腹部自然連續輪廓、窄肩留白、圓潤頭肩與一般男女成人尺寸範圍。

## 目前狀態
- Active body/profile/images: `studio-neutral-v13`, 48,162 vertices / 96,320 triangles, 4,145,844-byte binary.
- Connected monotone torso sections replace inherited local rib/abdominal ridges; lower cage preserves groin topology. Pelvis centered posteriorly to avoid forcing hip volume into the front abdomen.
- Arm clearance uses a separate display pose; shoulder tips smoothed, head ellipsoid rounded and crown overlap repaired. Source hands protected.
- UI height / shoulder-point / chest / waist / hip limits: 145–200 / 32–46 / 72–124 / 56–112 / 78–126 cm; default 175 / 36 / 90 / 74 / 94. Girths independent of height.
- Shoulder points now straight bony landmarks, fixed tape offset zero; earlier 55 cm surrogate was not this definition. Source rationale in ADR 0061.
- BodySpec still five values; binary adds procedural surface/pose arrays, shared browser/server code. Old assets/records retained; new ID prevents stale try-on reuse.
- No new dependencies, DB/schema/cloud changes, paid inference, commit/push or deployment. [Previous local state](docs/archive/CURRENT_STATE-before-v13-2026-11-02.md).

## 已知問題
- Neutral approximation; no independent bust projection, limb girths/proportions, asymmetry or fabric/fit physics. Not a medical/anatomical model or certified population coverage.
- Arm gap is a display pose, not an extra shoulder measurement. Full authenticated paid try-on and physical mobile-device performance not rerun; pre-made demo outfit photos unchanged.
- Existing THREE.Clock deprecation warning remains.

## 試過但放棄的做法與原因
- Local linear expansion and fixed control bands preserved tape values while leaving contour ridges; replaced by shared sections.
- Projecting the branching crotch onto an ellipse caused a bad lower join; use a curvature-minimizing extension.
- Height-only crown projection collapsed equal-height source vertices; angular projection and a crown regression prevent this.

## 關鍵檔案
- [ADR 0061](docs/adr/0061-connected-torso-surface-adult-ranges.md): measurement/source rationale and surface contract.
- `tools/mannequin/export_studio_body_v13.py`, `surface_reference.py`: full offline reproduction from retained source.
- `src/features/try-on/body/body-surface.ts`, `body-model.ts`: section interpolation, pose and measured preview correction.
- `body.test.ts`, `body-surface.test.ts`: reference parity, monotone ribs, one abdomen peak, arm gap, head/crown and prior hand/hip checks.

## 注意事項
`model.base` is raw; use `buildBody`/`shapeBody` for the actual surface. Change Python/TS section/pose data together. Keep original hands and do not reintroduce threshold shoulder translations. Preserve unrelated working-tree changes and sensitive configuration.

## 下一步
Owner checks the six reported issues on local signed-in Model using the new measurement definitions → expect smooth ribs/abdomen, clear arm gap and rounded head/shoulders → if an artifact remains, capture exact five values and compare the surface/pose separately before any release.

## 驗證方式
- Full generation from v10 source via v12 preparation completed; 10 reconstructions, 4 independently rendered body/mask references, 13 placement references.
- Final crown-corrected `npm run check` passed: 211 tests, lint, types and production build; no temporary QA route in build output. 82 tests gated/skipped; no paid-model/DB run.
- Actual component harness: low-chest/narrow-shoulder, fuller abdomen and large-torso cases, fifteen-step shoulder sweep, head/shoulder closeup, 390px no overflow and zero console errors. Harness removed.
- Final neutral mesh finite with zero zero-area faces; head/crown regression included. No anatomical self-intersection certification claimed.
