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

## Addendum (2026-11-16): the piece's colour and material in the packshot; own brands in the list

The owner asked that the Color and Material chosen for a piece go into the generated description,
and that a brand written in once be offered in the Brand list afterwards.

- **Packshot instructions.** On upload and on a packshot Touch up, the server reads the piece's
  colour and material and adds one sentence before the shape note: "The owner lists this piece as
  colour …, material …. Keep its true colour as photographed and the look of … (its weave, sheen and
  texture); do not recolour it or change the fabric." They are named as what to keep, not as a colour
  to paint: a listed name ("Black") is broader than the cloth's own shade (a near-black navy), and an
  instruction to make it that colour could recolour the packshot. Each is cut to one line of 60
  characters with sentence marks removed, so written-in words cannot start a new instruction. Read
  from the stored piece, not sent by the browser. Not yet tried on a real FASHN run.
- **Own brands.** The Brand list offers, after the common brands, the brands on the member's own
  pieces (each once, A–Z, none the common list has): read on the server for Add a piece
  (`brands()` on the garment repository) and from the loaded pieces for a piece's details. No new
  table: a brand is kept for as long as a piece carries it. The new-piece form also adds a brand it
  has just saved, since it stays mounted between pieces.
