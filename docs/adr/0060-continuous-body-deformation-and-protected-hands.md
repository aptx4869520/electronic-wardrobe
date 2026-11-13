# ADR 0060: Connected torso deformation and protected hands

Date: 2026-11-02

## Status and evidence
Owner requested repair after a live MODEL screenshot showed shoulder strips, waist/hip changes, knee rings and needle-like fingers. Supersedes ADR 0059's v11 deformation fields and active identity, retaining its five controls and centimetre limits. V11's numeric parity and girth tests were insufficient for mesh quality.

Inspection confirmed two concrete defects: height-only smoothing moved hand vertices by up to roughly 27 mm, and binary arm-mask translations had abrupt shoulder-edge displacement. Combined growth also revealed that separate chest/waist/seat envelopes left fixed bands between them. Scaling the upper legs around the body's midline pushed the thighs apart above unchanged knees.

## Decision
Use `studio-neutral-v12`, generated from the retained v10 OBJ by `tools/mannequin/export_studio_body_v12.py`. Preserve earlier sources and try-on history; new identity prevents stale model-image reuse.

- Solve a harmonic arm/trunk blend on mesh adjacency. Shoulder displacement saturates laterally and joins whole-arm translation continuously.
- Guard 6,104 hand-region vertices from base smoothing. Each hand retains source shape and only translates during circumference/shoulder changes; uniform height scaling remains.
- Recompute deformation support from final, smoothed vertex positions. Chest/waist/seat weights form a partition of unity between their tape plateaus, so common growth cannot leave static narrow rings. The waist field is zero in the hip tape band; changing waist preserves its positions and measured circumference. The connecting waist-to-hip contour naturally changes.
- Grow each upper leg about a separate approximate axis, reducing outward knee kinks. Smooth inherited knee curvature locally, excluding hands and feet.
- Re-export binary, defaults, static pictures, masks, profile, four independent body references and 13 garment-placement references together. No runtime binary-layout/schema changes, new dependencies, paid inference or deployment.

## Verification and limits
Regressions now cover original hand shape, rigid hand motion over mixed dimensions, fixed hip vertices under waist changes, drag/release consistency, dense torso continuity, and shoulder-edge stretch over a six-value sweep. This complements the existing requested-size, Python-render, cache and placement checks. Torso continuity permits 1% local scale variation because the chest tape includes the shoulder blend; it rejects the prior fixed bands.

Live anonymous actual-component harness checked a 26-step shoulder drag (30→55), default/combined proportions, fixed hips 98 with waist 70→115, and 390 px layout. This is not authenticated paid try-on or physical-device performance validation. Temporary harness removed before final production build.

Local normal diagnostics in the knee region improved p95 neighboring-face normal change from 11.25° to 7.51°; this is a geometry diagnostic, not a guarantee that all highlights disappear. Narrow shoulders combined with a larger chest can still compress the axilla. The directional-normal diagnostic found a few local reversals in those narrow cases; no full anatomical self-intersection certification is claimed. Separate limb/bust proportions and cloth physics remain outside this neutral approximation.
