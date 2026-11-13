# ADR 0058: Use the approved studio neutral v10 on the website

Date: 2026-11-02

## Status
Accepted by the owner: 「把這個匯入網站使用」. Supersedes ADR 0055's active mesh and generated default ranges, retaining its neutral flat chest, four size controls and shared browser/server measurement contract.

## Decision
Use `studio-neutral-v10` as the active body identity, profile, masks and base pictures. The approved Blender source stays intact; a reduced derivative has 48,162 vertices and 96,320 triangles, within the existing uint16 index contract. The binary is 2,121,952 bytes. Both client rendering and server try-on use the same identity, preventing old cached body images from matching the new model.

Generate semantic labels, smooth shoulder/waist/hip displacement fields, calibration tables, profiles and fixtures from the new topology; never reuse old vertex indices. Reuse the current CPU solver/rasterizer and R3F renderer without adding dependencies or changing database schemas. Keep previous generated neutral-3 assets for reference.

At 175 cm the measured default rounds to shoulders 38, waist 44 and hips 73 cm. This is an intentionally slim display form. Height scales uniformly; the existing solver reports the nearest reachable shape for impossible dimension combinations. It is not a new anatomical fitting model.

## Scope and consequences
Existing try-on history and pre-made anonymous demo outfit pictures are preserved. New member try-ons use the new body; no paid image regeneration, cloud mutation or deployment is included. The full Blender source is retained outside the website checkout; the reduced OBJ, adapter and helper hashes are in `tools/mannequin/` for offline rebuilding. Existing source licensing/provenance is retained.

Browser checks use a temporary local harness mounting the actual BodyStage/BodyPanel and loader, because the available browser session is anonymous. The harness was removed after checking. Authenticated end-to-end try-on and production/mobile device performance remain unverified.
