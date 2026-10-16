# ADR 0028: Demo clothing is shown as browser-built reliefs; only shoes and the bag keep models

Date: 2026-10-17

## Status

Accepted by the owner on 2026-10-17 ("大衣模型看起來仍然不夠好 是否能改善"). Supersedes the
TRELLIS models for clothing in ADR 0014–0016 and the offline reliefs of ADR 0019.

## Context

On Compose's 360° view the demo coat and knit were still TRELLIS models with shards and dark
streaks. The browser relief (ADR 0025), tried on the demo garments with their depth maps, looked
clean, and the owner had said the generated shoes and bag were good.

## Decisions

1. The seven demo clothing pieces are built in the browser like members' garments, from their front
   and back cutouts and depth maps (Depth Anything V2 Small, 512 px, in `public/mock/garments/depth/`).
2. Each has its real length (`height` in `MODEL_FILES`: the long coat 1.1 m, the maxi dress 1.3 m);
   members' garments keep the per-category length.
3. Shoes and the bag keep their generated models; the seven clothing GLBs are removed.
4. An outfit is shown only once every piece is placed, so switching to 360° no longer flashes the
   pieces piled together.

## Consequences

- Demo and member garments now look alike in 3D, and the demo shows what a member will get.
- Turning a relief far to the side shows its thin edge; the drag limit and the flip keep to front and back.
