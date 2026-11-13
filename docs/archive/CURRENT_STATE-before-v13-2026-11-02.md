# Current State

Updated: 2026-11-02 · `feature/midterm-integration` · local only, not deployed.

## 目標
修正實際拉動下的肩臂斷層、腰臀環帶、膝蓋折痕與受損手指；以變形品質補足尺寸量測驗收。

## 目前狀態
- Active body/profile/base pictures: `studio-neutral-v12`, 48,162 vertices / 96,320 triangles, 2,412,844-byte binary.
- Harmonic shoulder/arm blend replaces threshold translations. Original hand shape protected; whole-hand translation only, plus uniform height scale.
- Chest/waist/seat share connected transition weights. Waist field zero in hip tape region; each thigh grows about its own axis. Knee curvature smoothed locally.
- Five cm controls retained: height 140–205, shoulder 30–55, chest 65–140, waist 50–130, hips 70–145; independent girth bounds, 450 px/m frame.
- Source v10 OBJ/Blender and historical generators/assets remain. No commit/push, deployment, DB change or paid inference.
- Earlier checkpoint: [v11 state](docs/archive/CURRENT_STATE-before-v12-2026-11-02.md). Feature/cloud history remains linked there; not reverified today.

## 已知問題
- Neutral body approximation; independent bust projection, leg proportions and limb girths/cloth physics not implemented.
- Very narrow shoulders with larger chest can still compress the axilla; a few local normal reversals were found in narrow-case diagnostics. No anatomical self-intersection certification.
- Anonymous browser harness validates actual components, not complete authenticated paid try-on; physical mobile performance unverified. Demo outfit photos unchanged.
- Existing THREE.Clock deprecation warning remains.

## 試過但放棄的做法與原因
- V11 height-only smoothing damaged hands; binary arm shifts produced shoulder strips.
- Independent radial control bands left fixed narrow rings; changed to connected supports.
- Whole-midline thigh expansion pushed knees outward; switched to per-thigh axes.

## 關鍵檔案
- [ADR 0060](docs/adr/0060-continuous-body-deformation-and-protected-hands.md): evidence, changed contract and limits.
- `tools/mannequin/export_studio_body_v12.py`, `tools/mannequin/README.md`: isolated offline regeneration.
- `src/features/try-on/body/body.test.ts`: preserved source hands, rigid hands, fixed hips, drag parity, connected torso and shoulder stretch regressions.
- `public/body/studio-neutral-v12.bin`, `src/features/try-on/mannequins/studio-neutral-v12*.ts`: geometry, profile, masks and pictures.

## 注意事項
Keep the original hand topology/shape and connected torso weights. Changing waist naturally alters the connecting contour, not the hip tape circumference. Python/TS/GPU projection and slider order must stay aligned. Preserve unrelated uncommitted work and sensitive configuration.

## 下一步
Owner checks v12 with the original problematic slider values in signed-in Model → expect intact hands, no shoulder strips and stable hip circumference → if artifacts remain, record dimensions and inspect deformation weights/edge stretch before any more smoothing or paid generation.

## 驗證方式
- `npm run check`: lint/types, 206 tests and production build passed; production build passed again after removing the harness. 82 tests skipped by existing environment gates.
- Independent exporter: 10 reconstruction samples, 4 body references, 13 placement references completed.
- Browser: 26-step shoulder drag 30→55; waist 70→115 with hips measured 98 in both; combined preset and 390 px no-overflow; zero console errors.
- Geometry: 6,104 protected hand vertices match source to floating-point precision; no zero-area faces/boundary edges. Knee normal p95 11.25°→7.51°. Temporary route removed.
