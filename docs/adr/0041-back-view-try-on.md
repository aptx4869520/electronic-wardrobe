# ADR 0041: A look can be tried on from the back

Date: 2026-10-21

## Status

Accepted by the owner on 2026-10-21 (after comparing a 3D mannequin with 2D clothing and
`<model-viewer>`: "Model 加「正面／背面」翻面 … 現在做"). Backup tag before this work:
`backup/2026-10-21-before-back-try-on-and-ar`.

## Context

Model showed a look from the front only, though members photograph each piece front and back.
A 3D mannequin turned to 45° or the side would need views of the clothes nobody photographed.

## Decisions

1. Model has Front / Back for a member's look. The back is its own try-on picture, made on request
   like the front, from each piece's back photo (its front stands in when there is none, and the
   prompt says so).
2. The back starts from the same mannequin seen from behind (`mannequin-back-image.ts`, made with
   google/nano-banana from the front picture). Every piece is put on by the image model; IDM-VTON
   is not used for the back because it only handles people facing the camera.
3. A back picture is kept under its own look key (`back|…`), so a look can have both, each reused.
   No schema change.

## Consequences

- A look's back costs one more try-on, counted like any other.
- Demo and friends' looks stay front only (their pictures are made ahead or by the owner).

## Addendum, 2026-10-21: the back is matched to the front

The first back pictures disagreed with the front (a coat shorter, trousers cuffed on one side and
straight on the other): two independent model runs each judged lengths their own way. Now the
back is dressed only once the front is finished ("Dress the front first" otherwise), and every
back step gets the finished front as a third image, with an instruction that every hem (coat,
trousers and their cuffs, sleeves) ends where it does there. Back pictures made before this are
not reused (`back2|` keys), so they are made again the new way.
