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
| Idle sway range | `swayAmplitude` | Current `0.6` rad (about ±35°) either side of the side facing the viewer |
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
| Look floating motion | `lookFloatAmplitude`, `lookFloatSpeed` | Current `0.012` card heights at `0.18` cycles/s |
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
| Borderless button focus | `button:focus-visible` | `src/app/globals.css` | Faint ink wash (`--color-ink` 7%) layered as `background-image` over the button's own background, plus a 3px ink 12% ring when the button holds an image; no rectangular ring. Never opacity: focus returns to the trigger after a menu or dialog closes and a dimmed button reads as disabled (2026-11-25, owner picked option A) |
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


## Model body controls (2026-11-02, ADR 0059)

| Detail | Location | Behavior |
| --- | --- | --- |
| Height / shoulder / chest / waist / hip limits | `tools/mannequin/export_studio_body_v11.py`, generated `body/body-defaults.ts` | Independent cm limits: 140–205 / 30–55 / 65–140 / 50–130 / 70–145; 1 cm steps; regenerate binary and references when changing them |
| Measurement labels and help | `src/features/try-on/components/body-panel.tsx` | Body measurements, not garment sizes; preserve per-input descriptions and reached-value feedback |
| Regional smoothing and chest/arm clearance | `tools/mannequin/export_studio_body_v11.py` | Keep broad continuous transitions, regenerate profile/masks and four shape references |
| Full-body framing | `src/features/try-on/body/profile.ts` and generator `P.SCALE` | Both 450 px/m; the GPU camera uses the shared value; max-height head and feet must remain in frame |

The body is an approximation; do not label these controls as fit prediction or derive cup size from chest circumference.

## Deformation repair (2026-11-02, ADR 0060)

Active generator is `tools/mannequin/export_studio_body_v12.py`. Harmonic shoulder weights, explicit hand protection, joined chest/waist/seat support and per-thigh axes must be validated as a set. The waist tape can change without moving the hip tape region; their connecting contour must still vary continuously. Keep the existing 450 px/m frame and five control limits. Do not infer mesh quality from girth parity alone.

## Connected body surface (2026-11-02, ADR 0061)

Active build: `tools/mannequin/export_studio_body_v13.py`; shared client/server surface: `src/features/try-on/body/body-surface.ts`. Height/shoulder-point/chest/waist/hip limits: 145–200 / 32–46 / 72–124 / 56–112 / 78–126 cm. Shoulder points are straight bone landmarks, not outer-arm breadth. `surface.poseGap` controls the separate reference-pose clearance (0.015 m); resizing shoulders must not eliminate the arm gap. `surface.pelvisBackShift` and lower cage control pelvic volume distribution. Update Python reference, generated arrays, images/masks and regressions together. The head uses a rounded ellipsoid with a non-collapsed crown.

## Current mannequin restoration (ADR 0062)

Active generator: `tools/mannequin/export_studio_body_v14.py`; active defaults: 175 / 36 / 82 / 60 / 86 cm. Adult ranges remain unchanged. `body-surface.ts` native mode preserves original pelvis topology and source depth centering; mid-trunk rounding must not be extended across the groin. `body-stage.tsx` hemisphere intensity 2.0, ground color #e4e4e4 and directional intensities 0.8 / 0.55 control interactive brightness. Regenerate binary/profile/images/masks and references together after geometry changes. V11–V13 sections above are historical settings.

## Current source-proportion mannequin (ADR 0063)

Active generator: `tools/mannequin/export_studio_body_v15.py`. Reference source at 175 cm is approximately 36 / 72 / 44 / 72 cm for shoulder points / chest / waist / hip; waist/hip lower limits include the stylized reference. Source tape heights .555 / .68 / .79 must track original hip maximum, waist minimum and chest. Target-minus-source circumference interpolation preserves the zero-control silhouette and curved hips; head/neck influence fades at .84–.875. Surface fairing timestep is 1.6e-5 m² for three implicit steps; protect hands/feet/head. Shoulder field smoothing is .0005 m². Browser Lambert and offline/server zero specular remove highlights; diffuse lighting remains adjustable in body-stage.tsx. Earlier V11–V14 settings are historical.

## Additive body-shape selection (ADR 0064)

