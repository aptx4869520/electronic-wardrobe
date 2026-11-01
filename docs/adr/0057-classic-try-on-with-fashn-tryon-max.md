# ADR 0057: The classic try-on's tops and bottoms are put on by FASHN Try-On Max instead of IDM-VTON

Date: 2026-11-01

## Status

Accepted by the owner on 2026-11-01: option C ("好 做C"), then balanced mode, IDM-VTON kept without a
key, and laid-on looks that fell back not redrawn ("好 照建議"). Only IDM-VTON is replaced; the layer steps
stay with nano-banana-2-lite (ADR 0056). Changes ADR 0026's model for tops and bottoms.

## Context

ADR 0026's steps (the classic try-on, also the fallback of a laid-on look, ADR 0052) put tops and
bottoms on with IDM-VTON (`cuuupid/idm-vton`, CC BY-NC-SA 4.0): fine for coursework, not for a
commercial service. It also needs a darker backdrop and masks drawn from the profile to find the
mannequin at all (ADR 0053).

FASHN's API was tried on the neutral mannequin (2026-11-01):

- `tryon-v1.6` (a classic try-on model: finds the person, cuts out the clothing region, repaints it)
  turned the faceless mannequin sideways and gave it human hands. Not usable.
- `tryon-max` (released 2026-01, takes a prompt) kept the mannequin unchanged: its head differs from
  the input by 0.9–1.6 grey levels on average (balanced) against 1.9–5.3 for nano-banana-2-lite. On
  eight pieces it was closest in five and even in three: a closed coat stayed closed (Lite opened it),
  loose cuts stayed loose (Lite narrowed them). Its weakness is fabric: balanced made a waistcoat
  leather-like and a crepe dress satin.
- About 26–34 s an image (balanced, 1k) against 8 s; 2 credits, about US$0.15, against US$0.02.

FASHN's terms (2026-08-07) allow commercial use of outputs, assign them to the customer, do not use
inputs for training, and allow a service that processes its own users' requests; keys must stay out
of client code.

## Decision

1. A `dress` step (a top or bottoms, ADR 0026) is put on by `tryon-max`, `generation_mode`
   `balanced`, `resolution` `1k`, prompt "try on the garment to the mannequin", one garment a step,
   from the light front mannequin (no darker backdrop, no masks). Its head is not pasted back as after
   IDM-VTON: FASHN keeps it, and a figure moved by a few pixels would show a doubled neck.
2. FASHN is called through the same start / check / download shape as Replicate's predictions; its
   prediction ids are kept with a `fashn:` prefix, so a look in progress is checked with the right
   service. Outputs not on Replicate's hosts are fetched without Replicate's token
   (`src/lib/server/media/fashn-predictions.ts`).
3. Without `FASHN_API_KEY` the step uses IDM-VTON as before (local work, tests, a key not yet set).
4. Classic looks dressed by FASHN are keyed `classic2|`; those dressed by IDM-VTON keep their keys, so
   neither is shown for the other. A laid-on look that fell back to ADR 0026's steps keeps its key
   (`layers2|`); it is redrawn only when its pieces or body change.

## Consequences

- A classic look takes about 30 s more a step and costs about US$0.13 more a step.
- The site needs `FASHN_API_KEY` on Vercel (Preview and Production), added by the owner.
- **The site is not commercial-ready by this alone**: the laid-on try-on's shading uses
  `flux-canny-dev` (FLUX.1 [dev] non-commercial licence, ADR 0052).
- Eight pieces and one run each is a small sample. Trousers were tested by the owner, then on
  2026-11-01 wide trousers and a poplin shirt were put on in turn through the site's own code with the
  real API (about 30 s a step): the mannequin, its head and the trousers' pleats kept, the shirt over
  the trousers. One status check timed out on the network; the site retries such a check on the next
  poll.
