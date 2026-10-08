# Decision: Separate motion responsibilities

## Context

The first Demo should reach a premium editorial craft bar without turning every interaction into a competing effect or adding heavy libraries before their purpose is clear.

## Decision

- CSS owns hover, focus, press, and the complete static first frame.
- Motion may own product-state transitions, filter reflow, shared garment-detail geometry, and Outfit Builder layout continuity.
- GSAP may own the composed Landing hero and a small number of timeline- or scroll-dependent sequences.
- A property on one element has exactly one animation owner.
- No smooth-scroll engine is required for `v0.1`.
- Three.js is excluded from `v0.1`; visual depth will first come from composition, crop, mask, typography, and restrained parallax.

## Alternatives

- CSS only: smallest bundle, but weaker for shared layout and coordinated timelines.
- GSAP everywhere: powerful but unnecessary for routine product-state transitions.
- Motion everywhere: strong React integration but not the best fit for complex scroll choreography.
- Three.js hero: high cost without an approved spatial narrative.

## Consequences

The Demo can use more than one library only when responsibilities stay separate. Libraries are installed at the checkpoint that first needs them, not pre-emptively. Static content remains readable before animation begins; continuous motion requires an explicit pause control.

## Revisit when

- The approved Landing choreography is implemented.
- A shared-layout transition or scrubbed timeline cannot be expressed cleanly by the current owner.
- A spatial garment story provides measurable value beyond conventional media.
