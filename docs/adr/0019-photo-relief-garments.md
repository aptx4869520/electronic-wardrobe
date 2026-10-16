# ADR 0019: Photo-relief garments, trialled on the poplin shirt and graphite trousers

Date: 2026-10-16

## Status

Accepted by the owner on 2026-10-16 as a trial on two garments. Adds to ADR 0018: the stacked
outfit, front/back viewing and dressing layers stay. Replaces the TRELLIS model for the trialled
garments only; the other eight keep theirs until the owner decides.

## Context

Even when only front and back are shown, the TRELLIS garments look broken: the generator guesses
each garment's whole shape from one photo, and wrong guesses show as shards, stray folds and blotches
that retexturing cannot fix. The owner asked for an approach with a higher finish.

## Decisions

1. `estimate_depth.py` runs Depth Anything V2 Small (Apache-2.0, on the Mac's GPU, no cost) on the
   front and back photos. Only the Small model is used: the larger ones are non-commercial.
2. `build_relief.py` turns each photo into a shell over one shared outline (the front photo's; the
   back photo is mirrored and fitted by its bounding box). A shell's height is a rounded thickness
   that closes to nothing at the outline, plus the depth map's folds with the camera's overall tilt
   removed. Folds may sink into the thickness but never through it, so the shells never cross; the
   outline and the band behind it are relaxed so the edge is smooth, and the cutout's dark fringe is
   dropped from the textures. The mesh is closed.
3. `place_garments.py` uses `out/relief/<name>.glb` instead of the TRELLIS model when it exists,
   scaling and placing it as before.

## Consequences

- Front and back are the photos themselves, with real depth when the outfit turns ±35°; no shards
  or blotches. The trialled models are smaller (about 0.2–0.3 MB).
- It is a thick photo, not a tailored garment: the sides are a rounded edge, and it would look
  wrong past about 60°, which the viewer never allows.
- Where the back photo's outline is narrower than the front's, the back shows bled edge colour
  (a small dark patch at the shirt's lower corners).
- The same steps can run on members' cutouts without manual work (final-term work).
