# ADR 0012: Remove hangers with a text-prompted garment mask

Date: 2026-10-15

## Status

Accepted by the user on 2026-10-15 ("A+B"). Extends ADR 0011; does not replace it.

## Context

Members photograph clothes on hangers and trouser clips. Background removal (ADR 0011) keeps
everything in front of the wall, so hangers, hooks, and clips stay in the cutout and spoil the
closet and the 3D cards.

## Options

| | Effect | Cost |
|---|---|---|
| A. Photo guidance (lay flat when possible) | Best result when followed; no cost | Cannot enforce |
| B. Text-prompted garment mask intersected with the cutout | Removes hooks, bars, and clips automatically | +US$0.0016 and a second model per photo; a clip over the fabric leaves a small gap |
| C. Manual trim tool | Full control | 1–2 days of UI work before the midterm |

## Decision

A and B together.

- The upload screen explains how to photograph a piece: lay flat if possible, whole piece in frame,
  contrasting plain background, soft daylight, one piece per photo.
- Finalize runs `schananas/grounded_sam` (MIT wrapper of Grounding DINO and Segment Anything,
  pinned `ee871c19…`) in parallel with background removal. The prompt depends on the garment
  category; the negative prompt is "hanger, clip, hook, wire". The cutout keeps only pixels inside
  the garment mask.
- Guard: a mask that would erase more than half of the cutout is ignored. Any masker failure keeps
  the plain cutout; the upload never fails because of this step. `processor_version` records
  `remover+masker` only when the mask was applied.
- Cold starts: the model is rarely used and was observed to queue 30–83 s after idle. Its budget is
  25 s, and opening `/closet/new` sends a tiny warm-up prediction (at most once per 3 minutes per
  server instance, about US$0.001).

## Evidence (2026-10-15)

Two hanging-skirt photos: the hook, bar, and clips were removed; the clip over the waistband left a
small notch. In the browser, the back photo was masked; the front photo's mask arrived after the
45 s budget then in force because the model was cold, so the plain cutout was kept as designed.

## Consequences

- A second paid dependency on Replicate; both are behind adapters.
- Light garments, tops on shoulder hangers, and knitwear are not yet verified.
- If the gap left by clips proves unacceptable, option C remains the follow-up.
