# ADR 0010: Present garments as double-sided 3D cards with React Three Fiber

Date: 2026-10-15

## Status

Accepted by the owner on 2026-10-15. Supersedes the "Three.js is excluded from v0.1" line of
ADR 0002 for the garment and outfit 3D viewers only; the rest of ADR 0002 stands. ADR numbers 0006,
0007, and 0009 are on the PostgreSQL line (`feature/database-foundation`); 0008 is the Landing title
film.

## Context

The teacher named the 3D presentation as the most valuable part of the project and asked for it as
early as possible, with 2D as the fallback ([PROJECT.md](../../PROJECT.md)). About 10–20 people will
import photos of their own garments, so every uploaded garment must appear in 3D automatically.
Automatically fitting arbitrary garments onto a body (rigging, cloth deformation, clipping) is
research-level and out of scope. The demo garments already have background-removed front and back
images, and the media model reserves `front` and `back` image roles.

## Decision

- Render each garment as a **double-sided card**: the front cutout on one face, the back cutout on
  the other, with a slight horizontal curve and a small gap between faces. Rotating the card shows
  the garment's real back.
- Show the images with unlit materials and no tone mapping, so garment colors match the photos
  exactly; depth comes from the curve, the rotation, and a soft floor shadow, not from relighting.
- Use `three` and `@react-three/fiber` (pinned exact versions). Use three's own `OrbitControls`
  instead of adding `@react-three/drei`, to keep dependencies minimal.
- Load the 3D code only when a viewer is opened (`next/dynamic`, client only). Pages that do not show
  3D do not download it.
- Every 3D view has a 2D fallback: while loading, on texture failure, and when WebGL is unavailable
  the front image is shown. Reduced motion disables auto-rotation; dragging still works.
- Order: garment detail first, then the outfit (look) view, then optionally a dedicated model page.
- Viewer tuning values live in `MOTION.turntable` in `src/lib/config/motion.ts` and are documented in
  `docs/UI_TUNING.md`.

## Consequences

- Every garment with front and back images gets a true 360-degree view with no modelling work. A
  garment without a back image shows its front on both faces until one is added.
- Cards are thin: seen edge-on they read as a cutout, not a solid object. AI image-to-3D models for
  selected garments remain an optional later tier that falls back to the card.
- Three.js adds weight to the pages that open a viewer; measure the chunk size and mobile frame rate
  before the midterm.
- The motion-system boundaries of ADR 0002 still hold: the 3D viewer owns only its canvas, and GSAP or
  Motion never animate its contents.
