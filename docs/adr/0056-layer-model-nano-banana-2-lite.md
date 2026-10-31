# ADR 0056: Layer steps use nano-banana-2-lite; a sleeveless piece of outerwear uses nano-banana-pro

Date: 2026-11-01

## Status

Accepted by the owner on 2026-11-01 ("改用 Lite 洋裝也改用 背心改用PRO看看"), after the comparison below.
Changes ADR 0024 and 0026's image model for layer steps and the 2026-10-23 rule that a look with a dress
uses the stronger model for every step.

## Context

The layer steps put on what the laid-on try-on (ADR 0052) does not: shoes, bags and accessories after
every laid-on look, and dresses and outerwear in ADR 0026's steps. They used google/nano-banana (about
US$0.039 an image), and nano-banana-pro for every step of a look with a dress.

The owner asked whether another model would do (a repository using Qwen-Image-Edit had prompted it).
Side by side (2026-11-01), same neutral mannequin, same garment cut-outs, the site's own prompts:

| Piece | google/nano-banana | google/nano-banana-2-lite |
|---|---|---|
| Long coat, open | pure black, simplified | charcoal as photographed, buttons and dropped shoulders kept |
| Long coat, shirt collar | **added notch lapels** | shirt collar and sleeve tabs right, longer |
| Knot-button shirt | loose cut and sleeves closest | colour and knots closest, cuffs gathered, narrower |
| Print shirt | print darkened and blurred, narrowed | print clear, loose cut right |
| Waistcoat | stand collar, plain | **redesigned it with a draped lapel** |
| Column dress | hem shortened to mid-calf | mermaid hem and full length right |
| Boots | right | right |
| Tote | hung in front of the legs | beside the leg, as asked |

Lite was closer in 5 of 8, worse in 2, even in 1; about 8 s an image against 11 s, about US$0.034
against 0.039 (Google's rates as reported by third parties; Replicate's not confirmed). Its failure is
redesigning a piece now and then; nano-banana's is simplifying it to a common one. Qwen-Image-Edit-Plus
was tried first and dropped: it added a striped top under the coat and turned black navy. On the
waistcoat, nano-banana-pro (about 21 s) was the closest of all: open stand collar, creased fabric,
offset buttons, welt pockets, pointed hem.

## Decision

1. `LAYER_MODEL` is `google/nano-banana-2-lite`, for every layer step, dresses included: a look with a
   dress no longer uses the stronger model throughout (Lite kept the mermaid hem and length).
2. A piece of outerwear whose kind is sleeveless (a waistcoat) is put on by `google/nano-banana-pro`
   (`strong` on its step only).
3. Looks with a dress are keyed `dress4|`, so pictures made with nano-banana-pro are not reused.

## Consequences

- Shoes, bags and accessories on every laid-on look come from Lite.
- Eight pieces is a small sample; Lite's redesigning is to watch for, especially on unusual cuts.
- A waistcoat filed under tops is still dressed by IDM-VTON in ADR 0026's steps, and laid on by code
  in a laid-on look; the stronger model only reaches one filed under outerwear.
