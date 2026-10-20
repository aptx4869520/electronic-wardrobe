# ADR 0036: Cutouts lose hooks and specks without waiting for a model

Date: 2026-10-19

## Status

Accepted by the owner on 2026-10-19 (cloud test: hanger still visible in 2D, front and back photos
of one coat offset, slow uploads, a form that kept the last piece, an awkward "Hide from friends").

## Context

The hanger mask model (ADR 0011 addendum) boots cold in 30–80 s but is given 25 s, so on a cold
upload only the background removal applies and the hook stays. The cutout is then cropped to every
opaque pixel, so a hook or a mark on the wall widens the crop: the piece sits smaller and off-centre,
differently on its front and back photos.

## Decisions

1. After background removal, pieces that hang (tops, outerwear, dresses, bottoms) lose their top
   rows while those are thin (under 7 % of the widest row, parts within 12 % of it, at most the top
   quarter): the hook. Two straps far apart are kept. Shoes and bags are not trimmed.
2. Then every separate blob smaller than 8 % of the largest is cleared (wall marks, dust, a loose
   hook tip); a pair of shoes keeps both. The crop and centring follow, so front and back line up.
3. The mask model still runs and is used when it answers in time.
4. Front and back photos are uploaded and processed side by side; the form empties itself after a
   successful add, since pages stay mounted when hidden (cacheComponents).
5. "Hide from friends" becomes a row of the record ("Friends", a switch reading "Can see it" or
   "Hidden") instead of a checkbox above the delete button.

## Consequences

- Pieces added before this keep their hook until their photos are replaced.
- Side-by-side processing sends up to four predictions at once; with a Replicate balance under
  US$5 these are throttled and retried, so keep the balance above it.

## Addendum, 2026-10-20

A blazer uploaded after this still showed its hook: the hook's curled top measured about 9 % of
the piece's width, over the 7 % limit, so nothing was trimmed. The limits are now 12 % width,
14 % span and the top 15 % of the height (was 25 %), with a test for a curled hook.

A dot still floated above pieces in 360°: a leftover speck was tied to the piece by a faint fringe,
so it was kept, while the relief sees only solid pixels. Specks are now found among solid pixels
(their fringe goes with them), and the relief also drops grid islands under 5 % of the piece, which
cleans pieces uploaded before this without a new upload.
