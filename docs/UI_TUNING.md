# UI Tuning

Visual values are centralized so small adjustments do not require searching through components.

| Effect | Variable | Default | Location | Suggested range |
| --- | --- | --- | --- | --- |
| Page background | `--color-canvas` | `#f1efe9` | `src/app/globals.css` | Warm stone neutral with readable contrast |
| Primary ink | `--color-ink` | `#0b0b0b` | `src/app/globals.css` | Near-black |
| Accent | `--color-accent` | `#c9ff32` | `src/app/globals.css` | Auxiliary state only; keep out of primary visual mass |
| Keyboard focus | `--color-focus` | `#0b0b0b` | `src/app/globals.css` | Neutral ink only; do not reintroduce blue focus outlines. Compose controls use subtle surface or 1px underline feedback and never thicken an existing rule on focus or selection |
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
| Bottom arrow length | `.scrollArrow height` | Landing CSS | Current `28px` desktop / `24px` mobile |
| Bottom arrow opacity | `.scrollArrow color` | Landing CSS | Current inverse text at `30%`; hover/focus rises to `58%` |
| Bottom arrow target | `Link href` | `src/features/landing/components/landing-hero.tsx` | Current `#film`; use `#archive` to skip the film |

## Landing film controls

| Detail | Control | Location | Suggested adjustment |
| --- | --- | --- | --- |
| Autoplay trigger | `MOTION.film.visibleThreshold` | `src/lib/config/motion.ts` | Current `0.5` of the section visible; `0.3–0.7` is a useful range |
| Film padding | `.filmFrame padding` | `src/features/landing/components/landing.module.css` | Current `24–64px` desktop / `20px` at ≤820px |
| Replay / Play control | `.filmControl` | same file | Position, opacity `0.72`, and label style |
| Film content and timing | timeline comments and `interpolate` ranges | `video/src/TitleFilm/TitleFilm.tsx` | Re-render after any change (see `video/README.md`) |
| Film colors and type | `color`, `label`, `headline` | `video/src/TitleFilm/tokens.ts` | Keep in sync with `src/app/globals.css` |

## Garment and look 3D view controls

All values live in `MOTION.turntable` in `src/lib/config/motion.ts` (ADR 0010).

| Detail | Control | Suggested adjustment |
| --- | --- | --- |
| Idle sway range | `swayAmplitude` | Current `0.6` rad (about ±35°) either side of the side facing the viewer; off under reduced motion |
| Idle sway speed | `swaySpeed` | Current `0.12` full sways per second |
| Pause after a drag or tap | `swayResumeDelay` | Current `2.5` s before the sway fades back in |
| Drag sensitivity | `dragRadiansPerPixel` | Current `0.012`; releasing past a quarter turn flips to the other side |
| Settle speed | `settleRate` | Current `7`; higher snaps to front or back faster |
| Tap threshold | `tapMaxPixels` | Current `6` px; a shorter press counts as a tap and flips the garment |
| Card curvature | `cardCurve` | Current `0.06` card widths; `0` is flat, above `0.12` looks bent |
| Gap between faces | `cardGap` | Current `0.012`; raise only if the faces flicker |
| Starting zoom | `cameraDistance` | Current `2.6`; smaller shows the garment larger |
| Zoom limits | `minZoomRatio`, `maxZoomRatio` | Current `0.65`–`1.55` × the starting distance (garment and look) |
| Floor shadow | `shadowOpacity` | Current `0.22` |
| 3D button style | `.detailThumbnail3d` | `src/features/garments/components/closet.module.css` |
| "Drag to rotate" hint | `.hint` | `src/features/presentation-3d/components/presentation-3d.module.css` |
| Touch behavior | `.turntable touch-action` | Same file; `pan-y` lets vertical swipes scroll the page while horizontal drags rotate |
| Look tier spacing | `lookTierGap` | Current `0.02` card heights between floating tiers; negative values overlap them |
| Look layer depth | `lookTierDepth` | Current `0.06`; how far neighbouring tiers sit forward/back when turned |
| Look floating motion | `lookFloatAmplitude`, `lookFloatSpeed` | Current `0.012` card heights at `0.18` cycles/s; off under reduced motion |
| Look framing | `lookFitPadding` | Current `1.18`; larger leaves more space around the stack |
| Look card sizes and order | `CARD_SCALE`, `TIER_ORDER` | `src/features/presentation-3d/look-layout.ts`; accessories float beside the upper body |
| Look 2D/3D switch | `.viewToggle` | `src/features/outfits/components/outfit-builder.module.css` |

