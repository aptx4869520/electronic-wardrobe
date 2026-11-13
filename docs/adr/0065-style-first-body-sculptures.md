# ADR 0065: Style-first body sculptures with revisioned compatibility

Date: 2026-11-03

## Scope and reason
The owner rejected the four v1 variants as looking like enlarged slider results and asked that each follow the approved original mannequin's style. This supersedes ADR 0064's v1 authoring/preset catalog, not its selector, Apply/Reset, or original-mode behavior. Preserve the neutral flat chest and slender reference style; no breast/cup reconstruction was requested.

## Author shape before measurements
`tools/mannequin/body-type-sculptures-v2.json` owns the four source-relative shape blueprints. `sculpt_body_templates_v2.py` deforms original v15 source positions directly, before any measurement fitting: continuous width/depth profiles, anterior abdomen/posterior seat volumes, and corresponding arm/thigh/calf transitions. Physical cotangent fairing protects head, hands and feet. Blender front/side/three-quarter review checks form, rather than assuming matching centimetres proves appearance. Separate editable mesh studies are saved without overwriting the approved Blender original.

Only after sculpture do we measure and round presets (height / shoulder / chest / waist / hip cm): straight 175/38/79/60/75; upper 175/41/92/50/75; abdomen 175/38/83/75/88; lower 175/36/73/48/92. Original remains 175/36/72/44/72. These are the authored display proportions, not population averages. `export_body_templates_v2.py` calibrates each target to those rounded values; maximum calibration displacement is constrained below 2 mm (actual 0.53–1.00 mm). The UI catalog is generated output, no longer the authoring blueprint.

## Runtime and compatibility
Use `studio-neutral-v15-types-v2.bin` (9,862,504 bytes), preserving root v15 arrays and copying v1 targets into legacy slots. New selections set optional `templateRevision: 2`; an omitted revision still means v1 for existing saved bodies. Cache/share identities use `-t2-<id>` for new targets; old `-t1-<id>` links retain their previous geometry and cannot reuse a new target's cache entry. A saved v1 selection is visibly marked; choosing a normal preset upgrades explicitly. Existing sliders, Apply, Reset and bounds remain intact. Browser and server share the same version-aware model builder.

Native surface arm clearance can subtract the target's measured baseline clearance, so calibration does not shift an already reviewed zero-control pose. Default zero preserves original/v1 behavior. Python reference calibration uses fixed iterations to converge through half-pixel landmark thresholds; early exit produced a two-row shoulder/neck-mask difference despite tiny girth error.

## Validation and limits
Tests compare new controls against authored meshes (<2 mm), independent Python front images and body/arm/neck masks, dimensions, protected geometry, original identity/coordinates and v1 compatibility. Real BodyPanel/BodyStage browser checks cover all five choices, v1-to-v2 selection, Apply/reload, waist keyboard refinement, Reset, narrow layout and console/runtime errors. Forty original generated asset hashes remain unchanged. Final check/evidence are in CURRENT_STATE.

These remain style-first authored approximations. Extreme combinations can still stretch the selected template; there is no scan-derived personal reconstruction or cloth simulation. The combined download retains legacy data and is larger than v1. Real-device performance and signed-in paid try-on remain unverified. No new dependency, database/cloud operation, paid inference, commit, push or deployment.
