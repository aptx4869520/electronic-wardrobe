# ADR 0040: AI touch-up of a photo, on request and compared before it is kept

Date: 2026-10-20

## Status

Accepted by the owner on 2026-10-20 (option C: a button per piece, with a hover note on when to
use it; hanger necks included).

## Context

Cutting out a hung piece cannot restore what the hanger's neck or a clip covered: there is no
fabric in the photo there (trousers hung by clips keep notches, a collar keeps the hanger's neck).
Only a generative model can fill it in, and it may also change details, so it should not run on
every upload.

## Decisions

1. The record panel of a member's piece has "AI touch-up" for the photo on screen (front or back).
   Its hover note says when it helps: hangers (their necks too), clips and pegs.
2. Two steps, polled by the browser like try-on: google/nano-banana paints out the hanger and
   clips on the cutout placed on white (about US$0.04), then the background remover cuts it out
   again; the usual hook trim and speck removal follow.
3. The result is stored as a candidate (`workspaces/<ws>/touch-up/<uuid>.webp`) and shown beside
   the current photo. "Keep" makes it the side's image through the normal image records (depth map
   included, counted against the daily photo limit); "Discard" deletes it.
4. The job's state travels with the browser as a token signed with an HMAC key derived from the
   Storage service key; the server accepts only its own, recent (30 min) tokens for the member's
   workspace. No table or schema change.

## Consequences

- A candidate abandoned without Keep or Discard stays in Storage until cleaned by hand.
- The model may alter buttons or seams; the comparison is the safeguard.

## Addendum, 2026-10-20: repair only where the hanger or clips were

First tries showed the model redesigning: trousers got a new waistband, a back became a front,
a collar gained a label. Now:

1. A third step comes first for hung pieces: the garment masker (grounded SAM, already used at
   upload) segments the garment without hangers and clips. The repair region is what the cutout
   has but the mask lacks (the hanger and its neck), plus notches that closing the outline fills in
   the top quarter of the piece (clip marks), widened 6 px. With no region, nothing is sent to the
   model ("nothing to fix").
2. The model still paints the whole photo, but only the region is taken from it, feathered at its
   edge; every other pixel stays as photographed.
3. The prompt names the side (front or back) and forbids adding labels, tags, logos or text.
4. The touch-up moved to the photo: "Touch up" beside the thumbnails, progress over the photo,
   the two versions side by side in its place, chosen with "Use touched-up" or "Keep original".
