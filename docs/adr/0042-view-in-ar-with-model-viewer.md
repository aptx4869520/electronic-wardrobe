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
