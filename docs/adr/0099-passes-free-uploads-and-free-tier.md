# ADR 0099: Three prepaid passes, free uploads, and a wider free tier

Date: 2026-11-22

## Status

Accepted by the owner on 2026-11-22, after proposals 0003 (monthly allowance), 0004 (pass tiers),
`free-features-inventory.md` and `free-photo-cleanup.md`:
"先做「預付月票」版"; "分3個等級 ... 包月要比點數划算一點"; "有年繳 可更划算"; "199做第一級 依然分3級";
"停止" (the free top-up while a pass lasts); "降到30點" (sign-up points); "還沒人買 無所謂 可以直接改";
"照你的建議 依資料分層"; "同意免費版用現在的去背"; "都可以開始做".
Amends ADR 0082 and ADR 0084 (plan points and prices); keeps ADR 0084's prepaid payment.

## Context

New members met a paywall in their first week: each uploaded photo cost 3 points (a FASHN packshot, 2,
plus its cutout, 1), so the 60 sign-up points covered about 20 photos. The owner wants the record keeping
free and the paid part to be what costs money per use: generated pictures.

## Decision

1. **Three prepaid passes** (ADR 0084's one-time payment, never charged again), each a month or a year
   (a year costs ten months). A pass's points are its monthly allowance:

   | Pass | Month | Year | Points each month |
   |---|---|---|---|
   | Standard | NT$199 | NT$1,990 | 42 |
   | Plus | NT$399 | NT$3,990 | 86 |
   | Pro | NT$799 | NT$7,990 | 180 |

   Each costs less per point than the cheapest point pack (NT$5.50) and keeps a gross margin of about
   40% even when every point is used (one point ≈ NT$2.47 of FASHN cost, 2026-11-19 rate).
   Values live in `PASSES` (`src/features/credits/pricing.ts`).
2. **The allowance resets, it does not pile up**: once each month of a pass, plan points are filled up to
   that pass's allowance (cap = allowance). The pass page shows it as "% used this month"; bought points
   are shown apart and are spent only after the allowance.
3. While a pass lasts there is no free monthly top-up (already so: ADR 0082 grants one or the other).
   Sign-up points drop from 60 to 30. The old Monthly/Yearly plans are the Standard pass (no one has
   bought one, so they change in place).
4. **Uploads are free** (still limited per day): a photo is cut out (Replicate), cleaned of hangers and
   given depth as before, but not redrawn. Redrawing it as a packshot is a paid touch-up, now 3 points
   (FASHN Packshot 2 + Background Remove 1).
5. **The closet's views follow the data, not payment**: a text list shows every piece (with or without a
   photo); Grid and Cloud show pieces with a photo. Payment is for making pictures, never for seeing.
6. Free features to build: pieces without a photo (done), one piece marked worn today, a list of pieces
   not worn lately, purchase date, packing lists, the member's own wishlist, and a tidy layer for free
   photos (one frame, a neutral ground, a hint when a photo is dark or blurred).

## Consequences

- Migration: `payments.product` and `subscriptions.plan` accept the Plus and Pro products. Purchase date,
  packing lists and the own wishlist need their own migrations, each applied to the cloud only after the
  owner approves it.
- A member's first pictures no longer come out as packshots unless they ask for one; try-on works from the
  cutout.
- Prices can be tuned in `PASSES` and `POINT_COST`; the Guide reads them.
