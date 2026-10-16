# ADR 0016: Model studio without bodies, at real sizes, with photo surfaces and dressing layers

Date: 2026-10-16

## Status

Accepted by the owner on 2026-10-16. Supersedes ADR 0015 decisions 1 and 2 (anchor-based placement,
female and male bodies, faint mannequin when empty); the trimmed inner layers (decision 3) stay.

## Context

On the Preview the owner found the blazer as long as a coat, trousers with holes, the trainers worn
backwards, and asked to drop the female/male choice and the mannequin. Checks in Blender showed:

- Outerwear was stretched from the shoulder to the knee, so a hip-length blazer came out huge.
- Front or back was chosen by matching renders to a photo; the shoe photos are three-quarter views,
  and TRELLIS outputs every garment front-to-−Y anyway, so the matching only made mistakes.
- TRELLIS left many outer faces pointing inward. The viewer draws one side, so those faces vanished
  and showed the dark inside: the "holes".
- TRELLIS baked the fronts of the coat and both trousers almost black, while the photos are clean.

## Decisions

1. One invisible body. The female mannequin is used only as a measuring stick in the asset scripts;
   no mannequin is shown, and an empty look shows a short prompt. Looks in the URL drop `body`.
2. `place_garments.py` scales each garment to a real-world size (collar-to-hem length for tops and
   outerwear, waist to ankle for bottoms, shoe length for shoes), keeps TRELLIS's orientation, and
   lines garments up front to back on a slice through the chest (bottoms: the waistband) instead of
   the bounding box that sleeves and wide legs stretch.
3. Faces are turned outward before export, and garments are drawn double-sided.
4. Clothing shows its own photos: faces turned to the front take the front cutout, faces turned to
   the back take the mirrored back photo; flatter faces keep the TRELLIS texture. The coat and both
   trousers, plain fabrics with unusable generated fronts, take the nearer photo on every face.
5. Dressing layers in the viewer: shoes, bottoms, tops and dress, outerwear, bag. Each layer is drawn
   3 cm nearer the camera in depth than the one under it, so a small poke-through shows the outer
   garment. Inner tops under outerwear are also trimmed to the centre front and end at its hem.

## Consequences

- 16 model files (10 garments, 6 trimmed inner copies), about 8 MB; the mannequin files are gone.
- Large protrusions are still handled by the trimmed copies, not by the depth offset: a layer that
  sticks out by more than 3 cm would still show.
- Photos are projected straight on, so the sides of patterned garments (the rib knit) keep softer
  generated texture, and plain garments show a stretched weave where they turn sideways.
- Real sizes are set by hand per garment; member garments will need sizes from their category.
