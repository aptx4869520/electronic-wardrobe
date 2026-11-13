# Current State

Updated: 2026-11-03 · `feature/midterm-integration` · local only, not deployed.

## 目標
保留原始人台、體型選擇與五個尺寸拉桿；四種體型改為從原始人台風格塑形，再量測預設尺寸與微調。

## 目前狀態
- Four style-first v2 sculptures replace the newly selected v1 targets. Direct original-source authoring includes continuous torso depth/width, abdomen/seat volume and arm/thigh/calf transitions; Blender front/side/three-quarter reviewed. Approved original is unchanged.
- Presets (height/shoulder/chest/waist/hip cm): original 175/36/72/44/72; straight 175/38/79/60/75; upper 175/41/92/50/75; abdomen 175/38/83/75/88; lower 175/36/73/48/92. Calibration moves reviewed sculpture by at most 0.53–1.00 mm.
- Combined `studio-neutral-v15-types-v2.bin`: 9,862,504 bytes, root v15 arrays unchanged and v1 targets preserved. Forty original generated assets verified SHA-256 unchanged.
- New selection sets `templateRevision: 2`, uses `-t2-<id>` identity. Existing omitted revision / `-t1-<id>` retains v1 geometry and is marked saved shape; selecting a normal preset explicitly upgrades. Original/default identity and Apply/Reset/Close remain intact.
- Browser/server share versioned target loading and measurement calibration. No dependency, DB/schema/cloud change, paid inference, commit/push or deployment. Previous checkpoint: `docs/archive/CURRENT_STATE-before-body-types-v2-2026-11-03.md`.

## 已知問題
- Style-first display approximations, not population scans, unique personal reconstruction or cloth-fit simulation. Large changes far from a selected template and extreme cross-combinations may still stretch its form.
- Combined download retains legacy data and is larger than v1; physical-device performance unmeasured. Signed-in paid try-on not rerun. Existing pre-made demo pictures unchanged; existing THREE.Clock warning remains.

## 試過但放棄的做法與原因
- V1 first fitted slider sizes then added modest corrections; owner found it tubular and unlike original. V2 authors whole shape before measuring presets.
- Early reference calibration exit gave a two-row shoulder/neck-mask mismatch near half-pixel rounding; fixed-iteration convergence resolved it without weakening mask checks.

## 關鍵檔案
- `docs/adr/0065-style-first-body-sculptures.md`: current decision and compatibility contract; ADR 0064 retained historically.
- `tools/mannequin/body-type-sculptures-v2.json`, `sculpt_body_templates_v2.py`, `export_body_templates_v2.py`: source-relative form, generation and measured calibration. README has absolute rebuild steps.
- `src/features/try-on/body/body-templates.json` / `.ts`: generated labels/presets, active asset and revision.
- `body/body-model.ts`, `body-key.ts`, `body-surface.ts`: version-aware target lookup, identity and baseline pose clearance; Python equivalent in `surface_reference.py`.
- `components/body-panel.tsx`: preset selection, saved-version label and existing controls; `body/body-templates.test.ts`, fixtures `templates/` and `templates-v2/`: v1 compatibility and independent v2 references.

## 注意事項
Keep original v15 and legacy v1 assets/keys intact. Omitted template revision means v1, never current. New geometry after release requires another version. Authoring blueprint is tooling JSON; website catalog is generated output. Preserve unrelated dirty work and sensitive configuration. Temporary QA route removed before build. The separate Blender study is saved as a copy, not over the approved original.

## 下一步
Owner reviews local `/model` → Sizes → Body shape and selects the closest new shape before small personal size adjustments → expect original style and type/revision preserved by Apply/reload → for a remaining artifact capture selected type and all five values before editing geometry.

## 驗證方式
- Final `npm run check` passed: lint, typecheck, 236 tests and production build (18 routes, no temporary QA route). 82 tests gated/skipped; no paid/DB test claimed.
- Focused 42 body/template tests passed: exact original and v1 compatibility, presets/slider measurements, protected geometry, finite/nondegenerate triangles, state/cache keys, server rendering, four independent Python image/body/arm/neck masks and <2 mm sculpture preservation.
- Actual BodyPanel/BodyStage: five choices, old v1 saved label → explicit v2 selection, Apply/reload, keyboard waist 75→76 with other girths/type/revision retained, Reset to original. 390px viewport/document/body all 390px; console and Next runtime no errors.
- Actual browser render comparison: workspace `output/body-types-v2/body-shapes-v2-browser.png`; crops assembled without appearance retouching. Editable Blender copy: `output/body-types-v2/body-types-v2-style-studies.blend`.
- Evidence/backups/hash and calibration reports: `/Users/cieloyu/.codex/.chatgpt-projects/g-p-6ac345d834708191bd85fb433feb03e6/output/body-types-v2/`. Original asset hash check passed; `git diff --check` passed.
