# ADR 0053: The try-on mannequin is drawn from a parametric body and described by a profile

Date: 2026-10-31

## Status

Accepted by the owner on 2026-10-31: direction B, a parametric body ("B 如果可以作是否是最好的"), built
for the long term ("不需考慮時間 做最漂亮不會壞掉可以實踐的版本"), and then the fashion build, bare,
and the classic try-on moved onto it as well ("時裝體型、不穿、舊流程也換"). Extends ADR 0052 (laid-on
try-on) and changes ADR 0026's (classic try-on) starting picture and masks. Supersedes the barefoot
`base.jpg` mannequin of ADR 0022 for members' try-ons.

## Context

Every try-on started from one photo-like picture, `base.jpg`, and everything the placement knew about
the body was measured off it by hand: crotch, shoulders, chin, a drawn neck, a collar line in numbers,
masks found by brightness (white on pale grey, patchy). Phase 5 of ADR 0052 showed its limits:

- Its arms are about 14% short: wrists at 0.53 of its height (a person's are at about 0.485), finger
  tips at 0.47 (about 0.38). A coat's sleeves, placed at their true length, hid the hands entirely.
- Nothing could change: the owner wants members to set height, bust and waist later, beside the
  mannequin, and a hand-measured picture cannot follow them.

## Decision

1. **The body is Anny** (NAVER Labs; code Apache 2.0, its MakeHuman assets CC0; its SMPL-X topology
   option is non-commercial and is not used). Female, the "fashion" build (weight 0.25, muscle 0.35,
   proportions 1.0), 175 cm, chosen by the owner from four. A display mannequin's egg head and slender
   neck replace the head; the arms hang by angles solved for a mannequin's (elbow 0.63 H, wrist 0.50 H,
   finger tips about 0.40 H). Bare: no tank top or leggings.
2. **It is drawn by our own software rasteriser** (orthographic, front and back, satin finish, soft
   ambient occlusion, a light grey studio floor), so the same body always makes the same picture, with
   no GPU. `electronic-wardrobe-assets/scripts/anny_mannequin.py` draws; `mannequin_profile.py`
   measures and exports.
3. **A `MannequinProfile` is all the placement knows of a body** (`src/features/try-on/layering/
   mannequin.ts`): its id, px per cm, crown, sole, middle, crotch, shoulders, chin, neck, how far
   trousers may reach, the cross-section ratios, a collar line per column, and masks of body, arms and
   neck. Each is measured on the mesh: the arms are what the body shows past its own outline drawn
   without them (and, below the armpits, an arm in front of it); the collar line is the shoulders'
   own outline less 3 cm by the neck, 0.8 cm at the shoulder's end. `placeTop`, `placeTrousers`,
   `layLook` and `planTryOn` take a profile (the fashion one by default), so another body is another
   profile, not new code. The profile module is generated; never edited by hand.
4. **The classic try-on (ADR 0026) uses the same mannequin.** IDM-VTON found no person in the bare
   mannequin on the light floor ("list index out of range", every category, cropped or not, while
   `base.jpg` passed the same day); on a darker backdrop (grey 120) it does. So ADR 0026's steps start
   from the mannequin on that backdrop (their last step removes the background anyway). Its own
   region masks need clothes to replace (it masked one leg from the knee down), so both regions, upper
   and lower, are drawn from the profile and passed as `mask_img`. Tested with real runs: a shirt and
   trousers came out clean, hands kept. The dress prompt no longer mentions a tank top and leggings.
5. **The cache key names the mannequin** (`…|anny-fashion-1|pieces`): no picture made on `base.jpg`
   is reused, and a member's own body will make its own pictures.

## Consequences

- Sleeves now end above the hands, and the placement's numbers come from one place instead of six.
  Placement parity with the experiment holds on the new body (IoU ≥ 0.98 on the 13 pieces).
- A display mannequin's shoulders are square; this body's slope. A hanger-squared top laid on them
  floated above them until the collar line was brought down to 0.8 cm at the shoulder's end.
- The demo looks on Model (`public/tryon/`) were made offline on `base.jpg` and still show it; making
  them again costs model runs and needs the owner's go-ahead.
- The face-by-face arm labels from the rig are ragged over the shoulders; they are only used below
  the armpits.
- Next: sliders beside the mannequin (height, bust, waist) need the body drawn per member, either the
  rasteriser on the server or a smaller model fitted to Anny for the browser, and storing a member's
  sizes is a schema change to discuss first.

## Addendum (2026-10-31): a top spreads over the trousers under it

The owner circled the hem of the coat-shirt-trousers look on the new mannequin: below the long coat,
the wide pair's right leg stood out as a block with a square corner. The coat stopped at the body's
width; the containment (ADR 0052 addendum) hid the leg beside it down to its hem, and below the hem
the leg showed whole. Now a top's rows below the crotch reach at least as far as the trousers laid
under it (`placeTop`'s `under`), as a worn coat is pushed out by a wide pair. Shirts under it are not
counted: their sleeves' ghosts are the containment's job, and counting them ballooned the coat.
