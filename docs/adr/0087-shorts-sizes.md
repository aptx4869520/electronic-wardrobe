# ADR 0087: Shorts keep flat sizes too

Date: 2026-11-19

## Status

Accepted by the owner on 2026-11-19 ("短褲也加尺寸和線稿"). Extends ADR 0086.

## Decision

1. Shorts (bottoms, kind shorts) keep the trousers' sizes: waist and total length first; rise, inseam,
   hem and thigh optional; rise + inseam may stand in for the total, as for trousers.
2. `sizeKindOf` returns `shorts` for them; `layeringKindOf` stays null, so the image models still lay
   shorts on. Their drawing is the trousers' top with short, hem-stitched legs.
3. The skirt drawing goes back to a plain A-line (band, darts, folds, stitched hem): the buttoned front,
   loops and pockets read as trousers (owner, same day).

## Consequences

- No migration. Checked: unit tests, the drawings on a temporary page. Not checked: signed in.
