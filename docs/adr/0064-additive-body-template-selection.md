# ADR 0064: Add body-template selection without replacing the original mode

Date: 2026-11-02

## Authorization and behavior
Owner selected the authored-template approach, explicitly retained the current mode, and chose: selecting a type applies its preset measurements, then the same five sliders refine it. Keep the accepted v15 mannequin as the original/default. Add Straight, Fuller upper body, Fuller abdomen and Fuller lower body choices above the existing sliders. Apply/Reset/Close and the member-only workflow stay intact. Reset selects the original reference; Apply remains the existing commit step.

## Model and state
The four variants are baked geometric targets, not aliases for four number presets. Starting from the retained source, author template-specific torso depth/width, abdomen/seat centering, and arm/thigh/calf fullness; fair geometry with physical cotangent diffusion while protecting head, hands and feet. Rebase each target and independently calibrate its tape tables. This keeps small adjustments near a plausible starting shape rather than expanding the 44-cm stylized waist to every adult size.

The combined `studio-neutral-v15-types-v1.bin` is 7,148,900 bytes. Original v15 arrays are verified bit-for-bit unchanged; extra data stores quantized target deltas, section denominators, protected shoulder field and per-template calibration. Keep the original binary and static pictures unchanged. Browser and server load the same combined asset; derived models are cached per loaded source. No new runtime package, DB schema or paid inference.

BodySpec gains optional `template` (`straight`, `upper`, `abdomen`, `lower`). Omitting it preserves old objects, original geometry and identities. New keys append `-t1-<template>` after the existing five measurements. Include the same identity in share URLs, preview state and try-on caching, so equal centimetres with different shapes cannot reuse each other's pictures. Invalid templates are rejected by the existing body reader. Existing four/five-number payloads remain valid. Changing baked targets after this checkpoint requires a new asset/version identity, not overwriting this revision.

Choosing a type uses its catalog preset and persists its identity while sliders move. Model measurement results preserve the template; changing draft measurements clears stale measured values before Apply. Root v15 ID, default specification, previous pictures and original model files stay unchanged. Model/profile generation and paid try-on are separate; this work only runs local free model/raster checks.

## Canonical files and validation
`body-templates.json` owns presets and curation settings; `body-templates.ts` provides labels/validation and asset identity. Rebuild with `tools/mannequin/export_body_templates.py` into an isolated directory, then install the binary and independent fixture set together.

Tests verify original rendered coordinates exactly unchanged before/after type changes, template geometry differs at equal measurements, all presets and slider/height refinements retain measured dimensions, head/hands are protected, triangles remain finite/nondegenerate, URL/cache/request round trips and server raster lookup preserve type. Four independent Python image/mask/profile references validate browser/server math. A temporary real-component harness verifies selection, keyboard refinement, Apply, reload, Reset and narrow layout; remove it before the production build.

## Limits
These are manually specified procedural display targets, not a scan-derived population model. Large changes far from a template and extreme cross-combinations may still be stylized; no unique personal reconstruction or cloth-fit prediction is claimed. Combined download grows about 3 MB over original v15 and real-device performance remains unverified. Full signed-in paid try-on is not rerun; auth and paid execution boundaries are unchanged.
