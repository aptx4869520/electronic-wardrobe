# UI Tuning

Visual values are centralized so small adjustments do not require searching through components.

| Effect | Variable | Default | Location | Suggested range |
| --- | --- | --- | --- | --- |
| Page background | `--color-canvas` | `#f1efe9` | `src/app/globals.css` | Warm stone neutral with readable contrast |
| Primary ink | `--color-ink` | `#0b0b0b` | `src/app/globals.css` | Near-black |
| Accent | `--color-accent` | `#c9ff32` | `src/app/globals.css` | Auxiliary state only; keep out of primary visual mass |
| Keyboard focus | `--color-focus` | `#335cff` | `src/app/globals.css` | Must contrast with canvas and ink |
| Grid line | `--color-line` | `#cbc5bb` | `src/app/globals.css` | Subtle against canvas |
| Layout maximum | `--layout-max` | `1600px` | `src/app/globals.css` | `1200px–1600px` |
| Page gutter | `--page-gutter` | `20–48px` | `src/app/globals.css` | Adjust through its `clamp()` |
| Header height | `--header-height` | `64px / 56px` | `src/app/globals.css` | Desktop / mobile |
| Small corner | `--radius-sm` | `2px` | `src/app/globals.css` | `0–8px` |
| State motion | `MOTION.duration.state` | `0.26` seconds | `src/lib/config/motion.ts` | `0.18–0.32` |
| Hero sequence | `MOTION.duration.hero` | `1` second | `src/lib/config/motion.ts` | `0.8–1.6` |
| Card stagger | `MOTION.stagger.cards` | `0.065` seconds | `src/lib/config/motion.ts` | `0.04–0.09` |
| Section rise | `MOTION.distance.md` | `24` pixels | `src/lib/config/motion.ts` | `12–24` |
| Media hover | `MOTION.scale.hover` | `1.015` | `src/lib/config/motion.ts` | `1.005–1.03` |
| Garment tilt | `MOTION.angle.garmentTilt` | `2.5` degrees | `src/lib/config/motion.ts` | `0–6` |
| Shared-layout spring | `MOTION.spring` | `260 / 30 / 0.8` | `src/lib/config/motion.ts` | Adjust as one system |

## Landing hero controls

| Detail | Control | Location | Suggested adjustment |
| --- | --- | --- | --- |
| Image crop | `.heroImage object-position` | `src/features/landing/components/landing.module.css` | Desktop `center 52%`; mobile currently `61% center` |
| Hero darkness | `.heroShade` gradient alpha values | same file | Raise/lower the final `72%` value in small steps |
| Headline position | `.heroCopy bottom` | same file | Current responsive range `84–142px` |
| Headline scale | `.heroTitle font-size` | same file | Adjust the middle `8.4vw` value |
| Intro reveal speed | `MOTION.duration.hero` | `src/lib/config/motion.ts` | Current `1s`; useful range `0.8–1.4s` |
| Header readability | home-specific `.header` gradient | `src/components/app-shell/app-shell.module.css` | Adjust `44%` black alpha, not text opacity |
| Bottom index height | `.heroIndex min-height` | Landing CSS | Current `46px` desktop / `44px` mobile |

## Closet-specific controls

| Detail | Control | Location | Suggested adjustment |
| --- | --- | --- | --- |
| Intro height | `.intro min-height` | `src/features/garments/components/closet.module.css` | `42–55svh` |
| Closet title scale | `.intro h1 font-size` | same file | Tune the `clamp()` middle value; current `15vw` |
| Filter bar height | `.filterButton min-height` | same file | Keep at least `44px`; current `64px` |
| Desktop column rhythm | `.grid`, `.card`, `[data-size="featured"]` | same file | Change spans together within the 12-column grid |
| Image crop | `.media` aspect ratio and `.media img object-fit` | same file | Current `4 / 5` and `cover` |
| Image hover speed | `.media img transition` | same file | Current `480ms`; useful range `320–600ms` |
| Image hover amount | `.card:hover .media img` | same file | Current `1.015`; useful range `1.005–1.03` |
| Filter reflow speed | `MOTION.duration.state` | `src/lib/config/motion.ts` | Current `0.26s` |
| Filter reflow feel | `MOTION.spring` | `src/lib/config/motion.ts` | Higher damping feels quieter; higher stiffness feels faster |
| Acid marker | `.activeMarker::after` and `--color-accent` | closet CSS / `src/app/globals.css` | Keep the marker short so accent remains secondary |

The foundation direction is an editorial wardrobe index: structured graphite lines, image-first space, and one acidic fabric-label accent. The first Demo should refine these variables rather than scatter literal colors or timing values across components.

## Motion stack boundary

- CSS: hover, focus, press, and static fallback.
- Motion: installed for Closet filter reflow; later shared garment-to-detail geometry, drawers, and Outfit Builder state changes may reuse it.
- GSAP: one composed Landing hero and only the scroll sequences that need timelines.
- Three.js: excluded from `v0.1`; reconsider only with a specific spatial narrative and static fallback.

The intended rhythm is one strong hero followed by restrained support motion. GSAP owns the Landing sequence; Motion owns the Closet reflow, so the two libraries never animate the same element.
