# ADR 0073: The Closet's circle becomes a 3D cloud

Date: 2026-11-13 · Status: Accepted (owner chose floating cut-outs, a scattered cloud and WebGL)

The circle held at most ten pieces on one ring. The owner wanted a free, zoomable view with depth, inspired by floating-image galleries.

Decision: the Closet's second view is a WebGL cloud (three.js via @react-three/fiber, already used by the mannequin). Each piece's cut-out image floats as a plane that always faces the viewer; positions come from the piece id (seeded, uniform in an ellipsoid), so they stay put between visits. The cloud's radius grows with the cube root of the count. Far pieces fade into the page colour (linear fog). Drag turns the cloud, the wheel or a pinch brings the camera closer while the cloud loosens; after a few idle seconds it drifts slowly. Hover or keyboard focus grows a piece and names it; a click (not a drag) opens it as before. The camera distance also fits the cloud's width on portrait screens.

Accessibility: a visually hidden list of the pieces sits in the region; Tab moves through it, the focused piece grows in the cloud and Enter opens it, and the list buttons are the focus-return targets for the detail view.

The toggle shows "Cloud"; the stored value stays `circle`, so older links keep working. It shows up to 150 pieces (CLOUD_LIMIT), picked by the existing worn/opened ranking when there are more. The old circle component and its styles are removed.

Limits: a small wardrobe (the ten-piece demo) makes a sparse cloud; pieces whose image fails to load are left out; WebGL is required (no fallback beyond the Grid view).

Addendum 2026-11-13 (owner): the cloud fills from the centre outwards. A piece's distance from the middle comes from its rank, oldest first (1.5 × cube root of the rank), its direction from its id; a small wardrobe is a tight cluster and each new piece is added on the outside without moving the others. The cloud is shallower (0.7) than wide. On opening, every piece drifts out from the centre to its place, and a new filter moves pieces the same way.

## Addendum, 2026-11-13: clear of the Add button, and spread evenly

The owner saw pieces under the Add button and small wardrobes in clumps. Now:

1. The view measures the Add button (or the demo notice) and keeps the strip from its top edge (plus
   16 px) to the stage's foot clear: the scene draws the top of a taller frame
   (`camera.setViewOffset`), so the cloud is centred above the strip and framed to fit the width and
   the height above it. Zooming in still fills the screen, by choice.
2. Directions come from the rank through the R2 low-discrepancy sequence (with a tiny nudge from the
   id) instead of random draws from the id, so neighbouring pieces point well apart.
3. Spacing is up to 30 % wider with few pieces, easing to the full density by 40 pieces
   (`cloudSpacing`). Pieces still fill from the centre outwards by age.

## Addendum (2026-11-22): nothing on the centre

The owner saw the middle piece only rock in place while the rest went round: the oldest piece sat at
distance 0, on the point the cloud turns about. Distances now count from half a step out
(`cbrt(rank + 0.5)`), so every piece circles; the density and the order are unchanged.