## Closet-specific controls

| Detail | Control | Location | Suggested adjustment |
| --- | --- | --- | --- |
| Reveal rail width | `.filterRail width` | `src/features/garments/components/closet.module.css` | Current `154–190px`; the resting rail leaves a `20px` handle visible |
| Category row height | `.filterButton min-height` | same file | Current `42px`; mobile `38px` |
| Category text size | `.filterButton font-size` | same file | Current desktop `0.72–0.86rem`; mobile `0.62–0.73rem` |
| Selection dot | `.activeMarker` | same file | Current `4px`; it replaces the previous divider-like vertical rule |
| Bubble transparency | `.viewToggleThumb background` | same file | Current white at `66%`; lower alpha for lighter glass |
| Bubble blur | `.viewToggleThumb backdrop-filter` | same file | Current `14px`; useful range `10–20px` |
| Bubble slide feel | active thumb `transition` | `src/features/garments/components/closet-view-toggle.tsx` | Current spring `360 / 27 / 0.65`; raise damping for a quieter settle |
| Mobile view-switch position | `.stage > .viewToggle` | Closet CSS | Current `12px` top / `14px` right; this is the fallback when the header controls are hidden |
| Orbit radius | `radius` | `src/features/garments/components/garment-circle-view.tsx` | Shortest stage edge × `0.33`, clamped to `132–320px` |
| Orbit depth scale | `scale` transform | same file | Current back/front range `0.66–1`; narrow it for a flatter orbit |
| Orbit depth fade | `opacity` transform | same file | Current back/front range `0.38–1`; raise the minimum for a flatter orbit |
| Orbit travel speed | item `transition.duration` | same file | Current `0.52s`; useful range `0.42–0.64s` |
| Drag threshold | `info.offset.x` | same file | Current `36px`; lower it for a more sensitive swipe |
| Orbit snap delay | `queueSnap` timeout | same file | Current `220ms`; useful range `180–320ms` |
| Desktop grid columns | `.grid grid-template-columns` | Closet CSS | Current `4`, tablet `3`, mobile `2` |
| Grid spacing | `.grid gap` | Closet CSS | First value is vertical rhythm; second is horizontal rhythm |
| Image crop | `.media` and `.garmentAsset img` | same file | Current square media with transparent garment contained inside |
| Image hover speed | `.media img transition` | same file | Current `480ms`; useful range `320–600ms` |
| Image hover amount | `.card:hover .media img` | same file | Current `1.018`; useful range `1.005–1.03` |
| Filter marker speed | `MOTION.duration.state` | `src/lib/config/motion.ts` | Current `0.26s` |
| Borderless button focus | `button:focus-visible` | `src/app/globals.css` | Uses opacity instead of a rectangular focus ring |
| Detail canvas | `.detailOverlay` | Closet CSS | Native full-viewport dialog; keep safe-area padding and `overscroll-behavior` intact |
| Detail close control | `.detailClose` | Closet CSS | Minimum `44px`; mobile position includes safe-area insets |
| Detail thumbnail focus | `.detailThumbnail:focus-visible` | Closet CSS | Uses the global focus color with a `2px` ring; do not reduce its contrast |

The Closet direction is a borderless personal index: quiet text controls, a compact center display, and one moving glass bubble. Outlined or boxed buttons are not the default; only use them when a future brief explicitly calls for that treatment.

## Outfit Builder controls

