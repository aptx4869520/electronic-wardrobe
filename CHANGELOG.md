# Changelog

All notable project changes are recorded here.

## Unreleased

### Fixed

- Stopped filtered Compose garment rows from stretching to the archive height and replaced full-card selected frames plus blue focus outlines with compact neutral state and focus feedback across the workspace and save dialog; interaction no longer thickens existing black rules.
- Unified the Compose fitting stage and its Save look, Clear, and selected-piece area on one continuous surface to remove the visible background split around the actions.
- Completed the live localhost logout path and verified the cleared session cannot reopen Profile.
- Rejected backslash and encoded-backslash login return paths so authentication cannot redirect outside the current origin.
- Kept Garment Detail keyboard focus cycling inside the native dialog in Chromium.
- Restored Compose focus to the active garment filter when removing a selected item whose picker control is hidden.
- Added the current-page indicator to the authenticated Profile header action.
- Corrected Firebase Admin private-key newline encoding in local environment setup and verified the resulting server credential without exposing its value.
- Restored the Circle/Grid control on narrow Closet screens by moving the same control into the stage when its header portal is hidden.
- Sanitized recorded-look garment IDs against the owner-scoped archive before serializing the Outfit workspace to the client.
- Announced automatically replaced garments during Outfit Builder category conflicts and aligned the document language with the English interface.
- Kept Closet, Compose, and Profile discoverable in the narrow-screen header instead of hiding the entire primary navigation.
- Made browser Back close garment detail and Forward reopen it by deriving modal selection from URL state.
- Canonicalized empty, duplicate, unknown, or inaccessible garment `item` queries without exposing lookup details.
- Moved garment detail to a native dialog with background inertness, focus containment, scroll locking, focus restoration, safe-area spacing, and visible keyboard focus.
- Isolated production build output from the running development preview so validation builds cannot invalidate live CSS chunks.
- Restored Next.js native CSS Modules handling; the previous catch-all Turbopack loader emitted styles but removed every component class mapping from rendered HTML.
- Removed the homepage navigation rule and solid Hero bottom strip so the lead image fills the entire first viewport.
- Removed the homepage Hero index copy and counts, leaving one elongated semi-transparent archive arrow aligned to the right.
- Reduced the homepage archive arrow to half length and lowered its resting opacity.

### Added

- Client-side Compose search across garment name, brand, color, material, and category with result counts and an accessible empty state.
- Connected the development Firebase project and live-verified Google sign-in, demo-owner authorization, protected Profile rendering, and session persistence after reload on localhost.
- Firebase Google login with a same-origin ID-token exchange, verified HttpOnly session cookie, real logout, and fail-closed demo-owner mapping.
- A minimal `/login` Quiet Canvas surface with explicit loading, cancellation, configuration, domain, network, and account-link states.
- Server authorization for `/profile`, including a fast cookie-presence proxy check and verified owner resolution before repository reads.
- ADR 0005 documenting identity, session, owner mapping, Vercel environment, and deferred Firestore boundaries.
- A versioned `LocalStorageOutfitRepository` implementing the existing Outfit contract for real same-browser reload persistence.
- A validated create-only `saveOutfit` service and on-demand native naming dialog with read-back confirmation, failure feedback, and focus restoration.
- Quiet Canvas Compose layout with a fixed layered preview, compact selected-piece controls, image-first garment picker, and saved-look loader.
- A Server-first `/outfits` workspace with an accessible 2D fitting table, category replacement rules, and recorded-look starters.
- A repository-backed `/profile` collection colophon with monogram fallback, derived archive counts, and recorded outfit previews.
- A complete Landing → Closet → Garment detail → Compose → Profile navigation path.
- URL-backed garment detail selection through `/closet?item=<garment-id>`, including direct-link and reload restoration.
- Separate reusable garment detail content and modal-container modules for a future independent detail page.
- An owner-scoped garment access service that keeps repository reads and accessible-item resolution outside presentation components.
- ADR 0003 documenting the `v0.1` query-backed modal and the deferred Intercepting/Parallel Routes migration.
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

### Changed

- Moved Compose Clear beside Save look as a neutral secondary control and softened the primary action with rounded corners, subtle highlight, and elevation while releasing more height to the canvas.
- Re-spaced the Compose canvas into deterministic category-specific flat-lay zones with outerwear left of tops, bottoms and footwear continuing downward, and accessories at right; replaced the garment picker's blue focus outline with a neutral ink focus state.
- Removed the three secondary homepage text links and the home footer so the landing sequence ends on an uninterrupted black field; moved the Hero support line into that final field and aligned the arrow-free Log in action symmetrically with the EW—01 mark.
- Reduced Compose to functional copy, returned the larger Look canvas to the left, and placed the compact searchable garment archive at right.
- Reduced the central Header navigation to Closet and Compose; the right edge now resolves to Log in or Profile and remains available on narrow screens.
- Added a real Profile logout action while keeping Model and Social absent until they have real routes and data contracts.
- Replaced Outfit Builder's three-column archive/canvas/ledger and fake Review state with the two-column Quiet Canvas and a real `Save look` mutation.
- Removed the shared footer from Compose and Profile to keep both product surfaces focused.
