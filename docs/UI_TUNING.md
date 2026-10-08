# UI Tuning

Visual values are centralized so small adjustments do not require searching through components.

| Effect | Variable | Default | Location | Suggested range |
| --- | --- | --- | --- | --- |
| Page background | `--color-canvas` | `#f3f3ef` | `src/app/globals.css` | Light neutral with readable contrast |
| Primary ink | `--color-ink` | `#11110f` | `src/app/globals.css` | Near-black |
| Accent | `--color-accent` | `#d8ff3e` | `src/app/globals.css` | High-contrast accent |
| Keyboard focus | `--color-focus` | `#335cff` | `src/app/globals.css` | Must contrast with canvas and ink |
| Grid line | `--color-line` | `#cbc9c1` | `src/app/globals.css` | Subtle against canvas |
| Layout maximum | `--layout-max` | `1440px` | `src/app/globals.css` | `1200px–1600px` |
| Small corner | `--radius-sm` | `2px` | `src/app/globals.css` | `0–8px` |
| State motion | `MOTION.duration.state` | `0.26` seconds | `src/lib/config/motion.ts` | `0.18–0.32` |
| Hero sequence | `MOTION.duration.hero` | `1` second | `src/lib/config/motion.ts` | `0.8–1.6` |
| Card stagger | `MOTION.stagger.cards` | `0.065` seconds | `src/lib/config/motion.ts` | `0.04–0.09` |
| Section rise | `MOTION.distance.md` | `24` pixels | `src/lib/config/motion.ts` | `12–24` |
| Media hover | `MOTION.scale.hover` | `1.015` | `src/lib/config/motion.ts` | `1.005–1.03` |
| Garment tilt | `MOTION.angle.garmentTilt` | `2.5` degrees | `src/lib/config/motion.ts` | `0–6` |
| Shared-layout spring | `MOTION.spring` | `260 / 30 / 0.8` | `src/lib/config/motion.ts` | Adjust as one system |

The foundation direction is an editorial wardrobe index: structured graphite lines, image-first space, and one acidic fabric-label accent. The first Demo should refine these variables rather than scatter literal colors or timing values across components.

## Motion stack boundary

- CSS: hover, focus, press, and static fallback.
- Motion: filter reflow, shared garment-to-detail geometry, drawers, and Outfit Builder state changes.
- GSAP: one composed Landing hero and only the scroll sequences that need timelines.
- Three.js: excluded from `v0.1`; reconsider only with a specific spatial narrative and static fallback.

The intended rhythm is one strong hero followed by restrained support motion. Do not install a library until the first interaction that justifies it is being implemented.
