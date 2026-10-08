# UI Tuning

Visual values are centralized so small adjustments do not require searching through components.

| Effect | Variable | Default | Location | Suggested range |
| --- | --- | --- | --- | --- |
| Page background | `--color-canvas` | `#f3f3ef` | `src/app/globals.css` | Light neutral with readable contrast |
| Primary ink | `--color-ink` | `#11110f` | `src/app/globals.css` | Near-black |
| Accent | `--color-accent` | `#d8ff3e` | `src/app/globals.css` | High-contrast accent |
| Grid line | `--color-line` | `#cbc9c1` | `src/app/globals.css` | Subtle against canvas |
| Layout maximum | `--layout-max` | `1440px` | `src/app/globals.css` | `1200px–1600px` |
| Small corner | `--radius-sm` | `2px` | `src/app/globals.css` | `0–8px` |
| Standard motion | `MOTION.duration.standard` | `0.36` seconds | `src/lib/config/motion.ts` | `0.2–0.6` |
| Card stagger | `MOTION.stagger.cards` | `0.06` seconds | `src/lib/config/motion.ts` | `0.03–0.12` |
| Garment tilt | `MOTION.angle.garmentTilt` | `2.5` degrees | `src/lib/config/motion.ts` | `0–6` |

The foundation direction is an editorial wardrobe index: structured graphite lines, image-first space, and one acidic fabric-label accent. The first Demo should refine these variables rather than scatter literal colors or timing values across components.
