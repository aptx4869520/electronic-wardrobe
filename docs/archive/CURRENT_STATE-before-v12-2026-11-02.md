# Current State

Updated: 2026-11-02 · `feature/midterm-integration` · local only, not deployed.

## 目標
修整胸部凹折與鼠蹊／大腿陰影圈，補足影響衣服外觀的核心體型控制。

## 目前狀態
- Active mesh/profile/base images: `studio-neutral-v11`; 48,162 vertices / 96,320 triangles; 2,412,716-byte binary.
- Five controls: height, shoulder width, chest, waist and hip circumference, all cm; girths independent of height.
- Limits: 140–205 / 30–55 / 65–140 / 50–130 / 70–145 cm. Software limits, not population percentiles.
- Repaired neutral default measures approximately 175 / 38 / 84 / 66 / 83 cm in the above UI order.
- Chest participates in browser/server shaping, measured Apply values, URL state, preview identity and try-on cache keys. Old four-value URLs/payloads get a neutral chest fallback.
- Chest/groin surfaces repaired geometrically; broad chest-to-abdomen transitions and arm clearance added. Lighting unchanged.
- Shared projection 450 px/m fits 205 cm head-to-foot; offline masks/profiles/images and all reference cases regenerated.
- Old model sources, existing working-tree changes and historical try-ons retained. No database schema change, commit/push, paid inference or deployment.
- Prior feature/cloud status: [historical state](docs/archive/CURRENT_STATE-before-studio-v10-2026-11-02.md); previous local model checkpoint: [v10 state](docs/archive/CURRENT_STATE-before-v11-2026-11-02.md).

## 已知問題
- Five dimensions approximate a neutral body; breast projection/cup shape, inseam, limb circumference and anatomical accuracy are not independently represented. No fabric/fit physics.
- Extreme dimension combinations can look unnatural despite matching tape values; no anatomical self-intersection certification was performed.
- Browser session anonymous: authenticated full paid try-on and physical mobile-device performance remain unverified. Pre-made demo photos unchanged.
- Existing THREE.Clock deprecation warning remains.

## 試過但放棄的做法與原因
- V10's display waist of 44 cm and height-scaled girth limits excluded useful body types.
- Smoothing only before volume changes left thigh rings; smooth after rebasing too.
- Short local chest support inflated as a lump; use a longer transition toward the abdomen and arm clearance.

## 關鍵檔案
- [ADR 0059](docs/adr/0059-measured-chest-and-smooth-neutral-body.md): scope, limits and accuracy boundary; supersedes ADR 0058's active model.
- `tools/mannequin/export_studio_body_v11.py`, `tools/mannequin/README.md`: reproducible offline repair/export using retained v10 OBJ.
- `src/features/try-on/body/body-model.ts`, `body-key.ts`, `body-defaults.ts`: measured geometry, cache identity and bounds.
- `src/features/try-on/components/body-panel.tsx`, `src/features/model-studio/components/look-showcase.tsx`: control help and actual-measurement Apply.

## 注意事項
Keep Python/TS/GPU frame scale and girth-vector order (shoulders, waist, hips, chest) aligned. Do not apply old vertex-index scripts or install the new binary in a four-control runtime. Preserve unrelated uncommitted changes and sensitive configuration.

## 下一步
Verify one signed-in member Model body change and new dressed result with the owner → expect new body/cache identity and garment placement → if wrong, first compare requested/reached sizes, body ID, masks and profile. Further body controls follow ADR 0059's measurement priorities.

## 驗證方式
- Offline generator completed: ten basis reconstruction samples, four independently rendered body/mask references and 13 garment-placement references.
- `npm run check` passed: lint, types, 201 tests and production build; 82 tests / 12 files skipped by existing environment gates. Four extra height/girth limit corner cases passed in the 10-test body suite. No DB/paid-model run.
- Actual BodyStage/BodyPanel local harness: default, chest 108 and height 205 verified; 390px emulation had no overflow, all five controls accessible, zero console errors. Harness removed before final build.
- Base mesh finite, zero zero-area faces; no claim of anatomical self-intersection validation.
