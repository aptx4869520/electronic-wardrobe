# ADR 0042: "View in AR" for one piece, with a vendored <model-viewer>

Date: 2026-10-21

## Status

Accepted by the owner on 2026-10-21 ("單件衣服的「View in AR」（<model-viewer>）現在做"). Backup tag
before this work: `backup/2026-10-21-before-back-try-on-and-ar`.

## Context

`<model-viewer>` (Google, Apache-2.0; 4.4.0, updated 2026-10-09, checked on npm) shows a glTF model
and can place it in the room: WebXR, Scene Viewer (Android) and Quick Look (iOS, with USDZ made
from the model when none is given). Its npm package needs three.js 0.183.x; the app uses 0.186.1.

## Decisions

1. A piece's record has "View in AR" with the photo tools (for visitors too). It opens the piece
   alone over the page: drag to turn; on a phone, "View in your space" places it at its real size.
2. The model is the piece's relief, built in the browser as everywhere else, exported to GLB with
   three's GLTFExporter (centred, standing on the floor, at its real height in metres). Demo shoes
   and the bag use their prepared GLB.
3. `<model-viewer>`'s self-contained build (with its own three.js, about 1 MB) is vendored in
   `public/vendor/model-viewer/4.4.0/` with its licence and loaded only when AR is opened, instead
   of an npm dependency that would clash with the app's three.js.
4. AR modes are WebXR and Quick Look. Scene Viewer is left out: it fetches the model from a public
   URL, and this model exists only in the browser.

## Consequences

- Opening AR downloads a second copy of three.js once.
- Untested on a physical phone so far; Android without WebXR support shows the 3D view only.

## Addendum, 2026-10-21: AR moves to Model

On the owner's choice, "View in AR" shows a whole look instead of one piece. The model is the
dressed mannequin as a life-size relief (1.78 m, a thinner figure shape): a member's front try-on
picture and its back when made, each with a depth map made once and kept beside it
(`depth.png`); a demo look uses its prepared picture with rounded thickness. Without a back
picture the figure's back mirrors its front. The pieces' records no longer offer AR.

## Addendum, 2026-10-21: a standee for looks, reliefs for pieces

The dressed figure as a relief looked wrong (a pillow-shaped head, tube arms, a pointed hem):
thickness that grows with distance from the outline suits a flat piece of cloth, not a body.
Now a look is a life-size cut-out standee: two thin cards 6 mm apart, the front try-on picture on
one and the back picture (or the front, mirrored) on the other, cut to the figure's outline with
an alpha mask and scaled so the figure is 1.78 m tall. It does not turn on its own (it would
vanish edge-on). No depth maps are made for looks. Pieces keep their relief AR on their record.

## Addendum, 2026-10-21: no AR for looks; the picture tilts instead

The standee also disappointed, and limiting its turn (say to 35°) only helps the on-screen
preview: in AR the viewer walks around it and sees a card. With only front and back pictures there
is no honest way to show a look from the side. So Model has no AR; pieces keep theirs. Model's
picture instead tilts toward the pointer or finger by up to 15° with a shadow sliding the other way
(CSS only, `tilt-frame.tsx`), beside the Front / Back switch. The standee builder, the look AR
action and its service method were removed.

## Addendum (2026-10-22): AR removed

Owner: "取消單品的AR 因為效果還是不好". "View in AR" is gone from a piece's record, and with it the
AR module (`src/features/presentation-3d/ar/`) and the vendored model-viewer
(`public/vendor/model-viewer/`); both remain in git history (and the backup tag
`backup/2026-10-21-before-back-try-on-and-ar`) should AR be tried again. The record's actions are
now one row of round icons, each named on hover and to screen readers: save to the Wishlist (a
friend's piece), copy link, and delete as a bin (a bin, not ×: the panel's own Close sits at its
top right, and × reads as close). Delete still asks before deleting.

## Addendum (2026-11-01): the look's picture stands still

Owner: "讓MODEL不再可以滑動 而是固定的 避免有重影的問題". Model's picture (and a friend's Looks) no longer
tilts: its shadow, sliding the other way, read as a second, offset mannequin. The picture keeps the
shadow it had at rest; `tilt-frame.tsx` was removed.
