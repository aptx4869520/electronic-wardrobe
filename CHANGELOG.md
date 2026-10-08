# Changelog

All notable project changes are recorded here.

## Unreleased

### Fixed

- Isolated production build output from the running development preview so validation builds cannot invalidate live CSS chunks.
- Restored Next.js native CSS Modules handling; the previous catch-all Turbopack loader emitted styles but removed every component class mapping from rendered HTML.
- Removed the homepage navigation rule and solid Hero bottom strip so the lead image fills the entire first viewport.
- Removed the homepage Hero index copy and counts, leaving one elongated semi-transparent archive arrow aligned to the right.
- Reduced the homepage archive arrow to half length and lowered its resting opacity.

### Added

- Initial Next.js project foundation.
- Architecture, roadmap, development, state, and handoff documentation.
- Centralized UI tokens, motion configuration, and feature flags.
- CI checks for lint, typecheck, and build.
- User, garment, and outfit domain contracts.
- Deterministic mock records with repository adapters and integrity validation.
- Awwwards craft bar and explicit CSS, Motion, GSAP, and Three.js boundaries.
- Editorial Landing route, shared semantic App Shell, and repository-backed content.
- Original monochrome wardrobe Hero asset with recorded provenance.
- Bounded GSAP Hero choreography with cleanup and reduced-motion behavior.
- Ten original, locally served garment images with recorded provenance.
- Repository-backed Closet route with shareable category filters and responsive editorial grid.
- Motion-powered filter indicator and layout reflow with reduced-motion handling.
- Original spatial boutique Hero with wood, stone, concrete, greenery, and a full-viewport editorial composition.
- Local `archive/closet-v1` branch preserving the first Closet layout before the interaction redesign.
- Persistent vertical Closet category rail retaining existing labels, counts, typography, and URL filters.
- Motion-powered Circle and Grid views with wheel, drag, keyboard, and button navigation.
- Glass-material view switcher with shared-thumb spring motion and accessible pressed states.
- Borderless Closet refinement with a narrower category index, compact central orbit, denser Grid, hidden page footer, and bubble-style view motion.
- Site-wide button and link focus treatment that avoids rectangular frames while retaining visible keyboard feedback.
