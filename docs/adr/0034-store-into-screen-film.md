# ADR 0034: The title film draws the store into a screen, and fills the screen on the page

Date: 2026-10-18

## Status

Accepted by the owner on 2026-10-18 (combined story; "先作看看1 不滿意在嘗試2": generated stills
animated in Remotion first, a generated video only if that is not good enough). Supersedes the
storyboard of ADR 0008; the decision to pre-render with Remotion stands.

## Context

The film (a grid of ten pieces, then the Evening Column) did not say what the site is: a physical
select shop turned into a digital wardrobe. The owner gave two concepts: the shop itself being
digitised, and the scene being pulled into a monitor that ends alone in a white room. The section
also showed the page around it.

## Decisions

1. One story joins both concepts, 13 s: the hero's store (continuing the photograph above it), a
   scan line that adds a monitor to the stone table, the camera moving up to it, the store drawn
   into its screen while the camera backs into an empty white room, then on the screen the archive
   grid and the Evening Column, the camera entering the screen until it fills the frame on the
   original title layout.
2. Made as 2.5D in Remotion from two stills generated with google/nano-banana from the hero
   photograph (about US$0.04 each): the store with a monitor showing a green screen, and the same
   monitor on a white block, cut out with the 851-labs remover so the room is the page colour.
   The green was repainted to the bezel colour; the screen's content is drawn by the film and
   mapped onto the screen's measured corners with a CSS `matrix3d`, so it stays sharp up close.
3. The film section is one screen high and the video covers it; nothing of the sections around it
   shows. On upright screens the video is shown whole instead, on the page colour.
4. The poster is the first frame, so autoplay does not jump; files are renamed (`store-film.*`)
   when the film changes, so browsers do not keep the old one.

## Consequences

- The camera never truly orbits; motion is push, pull and the draw into the screen. If that is not
  enough, only the opening may be replaced with a generated video clip (option 2).
- The stills are 1344 × 768 and are upscaled, so the store is slightly soft at 1080p.
- Phones see a 16:9 film with bands; an upright 9:16 cut is the follow-up.
