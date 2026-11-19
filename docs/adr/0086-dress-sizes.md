# ADR 0086: Dresses keep flat sizes (shoulder, chest, length)

Date: 2026-11-19

## Status

Accepted by the owner on 2026-11-19 ("洋裝要加，尺寸用肩寬、胸寬、衣長").

## Decision

1. Dresses keep flat sizes: shoulder and length (asked first), chest (optional), with the same ranges as
   tops. The form, the piece's Sizes and the measuring drawing (a short-sleeved dress with a tied waist)
   show them.
2. The sizes a piece keeps follow a new `SizeKind` (`sizeKindOf`: the layering kinds plus `dress`).
   `layeringKindOf` is unchanged and stays null for dresses, so the try-on still has the image models
   lay a dress on (ADR 0026); its sizes are kept and shown, not used to lay it on.
3. No migration: `garments.measurements` only has to be a JSON object.

## Consequences

- Laying a dress on by code from its sizes would be a separate decision.
- Checked: unit tests (`sizeKindOf`, dress sizes parsed and summarised), the drawing on a temporary page.
- Not checked: the signed-in form and detail page with a dress.
