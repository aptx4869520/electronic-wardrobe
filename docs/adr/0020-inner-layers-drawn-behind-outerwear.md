# ADR 0020: Inner layers are narrowed and drawn behind outerwear; denim becomes a relief

Date: 2026-10-16

## Status

Accepted by the owner on 2026-10-16. Supersedes the trimmed inner copies of ADR 0015–0018; adds the
ink denim to the photo-relief trial of ADR 0019.

## Context

Under the slate blazer the relief shirt broke into shards: trimming cut ragged edges through it,
and a collar fragment floated above the blazer. The ink denim, still a TRELLIS model, showed a
broken waistband. On Compose, shoes overlapped the trousers in the 2D canvas.

## Decisions

1. `nest_inner.py` no longer trims. A top or dress under outerwear is scaled across and front to
   back about the body's centre line until it fits within the outer garment (94 % of its reach),
   and the viewer draws it about 0.6 m behind every other layer (`underOuterLayer`), so the outer
   garment covers it wherever they overlap from the front and the back. Only what lies outside the
   outer garment's outline shows: collar edge and hem, with clean edges.
2. The ink denim is built as a photo relief, like the shirt and graphite trousers.
3. Compose: in 2D the bottoms and dress end at 81 % of the canvas and shoes start at 85 %; in 3D a
   tier of shoes gets an extra 0.14 card heights above it.

## Consequences

- A shirt or knit under an open blazer no longer shows in the V; the blazer's painted lining does.
- Three garments are reliefs (shirt, graphite trousers, ink denim); the others stay TRELLIS.
