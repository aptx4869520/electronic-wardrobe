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
| Left rail width | `.collection grid-template-columns` | `src/features/garments/components/closet.module.css` | Current `190–250px`; mobile `112–136px` |
| Closet title scale | `.railHeading h1 font-size` | same file | Tune the `clamp()` without turning it into the primary visual mass |
| Category row height | `.filterButton min-height` | same file | Keep at least `44px` desktop; current mobile `40px` because the rail is persistent |
| Category text size | `.filterButton font-size` | same file | Current desktop `0.83–1rem`; mobile `0.69–0.8rem` |
| Glass transparency | `.viewToggle background` and `.viewToggleThumb background` | same file | Lower alpha for more glass; preserve text contrast |
| Glass blur | `.viewToggle backdrop-filter` | same file | Current `18px`; useful range `12–24px` |
| Toggle slide feel | active thumb `transition` | `src/features/garments/components/closet-view-toggle.tsx` | Current spring `420 / 34 / 0.7`; raise damping to make it quieter |
| Orbit horizontal radius | `radiusX` | `src/features/garments/components/garment-circle-view.tsx` | Current stage width × `0.31`, capped at `430px` |
| Orbit vertical radius | `radiusY` | same file | Current stage height × `0.32`, capped at `300px`; this controls the apparent viewing angle |
| Orbit focus scale | active `scale` | same file | Current `1.08`; useful range `1.02–1.12` |
| Orbit depth fade | non-active `scale` and `opacity` | same file | Raise minimum opacity above `0.25` for a flatter, clearer orbit |
| Orbit travel speed | item `transition.duration` | same file | Current `0.52s`; useful range `0.42–0.64s` |
| Drag threshold | `info.offset.x` | same file | Current `36px`; lower it for a more sensitive swipe |
| Wheel throttle | `lastWheelAt` comparison | same file | Current `220ms`; useful range `180–320ms` |
| Desktop grid columns | `.grid grid-template-columns` | Closet CSS | Current `3`, tablet `2`, mobile `1` |
| Grid spacing | `.grid gap` | Closet CSS | First value is vertical rhythm; second is horizontal rhythm |
| Image crop | `.media` aspect ratio and `.media img object-fit` | same file | Current `4 / 5` and `cover` |
| Image hover speed | `.media img transition` | same file | Current `480ms`; useful range `320–600ms` |
| Image hover amount | `.card:hover .media img` | same file | Current `1.018`; useful range `1.005–1.03` |
| Filter marker speed | `MOTION.duration.state` | `src/lib/config/motion.ts` | Current `0.26s` |
| Acid marker | `.activeMarker::after` and `--color-accent` | closet CSS / `src/app/globals.css` | Keep the marker short so accent remains secondary |

The foundation direction is an editorial wardrobe index: structured graphite lines, image-first space, and one acidic fabric-label accent. The first Demo should refine these variables rather than scatter literal colors or timing values across components.

## Motion stack boundary

- CSS: hover, focus, press, and static fallback.
- Motion: owns the Closet orbit, Circle/Grid view transition, filter marker, and later shared garment-to-detail geometry.
- GSAP: one composed Landing hero and only the scroll sequences that need timelines.
- Three.js: excluded from `v0.1`; reconsider only with a specific spatial narrative and static fallback.

The intended rhythm is one strong hero followed by restrained support motion. GSAP owns the Landing sequence; Motion owns the Closet interaction, so the two libraries never animate the same element. The Circle view deliberately stays 2D rather than adding Three.js before a spatial narrative requires it.
