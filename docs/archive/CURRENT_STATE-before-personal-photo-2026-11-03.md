# Current State

Updated: 2026-11-03 · `feature/midterm-integration` · local only, not deployed.

## 目標
精簡試穿按鈕與尺寸面板：共用圖示文字展開、短標籤、常駐且預設收合的 Sizes 列。
未開始試穿時顯示目前尺寸的人台，Try it on 與剩餘次數在人台下方；保留現有試穿操作。
保留原始人台、體型選擇與五個尺寸拉桿；四種體型改為從原始人台風格塑形，再量測預設尺寸與微調。

## 目前狀態
- Compact size summaries now share measurements.ts abbreviations across top/outerwear, sleeveless and trousers, editable/read-only. Initial-cap codes use Sh/Sl only to disambiguate S, otherwise one letter. Top order C/Sh/Sl/L; trousers W/R/T/I/H/L (overall length last); visual tokens now separate label/value by 4px and measurements by 12px, with quieter codes; full names/units remain in title/accessibility. Single-line summary can ellipsize in an unusually narrow column. Piece size editor copy shortened to Measurements · cm / More sizes; field measurement hints moved to tooltip/accessibility description. Optional rows have 12px gaps; Save/Cancel are equal 72×32px with a 24px field-to-footer gap. Save/validation/data contracts unchanged.
- Back display repaired: front-first status retains the applied back mannequin with a notice (no start action). Draft preview now follows Front/Back and uses draft sizes; back skips front garment overlays/preview requests. Existing front-first generation prerequisite remains unchanged.
- Sizes polish: summary/slider/Shape controls have no focus outline or box-shadow. Shape reuses the Season field’s shared MorphSelect, including spring/stagger/portal and keyboard behavior. Apply/Reset/Collapse share icon-label reveal with Check/Reset/Up-arrow icons. Display names shortened to Original/Straight/Upper/Abdomen/Lower; IDs, assets, geometry and presets unchanged.
- Try it on reuses shared reveal-label styling: icon at rest, label on hover/focus; touch keeps the existing readable label behavior. Sizes is always present for members as a collapsed disclosure. The header contains BodyIcon and is the only Sizes entry (the former lower shortcut was removed); collapsing preserves the draft, Apply collapses; the up-arrow Collapse only folds the panel and retains pending edits. Visible labels shortened; detailed measurement descriptions remain accessible.
- Idle try-on now displays BodyStage at the applied body/shape; its own footer holds the start button/quota. Only an explicit click starts generation; ready/processing/error states remain unchanged. Front/back camera and lights follow the selected side.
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
- `features/garments/measurements.ts` / `.test.ts`: shared compact/full formatter and category coverage. `components/garment-sizes-control.tsx`, `closet.module.css`: summaries, accessible hints and size-editor-only spacing/buttons.
- `components/try-on-idle.tsx`, `try-on-view.tsx`, `try-on-view.module.css`: idle body and footer; `body-stage.tsx`: optional side, original front unchanged.
- `docs/adr/0065-style-first-body-sculptures.md`: current decision and compatibility contract; ADR 0064 retained historically.
- `tools/mannequin/body-type-sculptures-v2.json`, `sculpt_body_templates_v2.py`, `export_body_templates_v2.py`: source-relative form, generation and measured calibration. README has absolute rebuild steps.
- `src/features/try-on/body/body-templates.json` / `.ts`: generated labels/presets, active asset and revision.
- `body/body-model.ts`, `body-key.ts`, `body-surface.ts`: version-aware target lookup, identity and baseline pose clearance; Python equivalent in `surface_reference.py`.
- `components/body-panel.tsx`: preset selection, saved-version label and existing controls; `body/body-templates.test.ts`, fixtures `templates/` and `templates-v2/`: v1 compatibility and independent v2 references.

## 注意事項
Keep original v15 and legacy v1 assets/keys intact. Omitted template revision means v1, never current. New geometry after release requires another version. Authoring blueprint is tooling JSON; website catalog is generated output. Preserve unrelated dirty work and sensitive configuration. Temporary QA route removed before build. The separate Blender study is saved as a copy, not over the approved original.

