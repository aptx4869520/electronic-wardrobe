# Current State

Updated: 2026-11-02 · `feature/midterm-integration` · local only, not deployed.

## 目標
以使用者重新提供的 v10 全身圖為初始標準，修正腿部亮斑、直筒臀側與不自然手臂，保留公分尺寸控制。

## 目前狀態
- Active body/profile/images: `studio-neutral-v15`, 48,162 vertices / 96,320 triangles, 4,146,404-byte binary.
- Original approved source is the zero-deformation reference. Correct source hip/waist/chest landmarks: .555 / .68 / .79 of height. Removed absolute ellipse rebasing and fixed hip slab.
- Native radial scaling uses target-minus-source circumference curves; changes vanish at reference. One hip anchor allows neighboring vertices to retain a curved side. Neck influence fades to zero by .875.
- Area/cotangent implicit fairing smooths geometry using physical distance, with original head/neck, hands and feet fixed. Shoulder displacement field separately faired; source muscle/arm pose retained.
- Diffuse-only browser Lambert material; independent Python and server specular coefficient zero. Broad diffuse shading retained.
- Reference default height / shoulder points / chest / waist / hip: 175 / 36 / 72 / 44 / 72 cm. Waist and hip minima include the supplied stylized reference (44 / 72); other limits retained. UI explains reference proportions; values remain actual measurements, not an average-adult claim.
- Three measured corrections during dragging reduce release jumps; shared browser/server builder, regenerated binary/profile/images/masks/four body/thirteen placement references. Earlier assets and original Blender file retained.
- No dependencies, DB/schema/cloud changes, paid inference, commit/push or deployment. Previous state: `docs/archive/CURRENT_STATE-before-v15-2026-11-02.md`.

## 已知問題
- Five-measurement approximation, not a body scan or fit simulation. No independent limb girths, bust projection, asymmetry or fabric behavior; large/uncommon combinations remain stylized.
- Signed-in paid try-on and physical mobile-device performance not rerun. Anonymous pre-made demo outfits unchanged. Existing THREE.Clock deprecation warning remains.

## 試過但放棄的做法與原因
- Adult-size rebasing at assumed tape heights changed the approved default. Fixed hip plateaus made its side straight.
- Uniform graph/Taubin fairing depends on irregular triangle density and can amplify normal artifacts; replaced by physical area-weighted implicit diffusion.
- Multiplying sparse ratio curves retained extra large-body bulges; final target-minus-source circumference differences preserve reference and smoother transitions.

## 關鍵檔案
- `docs/adr/0063-source-proportions-and-curved-size-deformation.md`, `tools/mannequin/README.md`: decision, refinement and isolated rebuild.
- `tools/mannequin/export_studio_body_v15.py`, `surface_reference.py`: source fairing, correct landmarks and independent offline reference.
- `src/features/try-on/body/body-surface.ts`, `body-model.ts`: circumference differences and measured correction.
- `body.test.ts`: actual rendered-default source regression, hands/crown/tapes/shoulder and release consistency. `components/body-stage.tsx`, `body/draw.ts`: diffuse-only finish.

## 注意事項
`model.base` is raw; use `buildBody`/`shapeBody`. Keep Python/TS fields and generated asset set consistent. Do not restore a whole frozen hip slab or silently relabel the stylized reference as adult-average sizes. Preserve unrelated dirty work and sensitive configuration. Temporary QA route removed before final build.

## 下一步
Owner compares refreshed local `/model` after Reset against the supplied v10 reference → expect slender source proportions, matte legs and continuous hip/arm curves → for a residual personal-size artifact, capture the exact five values and compare with source/default before changing the reference again.

## 驗證方式
- Final `npm run check` passed: lint, types, 212 tests and production build (18 routes, no QA route). 82 tests gated/skipped; no paid/DB verification claimed.
- Added rendered-default source regression: non-arm RMS <1.5 mm and maximum <6 mm. Raw fairing displacement RMS 1.025 mm, maximum 5.192 mm. Head/hand/crown protection retained.
- Final independent Python reference: ten reconstructions, four body/mask/profile references, thirteen placement references. Four final meshes finite with zero zero-area faces.
- Real BodyStage/BodyPanel: default, slim, small chest, narrow shoulder/large torso, broad shoulder and 112 cm waist presets; measurements matched. Final default and large-waist browser screenshots saved.
- Final 390px viewport/document both 390px, no console errors; Next runtime no errors. `git diff --check` passed.
- Evidence/backups/hashes: `/Users/cieloyu/.codex/.chatgpt-projects/g-p-6ac345d834708191bd85fb433feb03e6/output/body-v15/`; browser crops contain no retouching.
