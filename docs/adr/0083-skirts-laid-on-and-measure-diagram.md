# ADR 0083: Skirts laid on the mannequin, and where to measure

Date: 2026-11-18

## Status

Accepted by the owner on 2026-11-18 ("讓裙子也支援人台"; "好，先做上衣外套那張接進表單").

## Context

The free laid-on preview (ADR 0052, 0054) placed tops, outerwear and trousers by their flat sizes; a
skirt fell back to nothing (FASHN's paid picture always wore skirts). The Add sizes fields were labelled
in words only (shoulder, length from the back neck, sleeve from the shoulder seam, chest flat), with
Japanese shop terms as hints, which is hard to measure from.

## Decision

1. A skirt (bottoms, subcategory `skirt`) is a layering kind of its own. Sizes: waist and 総丈
   required, flat hem width optional. No migration: `garments.measurements` is any object.
2. `placeSkirt` (layering/skirt.ts): one mesh, three columns, waistband to hem. The band sits at the
   mannequin's natural waist, found as the narrowest row of its body (without arms) between 45% and
   90% of the way from the shoulders to the crotch, so another body moves it too. Across, the waist
   sets the scale and the torso's ellipse wraps it; down, 総丈, stopping above the feet. Above the leg
   stop, its sides cover the body by 4 px. A hem width spreads the hem linearly from the band.
3. A skirt is treated as trousers are: laid first, covered by a top over it, never containing what is
   under it, no neck opening.
4. Add sizes on tops, outerwear and sleeveless pieces shows a line drawing (measure-diagram.tsx) with an
   arrow per size; the one being typed or pointed at is drawn dark and a filled size shows its number.
   Trousers and skirts get theirs later.

## Consequences

- Checked: a drawn A-line skirt sits within 3 px of the waist row, hangs its 総丈, covers the hips to
  the crotch, and flares with a hem width; three shapes rendered over the mannequin looked right.
- Not checked on a real hung skirt photo: where real waistbands sit (low-rise skirts would sit lower
  than the natural waist), pleats and wrap skirts.