BodyPanel's **Body shape** selector sets one of four baked templates and its five preset measurements; Original mannequin preserves v15. Shape blueprints live in `tools/mannequin/body-type-sculptures-v2.json`; sculpt directly from the original with `sculpt_body_templates_v2.py`, then measure/calibrate with `export_body_templates_v2.py`. Labels and measured preset dimensions are generated into `src/features/try-on/body/body-templates.json`. Regenerate binary and independent template references together. New selections use revision 2; retain revision 1 for saved links (ADR 0065). Selector layout/focus styles live in `components/body-panel.module.css` (`.template`, `.templateHelp`). Existing sliders and Apply/Reset/Close are retained. Body shape is part of the share/preview/try-on identity; never remove it while propagating BodySpec.

## Idle try-on mannequin

`src/features/try-on/components/try-on-view.module.css`: `.idle` owns the body/action grid, 12px gap and 16px/20px padding; `.idleBody` / `.mannequinFrame` preserve 3:4 proportions within available space. `.idleActions` places Try it on and quota below the body and wraps hints on narrow screens. The applied body/shape uses existing BodyStage on demand; optional `side` turns camera and key/fill together for the back. Original front lighting and model geometry stay unchanged.

## Compact sizes and try-on action

`try-on-idle.tsx` shares `components/reveal-label/reveal-label.module.css` with lower action icons (hover/focus reveal, readable labels on touch). `body-panel.module.css`: `.head` is the 52px collapsed Sizes row; `.controls` uses 12px gaps, `.summaryShape` shows current shape. Native details/summary supplies keyboard semantics; supported browsers animate `::details-content` over 220ms. Detailed measure help uses `.srOnly`; visible labels are Height / Shoulders / Chest / Waist / Hips. `look-showcase.tsx` owns expansion and draft separately: collapse retains pending input, Apply collapses, Close discards.

Sizes polish: `.head:focus-visible` and `.template select:focus-visible` in `body-panel.module.css` use a 1px inset line instead of an outward outline; keyboard focus stays visible without clipping panel edges. Apply/Reset/Close use shared reveal labels and existing action icons. Short visible template labels are in `body-templates.ts` (UI mapping); generated catalogs, template IDs and presets are unchanged.

Latest shape menu: `BodyPanel` reuses the Season field’s `MorphSelect` directly; animation constants remain owned by that shared component. Local `.shapeSelect`, `.head`, and slider focus styles remove outline/box-shadow; trigger background/chevron and popup active row carry state. Prior inset-focus notes are superseded. Static field/panel borders remain the existing design. Shared `ariaDescribedBy` is optional and only associates measurement help; other consumers are unchanged.

Up-arrow footer: BodyPanel `onCollapse` only sets expansion false; it preserves pending body edits. `CollapseIcon` in action-icons.tsx is the upward arrow; hover label is Collapse. Header base and scoped focused/open rules explicitly set border 0, outline 0 and box-shadow none, with tap highlight disabled. This supersedes the old Close/discard behavior.

Single sizing entry: `body-panel.tsx` renders BodyIcon inside the Sizes summary, using existing header spacing. `look-showcase.tsx` no longer renders the duplicate lower Sizes icon button. The entire header toggles the same panel; existing draft/Apply/Collapse behavior is unchanged.

Back display: `TryOnView` renders `TryOnIdle` with a notice for front-first, keeping the back mesh visible without a start button. `BodyPreview` accepts side and skips overlay requests for Back; LookShowcase passes draft sizes and selected side. Geometry/lighting are unchanged. Back image generation still requires a ready front.

## Piece size editor spacing

`garment-sizes-control.tsx` owns the compact Measurements · cm / More sizes copy. Measurement hints remain as titles and `aria-describedby` text. In `closet.module.css`, `.detailSizesEdit` and `.detailSizeOptionalFields` use 12px gaps; `.detailSizesActions` adds 12px margin above the grid gap (24px total from last field), 10px between equal 72×32px buttons, font .76rem and a quieter Cancel border. Only this editor uses these rules; measurement data/validation/save remain unchanged.

## Compact garment size summaries

`features/garments/measurements.ts` owns `sizesSummary` (compact/full) and its order, `MEASUREMENT_DISPLAY_ORDER`; missing values are left out. The codes are words, `short` in `closet.sizes.names` (`src/i18n/messages/parts/closet.ts`): Sh, L, Sl, C, W, R, I, H, T in English; 肩、長、袖、胸、腰、襠、內、襬、腿 in Chinese. `garment-sizes-control.tsx` uses compact display with full-name/cm titles and accessible names; editor labels and stored values remain unchanged. `.detailSizesSummary` in closet.module.css uses .82rem, nowrap and ellipsis for unusually narrow columns, scoped to size summaries only. Both member and read-only records share it.

