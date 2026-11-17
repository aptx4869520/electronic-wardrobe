# ADR 0081: Every try-on step runs on FASHN

Date: 2026-11-17

## Status

Accepted by the owner on 2026-11-17 ("都採用 FASHN 模型", then "照建議，保留去背檢查，先換模型").
Supersedes the image-model steps of ADR 0024, 0026, 0041 and 0056, IDM-VTON in ADR 0057 and the
shading of ADR 0052. Phase one: try-on. Uploads and touch-ups (phase two) are unchanged so far.

## Context

To charge for the service (ADR 0080, proposed) the try-on had to stop using models that may not be
used commercially: IDM-VTON (CC BY-NC-SA, the fallback without FASHN's key) and flux-canny-dev (the
shading of laid-on looks). The image models (nano-banana-2-lite, nano-banana-pro) also wore outerwear
like a cape (ADR 0079). Measured 2026-11-17 on FASHN's account balance (`GET /v1/credits`), one call each:
Try-On Max (balanced, 1k) with boots 2 credits, with a tote 2, Edit turning a dressed mannequin to its
back 2; all three looked right (boots on the feet, the tote in the hand, the back of the jacket and the
shirt's hem).

## Decision

1. Every garment, dress, pair of shoes, bag and worn accessory is put on by Try-On Max, one step each,
   from the light mannequin, balanced at 1k, seed 42. Shoes, dresses, bags and accessories get a short
   word on how they are worn (the bags' and accessories' places of ADR 0047, kept).
2. The back view is the finished front turned around by FASHN's Edit (one image, not the bare back
   mannequin as before).
3. The finished picture's backdrop is cut away by FASHN's Background Remove (1 credit).
4. Laying pieces on by code is only the free, unshaded preview (ADR 0054): a sized look's picture is
   FASHN's like any other. The shading model, the seeds and the fallback to the classic steps are gone,
   and so is marking a top's open front with Gemini (the preview uses the marks already kept).
5. Without FASHN's key there is no try-on (`tryOnServiceFor` returns null, as without Storage). Replicate
   is not used by try-on any more.
6. Keys: every front picture `fashn1|`, every back `back5|`. Pictures made before (`classic2|`,
   `classic3|`, `layers2|`, `dress4|`, `back4|`, unprefixed) are not reused; they stay in the database.

## Consequences

- A look costs 2 credits a piece and 1 for the cutout: a top and trousers 5 (about US$0.38), with
  outerwear and shoes 9 (about US$0.68). Shoes, bags and dresses cost about four times what the image
  model did.
- Members see "Try it on" again for looks they had pictures of; making them again spends their day's
  allowance (ADR 0039) until points replace it (ADR 0080).
- Worn accessories other than a bag (hat, scarf, belt, sunglasses, necklace, gloves) were not tried on
  FASHN.
- A sleeveless piece of outerwear no longer goes to the stronger image model (ADR 0056).
- The cutout stays on FASHN (owner, 2026-11-17), although Replicate's 851-labs/background-remover (MIT,
  commercial use allowed, about US$0.002) would cost less than its 1 credit: one provider for every step.
