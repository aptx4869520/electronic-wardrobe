# ADR 0014: Model studio with AI-generated 3D garments on a display mannequin

Date: 2026-10-16

## Status

Accepted by the owner on 2026-10-15 (first version for the midterm). Adds to ADR 0010 and 0013; the
double-sided cards stay for member garments.

## Context

The teacher's main criterion is how realistic the simulated outfits look, and suggested converting 2D
photos to 3D with AI, keeping 2D as the fallback. Flat cards cannot show layering or fit on a body.
The owner asked for a Model page: an abstract white display mannequin, female and male, dressed in 3D
versions of the demo garments, switchable live and rotatable through 360°.

## Decisions

1. New route `/model` (client-only `ModelStudio`; Three.js loads only there). Looks live in the URL
   (`?body=female&look=id,id`) so they can be shared without a database change.
2. Garment models are generated offline: front and back photos → TRELLIS on Replicate
   (`firtoz/trellis`, MIT, about US$0.034 per run) → fitted in Blender to each mannequin (shrinkwrap
   outside the body, decimated to 15k triangles) → `gltf-transform optimize` (meshopt, WebP).
   Output: `public/models/{mannequin,garments}/…` (about 10 MB for 20 garments and 2 mannequins).
3. Mannequins come from Blender Studio Human Base Meshes (CC0): arms removed so sleeves need no pose
   match, egg head, and split into `part_head`, `part_torso`, `part_legs`, `part_feet` so covered parts
   are hidden. The mannequins must be optimised with `--join false --flatten false`; otherwise the
   parts merge into one mesh and wearing shoes hides the whole body (a unit test guards this).
4. One garment per slot; a dress replaces top and bottom. Generated textures carry baked lighting, so
   the viewer renders garments as matte (`roughness 1`, `metalness 0`).
5. The asset scripts live outside the repository in `~/Git/electronic-wardrobe-assets/scripts`.

## Consequences

- Only the 10 demo garments can be dressed. Members' own garments need the fitting step on the server
  (final-term work); until then they keep the 2D card views.
- Fit quality is limited by single-pass shrinkwrap: loose outerwear flares away from the shoulders and
  the female bust can pierce close-fitting tops and the dress. Improving it means re-running the
  Blender scripts with per-body offsets, not changing the web code.
