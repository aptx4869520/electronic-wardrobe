# ADR 0013: Sway-and-flip 3D, and no reduced-motion variants

Date: 2026-10-15

## Status

Accepted by the owner on 2026-10-15. Amends ADR 0010 (rotation model only) and ADR 0002 (motion
boundaries: reduced-motion variants).

## Context

ADR 0010 presents each garment as a double-sided card. With a free 360° orbit, a flat card turned
edge-on shows only a thin sliver, which the owner found unattractive in the first preview. Separately,
every animation had a reduced-motion variant (skipped, instant, or no autoplay); the owner does not
want those.

## Decisions

1. The 3D garment and look views no longer orbit freely. The model sways about ±35° around the side
   facing the viewer; dragging past a quarter turn, or tapping, flips it to the other side. Rest
   positions are only front-on or back-on. Zoom stays. Rules live in
   `src/features/presentation-3d/sway-motion.ts` (tested); tuning in `MOTION.turntable`.
2. Animations play as designed regardless of `prefers-reduced-motion`. New work must not add
   reduced-motion checks unless the owner asks (also recorded in `~/.codex/AGENTS.md`).

## Options considered for the edge-on problem

| | Effect | Cost |
|---|---|---|
| A. Sway and flip (chosen) | Never rests edge-on | About half a day |
| B. Extruded card with thickness | Edge shows a garment-shaped slab | About a day |
| C. AI image-to-3D model | Real 3D | US$0.05–0.2 per item, minutes per job; final-term candidate |

## Consequences

- Visitors sensitive to motion see the same animation as everyone else; this was an explicit
  owner trade-off.
- If the owner is unsatisfied with A, revisit B or C.