Summary convention update: single initials C/W/R/I/H/T/L, Sh and Sl disambiguate shoulder/sleeve. `MEASUREMENT_DISPLAY_ORDER` owns top C/Sh/Sl/L, sleeveless C/Sh/L, trousers W/R/T/I/H/L; overall length is last. Space-separated compact values; full tooltip follows the same order. This supersedes uppercase codes and required-first summary ordering above; editing order and data remain unchanged.

Summary spacing: `.detailSizeToken > span + span` sets 4px code/value spacing; `.detailSizeToken` sets 12px margin between groups (last has none), `.detailSizeCode` opacity .7. Inline spans preserve the parent’s nowrap/ellipsis. Both editable/read-only rendering uses the same tokens; compact string formatter also inserts a normal label/value space.


## MODEL personal-photo mode

`src/features/model-studio/components/look-showcase.tsx` owns Mannequin / My photo selection; `.modeSwitch` in its CSS module controls the compact switch. `personal-photo-studio.module.css`: `.inputs` sets the two-column composition and changes to one column below 720px; `.preview` controls image height; `.localImage` must retain min-size zero/max-size bounds to prevent grid overflow over import actions. `.fan` controls wardrobe image overlap, `.importActions` button spacing, `.footer` the separated generation/privacy area. `personal-photo-studio.tsx` reuses MorphSelect and reveal-label motion. Source photos are temporary local object URLs until explicit generation; do not add a persistent person gallery or start from import events.

Photo import spacing: `.selection` is a separate 40px row below `.preview`, with 24px separation before `.importActions` (20px on mobile); the menu is no longer absolutely positioned over the images. `.fan` uses 78% preview height. Imports, picker confirmation, result edit/download and retry share reveal-label; mouse/keyboard reveals words, touch retains them. Saved-look MorphSelect opts into `singleLine`: 320px minimum popup capped by viewport, nowrap/ellipsis options with full names retained as titles. Shared MorphSelect now defaults to single-line labels; an explicit singleLine=false remains available when multiline content is required. A separate optionText span and minmax(0,1fr) list track keep swatches/checks outside ellipsis and prevent intrinsic text width from expanding the popup. Mode captions are Mannequin try-on / Your photo try-on with descriptions clarifying adjustable 3D versus personal-photo generation.

2026-11-04: Photo import areas no longer show dedicated Paste buttons. Keep their focusable section onPaste handler for ⌘V/Ctrl+V; Product actions are Upload/Wardrobe, Your photo action is Upload. No clipboard-read permission is requested by a button.

Face-reference mode (ADR 0067): personal-photo-studio now labels the right import Your face, requests a front-facing portrait, and states the full-length white-studio output and generated body proportions. White background is part of generation via white-studio-reference.ts, not CSS applied behind the output image.


## Photography examples on new-piece form

`photo-guide-example.tsx` defines the six example pairs next to each tip. Reuses project garment photos/cutouts; no generated Packshot result is implied. `photo-guide-example.module.css`: `.trigger` is the quiet inline icon (28px / 34px touch); `.panel` is a fixed 324px card bounded by viewport padding of 12px, with 160ms reveal and delayed pointer dismissal. `.picture` controls illustrative crop/angle/contrast examples. Hover and visible keyboard focus reveal it; tap toggles; Escape/outside/blur/scroll/resize dismiss. `garment-create-form.tsx` owns tip placement and the neutral Preparing your piece progress label.

2026-11-04 photo refresh: flat-lay is one larger 220px example using the owner-supplied dress-on-wood photo at public/photo-guides/flat-lay-on-wood.png (copied unaltered). The sides pair uses black-wool-coat front/back assets. The taller flat-lay placement reserves 410px; two-image examples keep the existing 270px placement allowance.

2026-11-13 everyday-photo examples: every example now uses one light blue dress as a phone photo (`public/photo-guides/dress-*.webp`, 600×800, no EXIF). The straight-on shot is the owner's real photo; tilted, light-on-white, dim-light and back were generated from it (google/nano-banana); the cropped one is cut from the real photo. Pictures are 3:4 with `object-fit: cover`; the CSS effects that faked bad examples are gone. Two-image panels reserve 300px (was 270px).

