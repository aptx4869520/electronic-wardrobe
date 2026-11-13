# ADR 0074: Packshot outline check and two photo versions

Date: 2026-11-13

## Status

Accepted by the owner on 2026-11-13 (options A + B: "I like the packshot look, but it must stay true").
Amends ADR 0068; Packshot stays the default.

## Context

An asymmetric coat (a long panel hanging below one side of a blazer) came back from FASHN Packshot
as an ordinary blazer on its front photo; the back was right. Packshot redraws the piece, and an
unusual cut seen only partly (the panel shows only below the hem in front) is redrawn as the common
shape. Touch up (ADR 0040) cannot help: it only repaints where a hanger or clip was, on the already
redrawn image. The original photo was kept privately (ADR 0068) but had no way back.

## Decisions

1. **Both versions at upload (B).** With Packshot configured and a Replicate token present, every new
   photo is also cut out as photographed (851-labs background removal, the garment mask and hook
   trim, as before Packshot), in parallel with the packshot.
2. **Outline check.** The two cutouts' outlines are compared on a 48 × 48 grid, each framed in a square
   around itself keeping its proportions (`silhouette.ts`, intersection over union). At or above
   `SILHOUETTE_MIN_AGREEMENT` (0.65) the packshot is used; below it the photo cutout is used. The
   score is logged ("Packshot outline check") for tuning. Calibration: the coat's redrawn front scored
   0.53, its faithful back 0.85 (measured from the owner's photos and screenshots, no paid run).
3. **The other version is kept beside the image** as `alternate-packshot.webp` or `alternate-photo.webp`
   next to `display.webp`, with the private `original-source`; they are removed with the asset.
   The original is kept only when a packshot was made.
4. **Switch (A).** The piece's photo panel shows "Use photo cutout" or "Use packshot" under Touch up
   (owner only, 2D view). Switching adopts the other version as a new asset and keeps the one in use
   as its alternate, so switching back is free. A packshot uploaded before this has no alternate: its
   photo cutout is made on request from the private original (counted against the daily photo limit;
   the Closet route allows 120 s for a cold model).
5. A touch-up replaces the image without its alternate or original; the switch then disappears.
6. No schema change; which version is in use stays in `assets.processor_version`.

## Consequences

- Each new upload with Packshot adds a background removal and a mask run on Replicate (cents) and
  the upload waits for the slower of the two paths (the packshot's 75 s deadline still bounds it).
- If either path fails the other is used alone, without a check.
- The threshold rests on one piece. A packshot wrongly set aside costs one click; a wrong packshot
  kept is still one click away. Revisit from the logged scores.
