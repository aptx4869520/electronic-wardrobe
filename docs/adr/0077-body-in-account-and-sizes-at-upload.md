# ADR 0077: The member's body is kept in their account; sizes can be given at upload

Date: 2026-11-14

## Status

Accepted by the owner on 2026-11-14 ("照建議做 套用自動存 朋友打開時看到預設人台"). Amends ADR 0054
(body sliders: the body lived only in the address) and ADR 0052 (sizes only on the piece's record).

## Context

The body the Model sliders set was kept only as `?body=` in the address: opening Model any other way
showed the default mannequin, and a copied link carried the member's measurements. A piece's flat
sizes, which let the try-on lay tops and trousers on by code at their real size (ADR 0052), could
only be added afterwards on the piece's record.

## Decisions

1. **Body in the account.** `workspaces.body` (jsonb, an object or null; migration
   20261114090000) holds the member's applied body: height, shoulders, chest, waist, hips and an
   optional template. The app checks it with `readBody`; a value it no longer accepts reads as the
   default. Null is the default mannequin.
2. **Saved on Apply.** Applying the sliders saves the body at once (`saveMemberBody`, the workspace
   from the verified session only). If saving fails the body is still used for this visit and a
   short notice says it was not saved.
3. **Model opens on the saved body.** `/model` reads it on the server. An old address with `?body=`
   is still read when nothing is saved; the body is no longer written to the address.
4. **Friends see the default mannequin.** Friends' views already pick the default body's pictures
   (`keptTryOnPictures` plans with no body) and never read `workspaces.body`. A look tried on only on
   the member's own body shows no picture to friends until a default-body picture exists.
5. **Sizes at upload.** The new-piece form has a closed "Add sizes" section for tops, outerwear,
   vests and trousers (the kinds of ADR 0052), with the same fields and checks as the record. Empty
   is fine; `createGarment` checks them against the kind and saves them with the piece.

## Consequences

- The migration must be applied to the cloud database before the deploy; without it reading falls
  back to the default and saving shows the notice.
- Body measurements are personal data: only the member's own session reads or writes them.