2026-12-11: the dress became one white long-sleeve shirt, a more neutral piece (`public/photo-guides/shirt-*.webp`, 600×800, no EXIF, about 205 KB in all). Floor, sheet, light and angles follow the dress photos. Straight-on, tilted, light-on-white and back: google/nano-banana on Replicate, from a shirt photo the owner supplied, neck label removed; cropped and dim-light are made from the straight-on one.

2026-12-11 layout (owner chose C of `docs/proposals/photo-guide-layouts.html`): `photo-guide.tsx` replaces `photo-guide-example.tsx`; the icons and pop-up panels above are gone. Tips are vertical tabs on the left, the chosen tip's photos and text on the right, without a box. `photo-guide.module.css`: `.split` column 200px, gap 28px; `.pair` photos up to 168px wide; `.panels` stacks every tip in one cell so the height never changes; 240ms fade in. `HOVER_DELAY_MS` (90) keeps a mouse crossing the list from switching tips; `FIRST_OPEN` is the tip shown first. One column below 640px.

2026-12-11 new-piece page (owner chose A of `docs/proposals/new-piece-layouts.html`, with C's drawer): `garment-create-form.module.css` has three sections, Photos, Basics and More details, `--section-gap` apart (72px, 60px on a phone) with a fading line in the middle. More details (style, colour, material, season, date, sizes, shape note) is folded in `.fold`, 320ms. A field's note is the "i" of `size-tip.tsx`; Optional fields carry no mark; the heading More details says what its fields are for and that they are optional, in its floating explanation, and is itself the button that folds them, its arrow after the words (`.moreToggle`). `.shapeNote > .field` is the room above the note (28px).

Size drawing: centred beside its fields by `align-items` on `.sizesWithDiagram`. `frameOf` in `measure-diagram.tsx` fits the drawing's frame to each kind (420 units wide for all, so one scale), without which short pieces sat high in a shared 330-unit frame.

The photo guide is a drawer: `.drawer` in `photo-guide.module.css`, 420px wide at most and 36px short of a phone's width, 340ms. It opens by itself once, while the member has no piece of their own (`hasOwnPieces`); closing it sets `ordrobe.photo-guide.seen` in localStorage. After that it is the "How to shoot" link. What the photos are for is the lead inside the drawer (`.lead`); the page has no intro. The 200px column, the 640px breakpoint and the constant page height above no longer apply.

### 方案價格與條列（2026-11-27）
- `src/features/payments/components/plans-view.module.css`：`.was` 的 `gap: 10px` 控制原價與折扣間距；`.points li` 的 `padding-inline-start: 12px` 控制項目符號到文字的縮排，偽元素定位在起始側，讓後續行對齊首字。

### 點數卡片方案標籤（2026-11-27）
- 方案頁 `plans-view.module.css`：`.balanceHeader` 將標題與方案分置左右，`gap: 16px`；`.currentPlan` 控制方案字級。
- 個人頁 `profile-shell.module.css`：`.pointsHeader` 佔首列，`gap: 12px`；`.pointsPlan` 控制右上角方案字級。VIP 優先，免費無標籤。

### 高解析滑動開關 D（2026-11-27）
- `src/features/model-studio/components/personal-photo-studio.module.css`：`.hd input` 軌道 38×23px，`::before` 滑塊 17px，checked 位移 15px；背景與文字沿用網站色彩變數，transition 180ms。`.hd` 文字間距 10px，最小點擊列高 36px；focus-visible 使用外框，不改透明度；只有 disabled 才變淡。

### 照片工具與媒體分類（2026-11-27）
- `features/photo-tools/photo-tools.module.css`：工具列 40px 最小按鈕、8px 間距；面板最大640px、內距16/20px；裁切預覽寬200px，嚴格保留所選比例。共用 reveal-label 負責 ICON 展開文字，MorphSelect 沿用既有選單與 motion。
- `try-on/components/saved-photos.module.css`：分類列可換行；照片詳情可縱向捲動，主圖最高56dvh；不以 opacity 改變焦點／收合狀態。手機保留按鈕文字。
- `model-studio/components/look-showcase.tsx`：生成是第三個同款模式切換鈕，沿用原有 spring。

## Shared media collections (2026-11-27)

`src/features/media-collections/collections.module.css`: library width 1240px, navigation gap 16px; folder grid minimum 240px and gap 24px; folder/new cards 280px high (220px at <=520px), radius 22px. Dialog width 440px bounded to viewport minus 32px and max-height 80dvh. Existing RevealLabel animation owns compact action labels; no new motion dependency. Photo tools empty upload layout is documented below.

收藏集導覽：`.viewTabs svg` 統一 18×18px，全部作品沿用 `PhotoGalleryIcon`；文字間距沿用 8px。

生成空狀態：`photo-tools.module.css` 的 `.studio[data-empty]` 採 `auto / 1fr` 兩列，說明文字在第一列；`.uploadStage` 將固定尺寸上傳框放在第二列正中央，上下安全距離各 32px。`look-showcase.module.css` 的手機 Generate 高度扣除 `--header-height` 與 `--tab-bar-height`，不使用固定 translate 位移。

Studio / Library follow-up (2026-11-27): `.categoryBar` fixes the category trigger at right; `.categoryOptions` expands max-width/opacity/12px x translation over 260ms. Track uses local horizontal overflow, hidden options inert. Library nav uses shared RevealLabel (260ms), distinct single-photo/play/sliders/stack/folder icons. Empty upload card: `.uploadStage` size container, width `min(360px,100cqw,100cqh*.75)`, aspect-ratio 3/4. Keeps original uploaded photo ratio unchanged.

2026-11-27 follow-up: Studio mode buttons use 40px minimum targets with custom dress-form/person-portrait/crossed-tools icons and shared RevealLabel; active Motion pill preserved. Media photo/video and collection pages now use `max-width:calc(var(--layout-max) + 2*var(--page-gutter))`, horizontal padding `var(--page-gutter)`, matching Calendar (1600px inner content cap); nested collection viewers add no second gutter.

Upload card position follow-up: `--empty-card-width` keeps responsive 3:4 sizing. Card aligns to stage start with margin `(stage-content-height - card-height)/3`, compared with previous centered `/2`: moves up one third of its flexible top gap, keeps the 32px safe padding and avoids fixed pixel translations.

Weather advice: `weather-chip.module.css` `.weatherStack` places hanger on second row (6px gap); 36px hanger, native top-layer popover width <=360px with 16px viewport inset, 20px padding, 18px radius, 140ms pointer-leave close delay in `weather-advice.tsx`. No extra AI requests.

2026-11-27 focus/left expansion: `.modeSwitch` has a 138px right-anchored base width (3×42px + 2×6px); expanded labels extend left without moving the rightmost edge. Touch uses full-width centered readable labels. Buttons have no enclosing focus outline globally; Studio keyboard focus uses a short 2px line below the icon, image buttons use a bottom marker. Project rule lives in AGENTS.md.

Correction (owner, 2026-11-27): Studio labels expand RIGHT, superseding the preceding left-expansion note. `.modeSwitch` anchors its 138px base at left (`justify-content:flex-start`); icon comes before `.labelAfter`, retaining the borderless focus rule.

Weather toolbar A (owner selected): horizontal weather → hanger advice → spark What to wear. `MOTION.weather.pressMs=140`, `foldSeconds=.52`; Motion owns only detail width/opacity/margin, CSS owns pressed translation/background. What to wear uses existing RevealLabel. Shared `RevealInputModality` changes only reveal text behavior by pointer/keyboard input; no blurred focus or whole-button opacity. Four layout comparisons: `docs/proposals/weather-toolbar-layouts.html`.

2026-11-27: 正背面：look-showcase.module.css 的 .sideSwitch 控制 margin:12px auto 0、padding:3px、gap:2px；按鈕高36px、左右14px，容器6%淡底、選取黑底；stageFooter 位於人台圖與說明之間。

Studio tool rail (ADR 0108): `.modeRail` mirrors workspace columns 1.75fr/minmax(260px,.68fr), same max-width and gap. `.modeSwitch` baseline span is count×48px−6px (42px button +6px gap), count supplied from tool registry. Start padding centers this baseline within mannequin column while hover expands right without shifting preceding ICONs. Touch start padding0, readable labels and internal single-row scrolling. New SVG icons are in photo-tool-panel.tsx. Face reference thumbnail64×80px; create default3:4.

Reusable Library (ADR 0109): five ICON tabs, internal horizontal overflow on narrow screens. `.library-assets` grid min170px, 24px/18px gaps; phone two columns, 16px/12px gaps; 3:4 thumbnails. Picker width<=840px/viewport−32px, native dialog and backdrop, 130px minimum picker thumbnails. All seven built-in thumbnails come from the same server-drawn backgrounds used for generation.

## Members and VIP (2026-12-10, ADR 0110)

`src/features/admin/components/members-list.module.css`: `--member-pad` is the row padding shared by the closed row and the open editor; `.actions` min-width 86px keeps Message and the VIP button in one column down the list; `.stepper` margin-left -11px puts the minus sign on the fields' line. Only `.head[data-opens]` opens a row; the hint shows over its button alone. The ring around the face is the share of the VIP period left (red at 7 days or fewer). `.days` (132px wide) holds Joined (door arrow) and Last in (clock turning back) behind icons named on hover (Last in also says the exact time, Taipei time, on a second line), then pieces at the left and points at the right, ending where the dates end (`.holds`; `InfinityIcon`, 15px, for the unlimited account; dates always have two-digit days, and months in Chinese); the middle of the row is left free on purpose for later facts, such as the faces of those who used a member’s code. Below 760px of list width (a container query) it goes under the name. The chosen period is one sliding tint (`.periods::before`, 9% ink, 280ms, radius 10px) with no underline; `--period-pad` is the buttons’ side padding. Editor choices (7 / 30 / 90 / 180 / 365 days, fee step 5, cap step NT$500) are constants in `vip-form.tsx`; prices and bonus points are `VIP` and `REFERRAL_POINTS` in `src/features/credits/pricing.ts`.

## Required fields, captions, pickers and focus (2026-12-10)

- Explanations (owner, 2026-12-11): `src/components/info-tip/` is the one way to explain a title, `<InfoTip title={…}>explanation</InfoTip>`. Pointing at the title brings out a small "?" (owner chose B of `docs/proposals/info-tip-samples.html`) and opens the card after `OPEN_DELAY_MS` (120). `--tip-icon` (12px) is its size; a touch screen always shows it, at `opacity` .42. Kept on the page instead: what something costs, what a format must be, what is about to happen, and the state of things.
- Required fields: mark the field `required` and its visible name `data-required-mark`. `src/app/globals.css` "Required fields" draws a small faint red * after the name (6px, 70%, 4px away; `--required-star` per theme), never in the box (owner, 2026-12-11). Only required fields are marked: nothing says "(optional)" any more (owner chose B of `docs/proposals/required-mark-samples.html`), and the red glow on `[data-missing]`. A field with no name of its own has no *; the wish line has one visible field and no *. The shake is `SHAKE` in `src/components/required-field/required-field.ts`: 7px for the box, 3px for the form, 420ms. Submit buttons stay enabled.
- Library: `LibraryHeader` in `media-collections/library-nav.tsx` is the one header of every tab, so switching moves nothing. At 520px and below only the current tab shows its name.
- Caption under a picture: `try-on/components/media-meta.tsx`. Day at left, icons at right; the delete question takes their place on one line.
- Picture picker: `.pickImage` in `library-assets.module.css`, 10px between picture and name. The window is placed at the end of the page, out of reach of the form that opens it.
- Ratio and quality: `Segments` in `photo-tools/segments.tsx`, one row of 38px choices (`.segments` in `studio-bench.module.css`).
- Studio backgrounds: `FALLOFF` in `try-on/services/studio-backgrounds.ts`. Every stop uses the edge's own colour; white at the centre made a grey halo on dark backgrounds.
- Focus and hover: write plain `:focus-visible` and `:hover`; ADR 0111 adds when they apply.

## Studio layout A (2026-12-10)

Picture at left, controls at right, the button always at the bottom of the right column. Files: `src/features/photo-tools/studio-bench.module.css` (layout), `studio-side.tsx` (right column and button), `upload-studio.tsx` (left), `personal-photo-studio.*` (photo try-on, same columns).

- Columns 1.75fr / minmax(260px, .68fr), as the mannequin try-on. The frame is 3:4 until a photo is chosen, then the photo's own shape.
- An empty frame is plain grey with one picture icon: `--color-blank` and `--color-blank-mark` in `globals.css`, both themes. No figure, no beige.
- Pressed too early, the button turns the empty frame red and shakes it: put `data-flag` on anything that is not a field and pass it to `flagFields`.
- Crop: the kept part is dragged on the photo (arrow keys too); the sums are in `crop-box.ts` and match the server's cut.
- Tool row: `--group-gap` 18px before 建立模特兒, 商品精修 and 製作影片. At 1200px and below it takes the whole width; on phones the tool in use scrolls into view.
- Phones: frame `min(38svh, 340px)`; the button sticks above the tab bar, 62px shorter than the line to leave the message button free.
- One line on each tool and the button's verb: `about` and `run` in `photo-tools/words.ts`.

## Clothing advice by the hour (2026-12-10)

- Hours of each part `DAYPART_HOURS` and the umbrella's 40% `RAIN_FROM_3H`: `src/features/weather/hourly-forecast.ts`. Temperatures at which the clothes change (12, 17, 22, 30°C): `detailedDressAdvice` in `daypart-advice.ts`.
- Panel (owner chose C of `docs/proposals/weather-advice-layouts.html`, 2026-12-11): `.advicePanel` in `weather-chip.module.css`, rows 22px apart along a fading line at 12px, the advice in an `h3` of .95rem. Its words: `detailedDressAdvice` (`wear` is the bold line, `tip` the rest). Rain worth an umbrella uses `--color-rain`. No heading and no source note in the panel; the source stays in the pill's hover text.
- The weather pill starts folded on every visit; opening it lasts until the page is left, and nothing is remembered (2026-12-11).

## Weather row on narrow stages (2026-12-11)

- `outfit-builder.module.css`: `.lookStage` is the container `look-stage`. `--weather-room` is the width the weather row may take: the stage less 140px for the view switch, or the whole stage at 480px and below, where the switch drops to the second row (`top: 50px`) and "What to wear" stays there while the pill is open.
- `weather-chip.module.css`: `--weather-fixed` (96px) is all else on the row: pill padding 14, sky 26, margin 10, gap 6, hanger 40. Change it with any of them. `.detailsInner` is capped by these two and not by `.details`, whose width Motion animates, so folding clips the words without squeezing them. Only the place's name is cut short (ellipsis); the full name leads the hover text.

## Add button in the closet (2026-12-11)

`.addPiece` in `src/features/garments/components/closet.module.css`: a 46px round "+" at the foot of the closet, on every device; `.addTip` is its name, 8px above, on hover and keyboard focus. It is centred with `translate`; keep `transform` free for the pressed state (1px down), or the button jumps sideways when pressed.

## Default theme (2026-12-11)

Light until the member chooses. `html[data-theme]` is `light`, `dark` or `system` (follows the device); no attribute means light. Switch: `theme-toggle.tsx`; list: Settings → Appearance.

## Wishes: the line and the cards (2026-12-11)
`src/features/wishlist/components/wishlist.module.css`
- Line: `--quick-width` on `.quick` (440px). Picture button 42px, round add button 36px.
- Icons under it: `.quickExtra` 36px; how wide each opens is `--extra-width` (96px; price 72px, link 150px, note 170px), in 280ms.
- Tickets (2026-12-12, ADR 0114): `.wishList` columns of at least 220px, two on a phone (46%); `--ticket-gap` 26px across, 36px down. Picture height 168px (`.wishPicture`).
- Ticket colours: `--color-ticket`, `--color-ticket-ink`, `--color-ticket-muted`, `--ticket-shade`, `--ticket-rail` in `src/app/globals.css`, per theme.
- Motion: tilt 1.2deg on hover (`.wish:hover .ticket`), printing 900ms (`wish-print`), stub 250ms wait + 700ms (`wish-tear`; keep `TEAR_MS` in `wishes-panel.tsx` at their sum).
- Edges: nicks 6px, teeth 10px wide (`.ticketPaper`, `.stubPaper`).
- Hover names: `.wishes [data-says]::after`; on a ticket they float above.

## Read-back beside what is typed (2026-12-11)
`.readField` in `garment-create-form.module.css`: the collection as it was understood ("2026 春夏"), at the right end of the box.

## The record's edge and neck label (2026-12-11)
`src/features/garments/components/closet.module.css`
- Thickness: `--panel-edge` on `.detailPanel` (5px); its steps of colour are the five solid lines of the `box-shadow`, the last one is the lit rim.
- Label: `--label-drop` how far it hangs (46px), `--label-seam` how far under the crease the stitches run (6px); cloth and thread are `--cloth` and `--thread` on `.neckLabel`.
- Stitches: the 9 x 5px tile in `.neckLabel::before` (thread `#9b927e`, its light, shade and two holes).
- A maker's name over 14 letters is set smaller on two lines (`data-long`).
- Room above the panel for the close button: the 68px in its `max-height`.
- Timeline: `.timeline` (236px at most, then it scrolls), 5px for each missing year, five at most.

Floating icon names (2026-12-12): `.named::after` in `src/components/reveal-label/reveal-label.module.css` sets the gap above the button (`bottom: calc(100% + 7px)`), padding and 160ms fade; the words come from `data-name`, kept the same as `aria-label`. The friends icon beside a look's name: `.lookTitle` gap in `look-showcase.module.css`.

## Studio: tool groups, saved looks, Try it on (2026-12-12)
`src/features/model-studio/components/look-showcase.module.css`, `src/features/try-on/components/try-on-view.module.css`
- Tool groups (try-on｜models｜piece photos｜video): `--group-gap` 18px; a 1px line, 20px tall, fading at both ends, in the middle of the gap (`.modeSwitch button[data-group-start]::before`, ink at 28%). Owner chose B of `docs/proposals/studio-rail-and-looks-samples.html`.
- Saved looks (owner chose C with D): no card or thumbnail boxes. The chosen look has a 2px bar at its left (`.lookActive`, 4px from top and bottom, ink from 22% to 78% and fading to nothing at both ends; owner chose 7 of `docs/proposals/look-bar-samples.html` in ink, 2026-12-12; slides with the spring) and its name in ink at 620; the others have muted names and pieces at 45% (`.thumbs`), full when pointed at.
- Try it on: the hanger alone, 52×44px (`.status .tryOn`); its name and the wait float 8px above it (`.tryOnTip`), shown at all times without a fine pointer.
- Saved-look thumbnails in the dark: `--cutout-rim` in `src/app/globals.css` (none in light; dark: a 1px rim at 40% and a 5px glow at 12% of the light ink), applied by `.thumb img`. Reuse it for other small cut-out pieces that sink into a dark page.

## Icon names (ADR 0115)
`src/components/reveal-label/reveal-name-tip.tsx`, `reveal-label.module.css`
- Floating name: `OPEN_DELAY` 300ms before the first, `COOL_DOWN` 400ms of warmth after one closes, `GAP` 7px above the icon (below it when there is no room). Look: `.tip` (ink, 8px corners, 0.72rem).
- Chosen item's name: opens 380ms on `cubic-bezier(0.3, 1.35, 0.5, 1)`, 7px from the icon (10px for `.labelAfter`), at most 14em.

## Compose: piece list, version A (2026-12-12)
`src/features/outfits/components/outfit-builder.module.css`; owner chose A of `docs/proposals/compose-archive-samples.html`.
- Top row (`.archiveTop`): a 36px magnifier, then the categories in one line. Opening the search animates the grid from `36px 1fr` to `1fr 0fr` over 320ms; the field gets the surface tint at 82%. It folds back on Esc, or on leaving it empty.
- Categories scroll sideways; each end fades 28px only while more lies past it (`filters-fade`, `mask-size` on the scroll timeline: 15% / 85% of the scroll).
- Piece list: no cards. Each piece has a ground shadow (`--ground-shadow` in `globals.css`: 9% ink in light, 45% black in dark; 12px tall, 22% in from each side, 6px blur) and its picture inset to 82% × 88%. Pointing at a piece lifts it 3px.
- Pick ring: 24px, top-right, 1.4px ring at 28% ink; shows the + on hover (always faint at 45% on touch screens); solid ink with a tick when picked.
- The list fades 40px at its top and bottom while there is more to scroll (`list-fade`, 8% / 92%).
- Saved looks: no box; a 1px line above it that fades out at both ends (`--color-line` from 18% to 82%), the menu text on the column's edge.
- Why `mask-size` and not registered `--fade-*` lengths: the CSS minifier turns `initial-value: 0px` into `0`, and the browser drops that `@property` rule.

## Calendar: looks to plan (2026-12-12)
`src/features/calendar/components/outfit-calendar.module.css`
- No boxes: looks are split by a 1px line (`--color-line` at 60%); thumbnails are 40px cut-outs with no tile, 6px apart, `--cutout-rim` in the dark.
- The look pointed at (or reached by keyboard) gets a 2px bar 10px from top and bottom, fading at both ends, that grows in 220ms. The bar hangs 14px into the gutter (`margin-inline-start: -14px`), so names stay on the heading's line.
- A planned or worn day (owner chose A of `docs/proposals/calendar-planned-samples.html`): one row per piece, a 40px cut-out then the name at 0.86rem (`.pieceList li`, 12px apart). The state is a 6px dot and its word, no pill. Remove is a bare 32px icon beside the name (4px gap) that tints `--color-danger` at 10% when pointed at; its name floats (`reveal.named`). Change look / open in Compose are bare 36px icons whose names float, the row 8px into the gutter.
