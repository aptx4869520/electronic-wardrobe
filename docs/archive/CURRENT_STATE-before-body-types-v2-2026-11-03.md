# Current State

Updated: 2026-11-02 · `feature/midterm-integration` · local only, not deployed.

## 目標
保留目前原始人台和五個尺寸拉桿，新增體型選擇；切換時套用範本預設尺寸，再用原拉桿微調。

## 目前狀態
- Body shape selector above existing sliders: Original mannequin / Straight / Fuller upper body / Fuller abdomen / Fuller lower body. Apply/Reset/Close workflow retained; Reset drafts the original reference.
- Four independent baked meshes include torso depth/width, abdomen/seat centering and limb fullness, each with its own measurement calibration. Shared browser/server builder resolves the selected template; original v15 default and geometry remain identical.
- Presets (height/shoulder/chest/waist/hip cm): original 175/36/72/44/72; straight 175/40/92/80/94; upper 175/43/104/80/94; abdomen 175/40/104/100/106; lower 175/38/88/74/108. Existing control bounds retained.
- Combined asset `studio-neutral-v15-types-v1.bin`: 7,148,900 bytes. Forty original generated assets verified SHA-256 unchanged; original v15 arrays and rendered results retained exactly.
- BodySpec has optional `template`. URL/cache identity adds `-t1-<template>` after five measurements; old payloads/keys remain valid. Preview and Apply preserve type; changing draft clears stale measurements.
- No dependencies, DB/schema/cloud changes, paid inference, commit/push or deployment. Previous state: `docs/archive/CURRENT_STATE-before-body-types-2026-11-02.md`.

## 已知問題
- Authored display approximations, not scan-derived body reconstruction or cloth/fit simulation. Large changes far from a selected template and extreme cross-combinations may still look stylized.
- Combined download is about 3 MB larger than v15; physical mobile performance not measured. Signed-in paid try-on not rerun. Pre-made anonymous demo pictures unchanged. Existing THREE.Clock warning remains.

## 試過但放棄的做法與原因
- Replacing the accepted original mode was explicitly excluded by the owner. Keep it alongside the new choices.
- A list of number presets alone would reuse the same problematic geometry; bake separate target shapes and calibration.

## 關鍵檔案
- `docs/adr/0064-additive-body-template-selection.md`: authorization, state/version contract and limitations.
- `src/features/try-on/body/body-templates.json` / `.ts`: canonical presets, curation settings, labels, IDs and asset.
- `tools/mannequin/export_body_templates.py`: isolated reproducible generation; `tools/mannequin/README.md`: install steps.
- `body/body-model.ts`, `body-key.ts`: template-aware shaping, optional request field and versioned cache/share identity.
- `components/body-panel.tsx`, `body-preview.tsx`, `use-body-model.ts`, `server/body-mannequin.ts`: UI and matching browser/server loading.
- `body/body-templates.test.ts` and `body/__fixtures__/templates/`: 19 new tests and independent Python picture/mask/profile references.

## 注意事項
Keep root v15 identity/defaults and original assets intact. Combined file name differs intentionally from root mannequin ID. Numeric loops use BodyMeasurementKey; do not treat optional template as a centimetre value. Geometry changes require regenerated asset/references and a new revision identity after release. Preserve unrelated dirty work and sensitive configuration. Temporary QA route removed before final build.

## 下一步
Owner reviews local `/model` → Sizes → Body shape, selects the closest type then adjusts personal measurements → expect type/measurements preserved by Apply and share/reload → for a residual artifact capture selected type plus all five values before editing the accepted original.

## 驗證方式
- Final `npm run check` passed: lint, types, 231 tests and production build; 18 routes, no temporary QA route. 82 tests gated/skipped; no paid/DB run claimed.
- Original rendered coordinates exactly unchanged before/after cycling types; original generated-asset hashes unchanged. Four template defaults, all five slider refinements, URL/request/cache identity and free server drawing validated.
- Four independent Python front/mask/profile references match TS; protected head/hand geometry and finite, nondegenerate triangles verified for every target.
- Actual BodyPanel/BodyStage: five choices, preset replacement, waist keyboard adjustment to 112 with template retained, Apply/reload, Reset. Actual screenshot comparison saved.
- 390px viewport/document both 390px; final console and Next runtime no errors. `git diff --check` passed.
- Evidence/backups/hashes: `/Users/cieloyu/.codex/.chatgpt-projects/g-p-6ac345d834708191bd85fb433feb03e6/output/body-types-v1/`; screenshot comparison uses actual browser renders without retouching.
