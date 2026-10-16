# ADR 0022: AI try-on pictures as the Model page's default view

Date: 2026-10-16

## Status

Accepted by the owner on 2026-10-16 (option A). Adds to ADR 0014–0021: the 3D view stays as a
switchable view.

## Context

The teacher's midterm feedback asked for a basic result in realistic outfit display, "the 3D vision,
or at least a 2D version". Compose already existed then, so a collage of cutouts is most likely not
what was meant: the outfit should be seen worn. The 3D view shows an arranged outfit, not a worn one.

## Decisions

1. Try-on pictures are made offline with IDM-VTON (`cuuupid/idm-vton` on Replicate, CC BY-NC-SA 4.0,
   non-commercial: fine for the course, credited on the page) on a generated faceless white display
   mannequin (FLUX schnell): the owner chose a figure with no face or hair, keeping only the body's
   pose. Upper-body try-on repaints the head away, so the bare mannequin's head is blended back above
   the neck after every top or dress (`restore_head`). A generated woman was tried first and is kept
   offline for comparison (`TRYON_MODEL=human`).
2. A look is dressed in order: bottom, then top or dress, then outerwear, each step one run on the
   previous picture (`tryon.py`). Bottoms use a trapezoid mask widened from the automatic one, from
   waist to floor; the automatic mask followed the leggings and turned wide trousers into tapered ones.
3. Every combination of tops, dresses and bottoms is generated in advance (10 pictures including the
   bare mannequin) and published as WebP in `public/tryon/` (`publish_tryon.py`, about 150 KB in all).
   Outerwear is left out: IDM-VTON replaces the top instead of layering over it (the blazer came out
   like a jumpsuit top with no shirt), and a long coat as a dress repaints the trousers. Shoes and bags
   are not supported. The page notes that these show in 3D.
4. The Model page opens on the try-on view ("On a model"), with "3D" as the other view; the choice is
   in the URL (`view=3d`). Size sliders and Show back apply to 3D only.

## Consequences

- The outfit is seen worn, photo-realistically, for the demo garments.
- Members' garments are not covered: each new garment needs runs on the server (about US$0.02
  each per step and 20–40 s), which is final-term work.
- The pictures are AI renderings: fit, drape and length are plausible, not measured.

## Update 2026-10-16: transparent pictures, per-bottom masks, "360°"

- Pictures are cut out with the app's own background remover (851-labs, pinned) and published as
  transparent WebP, so the mannequin stands on the page (`publish_tryon.py`, about 1 MB for 30).
  They are served unoptimised: the image optimiser caches by URL and kept old pictures.
- The bottom mask's widening is set per garment (graphite trousers 1.45, ink denim 1.8): at 1.8 the
  graphite trousers grew a flat flap of fabric on one side, which every look built on them inherited.
- The 3D view's switch reads "360°" at the owner's request, though it turns ±35° and flips.
