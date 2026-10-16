# ADR 0017: Visitors resize garments; trousers are trimmed under outerwear

Date: 2026-10-16

## Status

Accepted by the owner on 2026-10-16. Adds to ADR 0016; the dressing layers and photo surfaces stay.

## Context

On the Preview the coat looked broken: wide trousers poked through its lower half, and its sides
were blotchy where the photo was stretched over faces turned sideways. The owner also found the
outfit too high in the frame and asked for a way to resize each piece to settle collisions, with
the larger piece covering the smaller by default.

## Decisions

1. Each worn piece gets a Size slider in the wardrobe list, 80–120 % in steps of 5. A piece grows
   from its top edge (collar, waistband, bag handles); shoes grow from the floor. Sizes other than
   100 % are kept in the URL (`&size=garment_id:110`) and cleared with the look.
2. The default cover rule stays the dressing order (shoes, bottoms, tops and dress, outerwear, bag),
   not the larger area: wide trousers have a larger area than a blazer, yet the blazer covers their
   waistband. Resizing lets the visitor make an outer piece larger where shapes still clash.
3. Trousers also get trimmed copies under each outer garment. They keep both legs (an open coat
   shows them) and are left whole in the lowest 15 cm of the outer garment, where its uneven hem
   made trimming open gaps; the dressing layers cover small poke-throughs there.
4. The sides of the coat and both trousers take the fabric's typical colour from the photo instead
   of a stretched photo.
5. The camera frames the outfit from the floor to the collar (target 0.68 m, distance 3.7 m), so it
   sits centred with little space above it.

## Consequences

- 20 model files (10 garments, 10 trimmed copies), about 10 MB.
- A trimmed copy is cut against the outer garment at 100 %; enlarging an inner piece can make it poke
  through again, which the visitor can undo with the same slider.
- Sizes are a viewing aid, not a fit prediction; they are not stored on the account.
