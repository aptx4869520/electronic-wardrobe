# ADR 0024: Outerwear in the try-on pictures is layered by an instruction-following image model

Date: 2026-10-16

## Status

Accepted by the owner on 2026-10-16 ("外套嘗試別的服務"). Supersedes the outerwear exclusion in ADR 0022.

## Context

IDM-VTON replaces the upper-body garment instead of layering a new one over it: the blazer came out
as a jumpsuit-like top with no shirt underneath, and a long coat tried as a dress repainted the
trousers. Services with a dedicated outerwear category (Perfect Corp v4, BFL FLUX VTO) need new
accounts. Google's Nano Banana (`google/nano-banana`) runs on the existing Replicate account.

## Decisions

1. The outerwear step of `tryon.py` asks Nano Banana, with the current look and the garment photo as
   inputs, to put the garment on worn open over the current outfit and keep everything else
   identical (about US$0.04 a picture). Bottoms, tops and dresses stay with IDM-VTON.
2. Every combination including outerwear is generated (30 pictures in all) and published; the page
   no longer says outerwear is 3D-only.

## Consequences

- A blazer or coat is shown worn open over the top, with the right length.
- The image model may slightly redraw what is underneath (a slimmer shirt or knit) and is not
  deterministic; pictures are checked by eye before publishing.
- Nano Banana's terms (Google, via Replicate) apply to the generated pictures; fine for coursework.
