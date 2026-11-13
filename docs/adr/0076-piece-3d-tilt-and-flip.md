# ADR 0076: A piece's 3D view tilts and flips instead of turning a full circle

Date: 2026-11-13

## Status

Accepted by the owner on 2026-11-13 (option B). Replaces the single-piece turntable of ADR 0010 in
the piece's record; the look turntable (Compose), the relief (ADR 0025) and View in AR (ADR 0042)
are unchanged.

## Context

The record's "360°" turned a curved, double-sided card in WebGL. Turned past a small angle it
showed an edge, and at the back only the back photo: the owner saw it as a card turning, with
little meaning. True 3D models of soft garments (image-to-3D) cost per piece and come out unevenly;
Rodin was already ruled out for looks (ADR 0025).

## Decisions

1. The view is renamed "3D" and becomes `GarmentTiltView`: the photo leans towards the pointer, up
   to 18° left and right and 10° up and down, on springs (`MOTION.tilt`), with a floor shadow that
   slides against the tilt. A mouse tilts it by hovering; on touch it tilts while dragged and
   settles on release.
2. A tap on the piece flips it to the other side with a spring; the record's Front and Back
   thumbnails choose the side too and stay in 3D. A piece without a back photo does not flip.
3. CSS 3D only (`perspective`, `preserve-3d`, `backface-visibility`), so the photo is as sharp as in
   2D and three.js is not loaded for it. `garment-turntable(-loader).tsx` are removed.

## Consequences

- The 3D view no longer shows a piece from the side at all; that is by design.
- Not checked on a physical phone: touch drag and the flip are verified only with a mouse.
