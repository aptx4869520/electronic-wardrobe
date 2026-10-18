# ADR 0029: The home page walks through an opened wardrobe instead of two text sections

Date: 2026-10-17

## Status

Accepted by the owner on 2026-10-17 ("A 捲動取代"). Replaces the home page's "archive" and
"compose" text sections; the closing black call to action was then removed too (the wardrobe ends
on a link to the Closet). The hero and the title film stay.

## Context

Below the film the home page described the product in two text sections. The owner wanted the
rest of the page to show it instead: a full-screen wardrobe that opens, with garments hanging on
a rail that can be seen in 3D.

## Decisions

1. One tall section (520 svh; 460 on phones) with a pinned full-screen stage. Its scroll progress
   (motion's `useScroll`) drives everything: two door panels slide apart by 22 %, the rail of the
   seven demo clothing pieces then slides past until 90 %, and a link to the Closet appears at the end.
2. The garments are the same browser-built reliefs as Compose (ADR 0025, 0028), hung in one three.js
   canvas on simple wire hangers (a hook, a short neck and a straight bar), the garment hanging below
   the bar. A full hanger with shoulders was tried and poked through the reliefs as they turned.
   The hook lies across the rail, its inside resting on it, and stays still; only the neck, bar and
   garment swivel under it (up to about 46° away from the centre), so no hook ever cuts the rail.
   The only words are "Open the wardrobe." Each turns away as it leaves the centre and sways gently.
3. Three.js loads only when the section is within a screen of view; the reliefs share Compose's cache.
4. The camera pulls back on narrow screens to keep about 1.7 hangers in view.

## Consequences

- The home page shows the product's 3D directly; it no longer lists the piece count or a saved look.
- Building seven reliefs takes a moment on the main thread as the section approaches.
- As agreed with the owner, there is no reduced-motion variant.