| Detail | Control | Location | Suggested adjustment |
| --- | --- | --- | --- |
| Desktop Quiet Canvas columns | `.workspace grid-template-columns` | `src/features/outfits/components/outfit-builder.module.css` | Current preview / picker ratio `1.75 / 0.68`; keep the fitting canvas dominant at left |
| Desktop workspace height | App Shell outfits rule plus `.page` / `.workspace` | App Shell and Outfit Builder CSS | Desktop is locked to one viewport; preserve the complete `min-height: 0` chain before changing panel sizing |
| Fitting stage height | `.canvas grid-template-rows` and `.lookStage` | Outfit Builder CSS | The stage uses the remaining right-panel height; mobile alone restores `min(560px, 118vw)` |
| Garment result scroll | `.garmentList` | same file | Only the desktop result region scrolls; retain `overscroll-behavior: contain` and the focusable region label |
| Search field | `.searchField` and `matchesGarmentSearch` | Outfit Builder CSS and `src/features/garments/filter.ts` | Search intersects with category filters and covers name, brand, color, material, and category without changing selection |
| Garment composition | `.lookPiece[data-category]` position and size | same file | Editorial flat-lay zones: outerwear at upper-left of tops, bottoms below, footwear at the bottom, accessories at right; preserve breathing room and keep Motion limited to opacity |
| Compose actions | `.selection`, `.selectionActions`, `.saveAction`, `.clearAction` | same file | Continue the fitting-stage surface through the action and selected-piece area so it reads as one canvas. Keep Save look as the softly elevated primary action and Clear as a neutral outlined secondary action beside it; do not return Clear to the canvas corner or underline it like navigation |
| Garment result state | `.garmentList`, `.garmentOption`, `.optionState` | same file | Keep result rows content-height at every filter count; Selected uses a small ink dot and subtle surface, never a full-card frame. Add/Selected remains directly below the name |
| Garment image height | `.garmentOption` and `.optionImage` | same file | Current `142px`, `124px` below 420px; keep targets at least `44px` |
| Mobile collapse | `@media (max-width: 720px)` | same file | Preview → garment archive with natural document scrolling; the same percentage-based flat-lay zones scale with the stage |
| Save dialog width | `.dialog` | `src/features/outfits/components/save-look-dialog.module.css` | Current `min(480px, 100vw - 32px)`; preserve mobile inset and native backdrop |

The Builder direction is Quiet Canvas, not a dashboard: one dominant editorial flat-lay preview at left and a compact searchable archive at right. Visible copy is limited to functional controls and state; semantic headings remain available to assistive technology. Naming appears only after `Save look`. Do not add free drag, auto-save, overwrite, 3D, or extra confirmation states without a matching data contract.

## Profile controls

| Detail | Control | Location | Suggested adjustment |
| --- | --- | --- | --- |
| Identity split | `.identity grid-template-columns` | `src/features/profile/components/profile-page.module.css` | Current monogram / biography / statistics ratio `0.9 / 1.45 / 0.65` |
| Monogram scale | `.monogram span font-size` | same file | Current `7rem–15rem`; mobile capped by `42vw` |
| Outfit preview overlap | `.previewPiece left` and `width` | same file | Current `13%` step and `48%` width; check names remain unobstructed |
| Mobile breakpoint | `@media (max-width: 700px)` | same file | Identity and recorded looks become one-column reading order |

The Profile is a collection colophon rather than a social dashboard. Until a real avatar asset exists, the typographic monogram is intentional and should not be replaced with a broken image or generic gradient portrait.

## Authentication controls

| Detail | Control | Location | Suggested adjustment |
| --- | --- | --- | --- |
| Login composition | `.panel grid-template-columns` | `src/features/auth/components/login-panel.module.css` | Keep the sign-in action central and avoid dashboard cards |
| Login title scale | `.copy h1 font-size` | same file | Current `3.5rem–8.8rem`; narrow screens use `17vw` with a `5.2rem` cap |
| Google action width | `.googleButton width` | same file | Current maximum `420px`; preserve the `58px` target height |
| Header account entry | `.headerAction` | `src/components/app-shell/app-shell.module.css` | Keep labels fixed to `Log in` / `Profile`; do not expose email in shared navigation |
| Mobile header | header media query | same file | Three columns stay visible; only the Closet view portal is hidden below `720px` |

Authentication follows Quiet Canvas: one identity action, one sentence of context, and inline status.
Do not add an avatar menu, provider grid, account dashboard, or decorative sign-in card without a
real product need.

## Motion stack boundary

- CSS: hover, focus, press, and static fallback.
- Motion: owns the Closet orbit, Circle/Grid view transition, filter marker, and later shared garment-to-detail geometry.
- GSAP: one composed Landing hero and only the scroll sequences that need timelines.
- Three.js: excluded from `v0.1`; reconsider only with a specific spatial narrative and static fallback.

The intended rhythm is one strong hero followed by restrained support motion. GSAP owns the Landing sequence; Motion owns the Closet interaction, so the two libraries never animate the same element. The Circle view deliberately stays 2D rather than adding Three.js before a spatial narrative requires it.

## Type scale (decided 2026-10-15)

Display-size type belongs only to the Landing hero (`.heroTitle` in `landing.module.css`). Every
other heading uses the tokens in `src/app/globals.css`:

| Token | Value | Used for |
|---|---|---|
| `--type-title` | 1.375rem | Page and section titles (Landing sections, Login, Profile, Closet detail, dialogs, add-a-piece) |
| `--type-heading` | 1.05rem | Sub-headings, look names, statistics |

Change the tokens to retune every page at once. Do not reintroduce `clamp()` display sizes outside
the hero; the owner prefers restrained type on working screens.

