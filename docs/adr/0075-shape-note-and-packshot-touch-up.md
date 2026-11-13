# ADR 0075: Shape notes and touch-up by redrawing the packshot

Date: 2026-11-13

## Status

Accepted by the owner on 2026-11-13, after a paid test. Builds on ADR 0074; amends ADR 0040 for
pieces kept with their original photo.

## Context

The owner prefers Packshot overall: it removes hangers cleanly, while the photo cutout path often
needs a Touch up for the hanger, and the repaint can leave marks on the fabric. Packshot's failure is
redrawing an unusual cut as the common shape (ADR 0074). Test on the asymmetric coat's front photo
(2 packshots + 2 background removals): the current instructions scored 0.525 and lost the long
panel; the same instructions plus a shape note ("asymmetric coat, a long panel of the same fabric
hangs below one side to the knee; part of the garment") scored 0.726 and kept the panel on the right
side. The noted version came out darker (charcoal towards black).

## Decisions

1. **Shape note at upload.** The new-piece form has a closed "Add a shape note" disclosure under the
   photos. The note (one line, at most 300 characters, `shape-note.ts`) is added to both sides'
   packshot instructions. It is not stored.
2. **Touch up redraws the packshot.** For a side kept with its private original (packshot uploads
   since 2026-11-04) and with FASHN configured, Touch up first offers an optional shape note, then
   runs FASHN packshot (a new seed each time) and FASHN background removal through the polled
   touch-up job, and shows the result beside the current image. The new packshot's outline is
   compared with the photo's own cutout when one is kept; below the ADR 0074 threshold the choice
   warns that the outline differs. Keeping it carries the original and the photo cutout along.
3. Pieces without an original keep the Nano Banana repair of hanger and clip regions (ADR 0040).
4. Automatic notes (a vision model describing the piece from both photos when the outline check
   fails) were discussed and left for later: another paid dependency, and its descriptions can be
   wrong (left and right swapped).

## Consequences

- A packshot touch-up costs about one packshot and one background removal on FASHN.
- A note helps but does not guarantee the shape; colours can shift. The outline check and the
  photo-cutout switch (ADR 0074) remain the safeguard.
