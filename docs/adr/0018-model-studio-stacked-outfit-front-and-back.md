# ADR 0018: Model studio stacks the outfit and shows only its front and back

Date: 2026-10-16

## Status

Accepted by the owner on 2026-10-16 ("直排分層"). Supersedes the 360° orbit of ADR 0014 and the
trimmed trousers of ADR 0017; the dressing layers, trimmed tops and Size sliders stay.

## Context

On the Preview the trousers looked like they hung below the blazer: TRELLIS made the blazer a
closed solid whose open front is a painted lining, so nothing worn under it can show through.
Turned to the side, every garment broke up: the generator only saw front and back photos, and the
sides are its guesses joined to the photos. The owner chose to keep the dressing order top to
bottom but give each layer space, limit turning to about ±35°, and add a way to see the back.

## Decisions

1. The outfit is stacked from the floor: shoes, then bottoms with the bag beside them, then the
   upper body (top, dress, outerwear). A group is lifted only as far as it needs to clear the one
   below by 6 cm, measured from each garment's loaded and resized bounds (`stackOutfit`).
2. The camera frames the stack's full height and only zooms. The outfit turns like the wardrobe's
   cards (`sway-motion.ts`): an idle sway, a drag limited to ±35° (`limitDrag`), and a tap or the
   Show back / Show front button to turn to the other side (`flipSway`).
3. Outerwear and tops still share the upper body. The top keeps its copy trimmed to the outer
   garment rather than being moved in front of or behind it: shifted, it would cross the outer
   garment's back panel and show through when turned to the back.
4. Bottoms no longer need trimmed copies (16 model files, about 8 MB).

## Consequences

- The Model page reads as a styled outfit rather than a worn one; nothing crosses, and both faces
  the visitor can reach are photos.
- A long coat makes the stack tall, so every piece is shown smaller.
- The inside of an open blazer or coat stays the generated lining; a top shows only at the collar.
