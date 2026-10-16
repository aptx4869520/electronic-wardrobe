# ADR 0025: Every garment gets its own 3D relief, built in the browser and stacked into the outfit

Date: 2026-10-16

## Status

Accepted by the owner on 2026-10-16 ("應該是獨立生成然後套上去 實作只能採用這種作法", then "1. OK").
Extends ADR 0019 (photo reliefs) from the three demo garments to every garment. Rules out a 3D
model of a whole outfit (Rodin was tried for one look).

## Context

The 360° view on Compose only worked for the ten demo garments, whose 3D models were made offline.
Members' garments fell back to floating cards. Generating a 3D model per outfit (Rodin, about
US$0.4–1 each) costs more with every new combination, so the owner required each garment to be
generated once on its own and the outfit assembled from the pieces. Of the offline methods, the
photo relief (ADR 0019) looked best and needs only the cutout and a depth map.

## Decisions

1. When an upload produces a cutout, the server also asks Depth Anything V2 **Small** (Apache-2.0;
   `chenxwh/depth-anything-v2` on Replicate, pinned, about 0.7 s and US$0.001) for a depth map and
   stores it as a 512 px PNG beside the display image (`…/<asset>/depth.png`). It has no database
   row: it is signed, replaced and deleted together with its display image. Failure is logged and
   skipped. A photo without background removal gets no depth map.
2. The browser builds the relief from the cutout(s) and depth map(s) with the same algorithm as
   `build_relief.py` (`src/features/presentation-3d/relief/`). Nothing 3D is stored, so the shape
   can be retuned without reprocessing uploads. Without a depth map the relief is only rounded.
3. Each category is shown at a fixed real height with its own thickness (`RELIEF_CATEGORY`), and
   the pieces are stacked and layered by the existing rules (ADR 0018, 0021). Accessories sit beside
   the legs. Demo garments keep their prepared models.

## Consequences

- Every member garment with a cutout turns in 3D on Compose at no per-view cost; adding garments
  costs about US$0.001 each, and combining them costs nothing.
- Sizes are per category, not per garment: a long coat shows as long as a blazer. A per-garment
  length could be added later.
- A garment without a back photo shows its front from behind, mirrored.
- The browser reads image pixels across origins; Supabase Storage answers with
  `Access-Control-Allow-Origin: *` (checked locally; to confirm on the Preview).
- Garments uploaded before this change have no depth map until their photo is replaced.
