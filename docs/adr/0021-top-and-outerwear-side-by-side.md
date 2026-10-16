# ADR 0021: A top worn with outerwear is laid behind it, offset sideways

Date: 2026-10-16

## Status

Accepted on 2026-10-16 after the owner found the shirt hidden under the blazer. Supersedes ADR 0020
decision 1 and the inner copies of ADR 0015–0018 (`nest_inner.py` is no longer used).

## Context

The generated outerwear is a closed solid whose open front is painted lining, so nothing worn under
it can show through it. Drawn behind the blazer, the shirt was hidden except for grey slivers at its
sides; trimmed to fit, it broke into shards.

## Decisions

1. When a top or dress is worn with outerwear, both are shown whole, like a styled flat lay: the
   outerwear 14 cm to the right and 22 cm towards the viewer, the inner piece 18 cm to the left and
   22 cm away. The 44 cm depth gap is more than both garments' half depths, so they never cross
   when the outfit turns; turned to the back, their order swaps naturally.
2. Every garment uses its own model file; the `under-*` copies are deleted (10 model files).
3. The camera frames at least 1.15 m across for the wider pair.

## Consequences

- The look reads as an arranged outfit rather than worn layers; nothing is hidden or broken.
- Seen from the back, the wider piece in front covers more of the other.
