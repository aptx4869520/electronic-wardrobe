# ADR 0055: One neutral mannequin, its chest flat; the shoulders replace the bust slider

Date: 2026-10-31

## Status

Accepted by the owner on 2026-10-31. A female/male switch was chosen first ("女／男切換"), then, asked
whether the chest means anything to this try-on, the owner chose one neutral mannequin instead
("修正 平坦胸部的中性人台"), with the proportions of their reference figures ("中性人台可以在初始符合這樣的
人體比例 只是沒有胸部 可以直接不隆起"). Supersedes ADR 0053's fashion build (`anny-fashion-1`) and ADR
0054's bust slider.

## Context

The owner found the sliders' bodies plain in their range, a bust slider tied to a female body odd, and
asked whether the chest matters to the try-on. It barely does:

- A piece's size comes from its own measurements; the mannequin only sets where it goes (shoulders,
  crotch, middle, neck, the collar line) and pushes it out where the body is wider than it.
- The picture is from the front. A chest stands forward, in depth, which a front picture does not
  show; the outline at the chest hardly widens with it, and cloth tension is not simulated.
- What does change a picture: height (sleeves against arms, hems against legs), shoulder width (where
  the shoulder seam falls: fitted or dropped), waist and hips (the outline's width at the trousers and
  hems).

## Decision

1. **One mannequin, `anny-neutral-1`**, defined in `electronic-wardrobe-assets/scripts/mannequins.py`:
   Anny's female fashion build given the reference's proportions (narrow shoulders, a drawn-in waist,
   long legs and neck, slim thighs, a flat stomach), scaled back to 175 cm, its surface made a display
   mannequin's (Taubin smoothing, hands and feet kept), its chest flat: plain Laplacian smoothing there,
   then the chest's depth fitted by a smooth polynomial surface (Anny's dense areolas otherwise left
   bumps a millimetre high that the satin's highlight showed as points). No gender switch.
2. **The sliders are height, shoulders, waist and hips.** Shoulders use Anny's
   `measure-shoulder-dist`; a shoulder width is the shoulder joints apart plus 10 cm, a tape's run
   across the back from point to point (calibrated: the mannequin reads 38 cm, a slim 175 cm figure's;
   cut across the torso the shoulder points are counted with the arms and it read 24 cm). Ranges at
   175 cm: shoulders 35–44, waist 54–76, hips 86–112 cm (past them the waist swells at the navel and
   the hips at the thigh). A slider's change is added to the base shape, not put in its place.
3. **Each slider's change is spread over the surface** (Laplacian diffusion of the displacement) so no
   single target bulges. The model rebuilds Anny within 1.6 px on ten random bodies; asked
   measurements are reached within 0.1 cm.
4. **Generated per mannequin**: `src/features/try-on/mannequins/anny-neutral-1.ts` (profile, masks)
   and `anny-neutral-1-images.ts` (front, back, classic backdrop, region masks), replacing
   `layering/mannequin-profile.ts`, `server/mannequin-image.ts` and `server/mannequin-back-image.ts`;
   `public/body/anny-neutral-1.bin` and `body/body-defaults.ts` for the sliders. The shoulder tape and
   the waist and hips bands are in the model file, read by the TypeScript.

## Consequences

- Every picture made on `anny-fashion-1` is made again on request (keys name the mannequin).
- Waist stays under 76 cm at 175 cm: a fuller figure needs Anny's weight phenotype as well, not tried.
- A member who wants to see a female or male figure does not get one; what they get is their sizes.

## Addendum (2026-11-01): resculpted slender and neutral, `anny-neutral-2`

The owner asked for odd shading and dents to go and for a more neutral, slender figure, not one with
large hips, after their references (neutral display mannequins). Now:

- Anny's gender 0.6 (between female and male), the waist hardly drawn in (−0.4), hips and pelvis
  narrower (−0.3, −0.2), the seat small (`buttocks-volume` −1), slim thighs, long legs and neck,
  shoulders a little wider (+0.2). Base: shoulders 39.7, waist 61.9, hips 80.6 cm.
- Smoothing: Taubin over the whole body (30 rounds, hands and feet kept), Taubin again over the back
  from the seat to the shoulder blades (the spine's groove and the fold over the seat read as bands of
  shade), and the torso's front, waist to collarbones, laid on one smooth surface fitted to its lower
  envelope (points more than 3 mm in front of the fit are left out and it is fitted again, so it lies
  on the ribcage, not the breasts). Arms are kept out of both: eased in, the surface pulled their
  inner sides onto it.
- Tried and dropped: plain Laplacian smoothing to flatten chest, abdomen and back. It lets bumps go
  but shrinks what it covers: the waist went from 66 to 51 cm and the chest under the waist; two
  regions flattened apart met in a crease across the waist.
- Ranges at 175 cm: shoulders 37–46, waist 58–81, hips 75–97 cm. The model rebuilds Anny within
  0.44 px on ten random bodies.
- A faint line stays across the back at the top of the seat: the seat's own contour, not smoothed away.
