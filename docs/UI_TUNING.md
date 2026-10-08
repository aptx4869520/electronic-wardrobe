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
| Bottom arrow area | `.heroIndex min-height` | Landing CSS | Current `78px` desktop / `70px` mobile; contains only the right-aligned scroll arrow |
| Bottom index shade | `.heroIndex background` | Landing CSS | Current transparent-to-black gradient at `34%`; lower it for a cleaner image edge |
| Bottom arrow length | `.scrollArrow height` | Landing CSS | Current `56px` desktop / `48px` mobile |
| Bottom arrow opacity | `.scrollArrow color` | Landing CSS | Current inverse text at `54%`; hover/focus rises to `82%` |

## Closet-specific controls

| Detail | Control | Location | Suggested adjustment |
| --- | --- | --- | --- |
| Left rail width | `.collection grid-template-columns` | `src/features/garments/components/closet.module.css` | Current `138–184px`; mobile `98–116px` |
| Category row height | `.filterButton min-height` | same file | Current `42px`; mobile `38px` |
| Category text size | `.filterButton font-size` | same file | Current desktop `0.72–0.86rem`; mobile `0.62–0.73rem` |
| Selection dot | `.activeMarker` | same file | Current `4px`; it replaces the previous divider-like vertical rule |
| Bubble transparency | `.viewToggleThumb background` | same file | Current white at `66%`; lower alpha for lighter glass |
| Bubble blur | `.viewToggleThumb backdrop-filter` | same file | Current `14px`; useful range `10–20px` |
| Bubble slide feel | active thumb `transition` | `src/features/garments/components/closet-view-toggle.tsx` | Current spring `360 / 27 / 0.65`; raise damping for a quieter settle |
| Orbit horizontal radius | `radiusX` | `src/features/garments/components/garment-circle-view.tsx` | Current stage width × `0.255`, capped at `340px` |
| Orbit vertical radius | `radiusY` | same file | Current stage height × `0.27`, capped at `238px`; this controls the apparent viewing angle |
| Orbit focus scale | active `scale` | same file | Current `1.04`; useful range `1–1.08` |
| Orbit depth fade | non-active `scale` and `opacity` | same file | Current minimum opacity `0.34`; raise it for a flatter orbit |
| Orbit travel speed | item `transition.duration` | same file | Current `0.52s`; useful range `0.42–0.64s` |
| Drag threshold | `info.offset.x` | same file | Current `36px`; lower it for a more sensitive swipe |
| Wheel throttle | `lastWheelAt` comparison | same file | Current `220ms`; useful range `180–320ms` |
| Desktop grid columns | `.grid grid-template-columns` | Closet CSS | Current `4`, tablet `3`, mobile `2` |
| Grid spacing | `.grid gap` | Closet CSS | First value is vertical rhythm; second is horizontal rhythm |
| Image crop | `.media` aspect ratio and `.media img object-fit` | same file | Current `4 / 5` and `cover` |
| Image hover speed | `.media img transition` | same file | Current `480ms`; useful range `320–600ms` |
| Image hover amount | `.card:hover .media img` | same file | Current `1.018`; useful range `1.005–1.03` |
| Filter marker speed | `MOTION.duration.state` | `src/lib/config/motion.ts` | Current `0.26s` |
| Borderless button focus | `button:focus-visible` | `src/app/globals.css` | Uses opacity instead of a rectangular focus ring |

The Closet direction is a borderless personal index: quiet text controls, a compact center display, and one moving glass bubble. Outlined or boxed buttons are not the default; only use them when a future brief explicitly calls for that treatment.

## Motion stack boundary

- CSS: hover, focus, press, and static fallback.
- Motion: owns the Closet orbit, Circle/Grid view transition, filter marker, and later shared garment-to-detail geometry.
- GSAP: one composed Landing hero and only the scroll sequences that need timelines.
- Three.js: excluded from `v0.1`; reconsider only with a specific spatial narrative and static fallback.

The intended rhythm is one strong hero followed by restrained support motion. GSAP owns the Landing sequence; Motion owns the Closet interaction, so the two libraries never animate the same element. The Circle view deliberately stays 2D rather than adding Three.js before a spatial narrative requires it.