## 下一步
Owner reviews Sizes summaries on tops/outerwear, sleeveless and trousers → expect one-line codes, with full labels on edit/tooltip → if a very narrow row truncates, check its available column width and detailSizesSummary before changing stored measurements.

## 驗證方式
- Token spacing: actual editable/read-only summaries measured 4px code/value and 12px group gaps on desktop/mobile; 390px document, one-line ellipsis in a 200px row verified visually, complete tooltip retained. Temporary page removed; final `npm run check` passed: lint/types, 238 tests, 82 skipped, 18-route build.
- Summary casing/order updated: single initial except Sh/Sl; tests now assert C52 Sh49 Sl66 L141 and W80 R30 T32 I75 H22 L105. Both compact and full tooltips share display order. Stored values and required/optional editing order unchanged; final `npm run check` passed: lint/types, 238 tests, 82 skipped, 18-route build.
- Codes: 6 focused measurement tests passed (2 new), covering all codes/kinds, decimals, missing/unrelated keys and full names. Actual editable/read-only summaries fit 200px in one line; edit labels/values unchanged, 390px layout and no console errors. No save write; temporary page removed; final `npm run check` passed: lint/types, 238 tests, 82 skipped, 18-route build.
- Piece size editor: actual dark component visually checked; compact footer dimensions/gap measured; editing Shoulder 49→50 then Cancel restores 49. Mobile width checked, no console errors. No save write performed; temporary route removed; final `npm run check` passed: lint/types, 236 tests, 82 skipped, 18-route build.
- Back UI: actual idle back mesh shown before front generation, notice below, no start button. Actual BodyPreview back at 182 cm retains lower/v2 dimensions and reports measurements; no front overlay. 390px canvas/document checked, no console errors. Temporary route removed; final `npm run check` passed: lint/types, 236 tests, 82 skipped, 18-route build.
- Single Sizes entry: actual LookShowcase/BodyPanel harness confirms BodyIcon inside header, mouse opens and Enter collapses; focus outline/shadow remain none. Desktop and 390px document verified. Temporary route removed; final `npm run check` passed: lint/types, 236 tests, 82 skipped, 18-route build.
- Up-arrow checkpoint: actual mouse and keyboard repeated expansion with focus left on header gives outline none / shadow none / border 0; no click-away required. Height 175→176 retained after footer Collapse/reopen. 390px viewport/document and no console errors. Temporary route removed; final `npm run check` passed: lint/types, 236 tests, 82 skipped, 18-route build.
- Shape motion: actual shared popup visually checked; End/Enter selects Lower with revision 2 intact, Escape closes. Computed summary/Shape/range focus outline and shadow are none; slider arrow key still works. Mobile popup stays inside 390px viewport. No console/runtime errors; temporary route removed. Final `npm run check` passed: lint/types, 236 tests, 82 skipped, 18-route build.
- Final `npm run check` passed: lint, typecheck, 236 tests and production build (18 routes, no temporary QA route). 82 tests gated/skipped; no paid/DB test claimed.
- Focused 42 body/template tests passed: exact original and v1 compatibility, presets/slider measurements, protected geometry, finite/nondegenerate triangles, state/cache keys, server rendering, four independent Python image/body/arm/neck masks and <2 mm sculpture preservation.
- Actual BodyPanel/BodyStage: five choices, old v1 saved label → explicit v2 selection, Apply/reload, keyboard waist 75→76 with other girths/type/revision retained, Reset to original. 390px viewport/document/body all 390px; console and Next runtime no errors.
- Actual browser render comparison: workspace `output/body-types-v2/body-shapes-v2-browser.png`; crops assembled without appearance retouching. Editable Blender copy: `output/body-types-v2/body-types-v2-style-studies.blend`.
- Evidence/backups/hash and calibration reports: `/Users/cieloyu/.codex/.chatgpt-projects/g-p-6ac345d834708191bd85fb433feb03e6/output/body-types-v2/`. Original asset hash check passed; `git diff --check` passed.
