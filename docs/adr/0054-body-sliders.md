# ADR 0054: Four body sliders beside the mannequin, from a linear model of the Anny body

Date: 2026-10-31

## Status

Accepted by the owner on 2026-10-31: sliders beside the mannequin rather than a body kept as a
member's default ("不要預設 而是在模型旁用拉桿調整"); four of them, height, bust, waist and hips
("四支就好"); dragging previews, Apply makes the shaded picture; approach B ("照你建議 做B"). Builds on
ADR 0053 (the mannequin is a profile measured off the Anny body).

## Context

ADR 0053 draws one body offline, in Python with PyTorch, which the website's servers cannot run. A
slider needs any body in the range, at once, in the browser and on the server.

Measured on the fashion build (2026-10-31, `scratchpad` experiments, recorded here):

- Anny's `measure-bust-circ-incr`, `measure-waist-circ-incr` and `measure-hips-circ-incr` move the
  final mannequin (posed, egg head, neck and crotch evened) almost exactly additively: all three
  changed together differ from the sum of each alone by at most 0.17 px at 5.2 px/cm.
- Each is linear on either side of zero, with a kink at zero; with knots every 0.5 the mesh in between
  is within 2.6 px (about 0.5 cm).
- The `height` phenotype is not linear (13 px off at the middle of 155–195 cm) and changes which faces
  the neck cut keeps.
- Base girths, measured as a tape would (the convex hull of the torso's cross-section): bust 80.4,
  waist 69.3, hips 94.7 cm. Pushed past ±1, the waist stays natural to ±2 (51–88 cm); hips past +1.5
  and bust past +1.3 bulge unnaturally.

## Decision

1. **Height is a uniform scale** of the 175 cm body, 150–185 cm, as display mannequins are graded:
   exact, no model error, arms keep their proportions. The frame stays 5.2 px/cm with the soles at y
   975, so a taller mannequin is taller in the picture (185 cm puts the crown at y 13).
2. **Bust, waist and hips are a linear model**: the base mesh plus, per slider, a piecewise-linear
   displacement (knots every 0.5 of Anny's parameter), compressed per slider to a few basis vectors.
   Exported once by `electronic-wardrobe-assets/scripts/body_basis.py` into one binary file the
   browser and the server both read. Sliders are in centimetres at the body's height; their girth is
   turned into Anny's parameter through the measured table. Ranges at 175 cm: bust 70–100, waist
   55–88, hips 85–115 cm (scaled with height).
3. **One TypeScript rasteriser** (a port of `anny_mannequin.py`'s `draw`) draws the mannequin from the
   model: in the browser, live while dragging; on the server, at full size, with the masks and
   landmarks of ADR 0053's profile measured the same way (`mannequin_profile.py`'s `measure`). Python
   keeps the reference renders it is checked against.
4. **Preview, then Apply.** Dragging redraws the bare mannequin in the browser. Letting go asks the
   server for the look laid flat on that body (no model, a second or two). Apply makes the shaded
   picture: a new try-on, about a minute, counted like any other.
5. **Nothing is stored about the member's body.** The body is part of the try-on's key
   (`anny-fashion-1~h160-b85-w70-h95`, rounded to whole centimetres), so each body has its own kept
   picture, and the chosen values live in the page's address, not in the database. The default body
   keeps today's key, so no picture is made again.

## Consequences

- No schema change, no new service, no PyTorch on the server; the browser downloads the body model
  (about 1 MB, once, cached) only when the sliders are opened.
- The model is only as good as Anny's linearity: within ranges, under 0.5 cm; beyond them it is not
  offered.
- Every Apply on a new body costs a shading run; the daily limits apply as before.
- Each new body's mannequin pictures (front, back, the classic backdrop) and masks are drawn on the
  server when needed (about a second each) rather than kept.

## Addendum (2026-10-31): built and checked

- Python's `body_basis.py export` wrote `public/body/anny-fashion-1.bin` (1.25 MB): bust needs five
  basis vectors, waist and hips two each. Against Anny itself, ten random bodies in range were within
  4 px (under 1 cm); asked girths are reached within 0.1 cm once the table's guess is measured and
  corrected (three rounds), except where a body cannot be so (a small bust on a large waist).
- TypeScript (`src/features/try-on/body/`) draws and measures the two reference bodies as Python does:
  every landmark within 1 px, masks' IoU 0.97–0.995, pictures within 1.5/255 on average; about a
  second per body on the server.
- While a slider moves, the browser draws the bare mannequin at half size from the table's guess (no
  correction); once let go it corrects, shows what the body reaches ("reaches 76") and asks the server
  for the look laid flat. **Apply takes what the body measures**, not what was asked past its reach,
  so one body is one picture and the address names a body that exists.
- Tried in the browser with the real models (local, 2026-10-31): a 160 cm body wore the 141 cm coat
  nearly to the floor and its 66 cm sleeves over the hands, the V open over the shirt.

## Addendum (2026-10-31): the preview is drawn by three.js, and cut out

The owner found the first preview jagged and low in resolution (the CPU drawing at half size, one
sample a pixel, enlarged by the browser) and the grey box around it odd beside the finished,
cut-out pictures. Chosen by the owner ("改用 three.js"): the browser's preview is a three.js mesh
(already a dependency, for Compose's 360° view), moved on the CPU from the sliders' model and lit to
the server drawing's brightness (no tone mapping), antialiased, on nothing. The server's flat preview is
cut out too: the mannequin's outline and the laid pieces, as a WebP with transparency. The server's own
drawing (the try-on's mannequin, masks and landmarks) is unchanged: it needs exactness, not the GPU.

Next, chosen by the owner the same day ("女／男切換"): a male mannequin beside the female one, both
made into stylised display mannequins (smooth chests, no bulges in range) with Blender, a switch on the
panel. To be its own record once the shapes are approved.
