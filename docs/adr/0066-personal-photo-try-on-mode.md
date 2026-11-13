# ADR 0066: Personal-photo try-on alongside the mannequin

Date: 2026-11-03

## Authorization and scope
Owner approved the proposal to switch Mannequin/My photo within MODEL and supplied a dual product/person import reference. This explicitly supersedes PROJECT.md’s earlier exclusion of own-body-photo try-on. Reuse saved looks and wardrobe items; allow a direct product upload for this try-on without adding it to Closet. Person upload/paste/drop is previewed locally first. The new mode is member-only, front-view initially, with its own photo/result controls. Existing mannequin sizing/back/preview behavior remains intact.

## Design and boundaries
MODEL owns the mode and selected look. Personal-photo UI owns temporary browser files and previews, a wardrobe picker and generation state. Switching modes preserves inputs for the current visit. Use real wardrobe images, no fake sample people or nonfunctional import actions. Native file inputs, paste events/clipboard and drop share the existing preparePhoto orientation/EXIF preparation. No external image URLs are accepted from the browser.

Explicit Try it on posts at most two prepared local files (person plus optional product), or a person plus owned garment IDs. Server rechecks session/workspace and garment/media ownership, decodes/re-encodes with bounded sharp limits, strips metadata and normalizes dimensions. Six-MB server-action limit, two-MB prepared files. No DB migration or dependency required.

## Generation and privacy
A separate personal-photo service uses FASHN Try-On Max for all referenced products in garment order, with person-specific prompts and no mannequin placement/cutout/head restoration. Reuse scoped try_on_looks and claim’s atomic member/site limits; photo jobs use photo1|content-hash identities, distinct from mannequin keys. Hash normalized person/product bytes and prompts so photos/outfits cannot reuse each other’s results. Generated results are owner-only signed reads, excluded from public outfit lookups and automatic share/profile/calendar actions.

Confirmed inputs and a small step manifest live under the owner’s private try-on job prefix while processing, to resume polls. Each provider start is reserved by a prediction-and-step compare-and-swap starting marker, preventing duplicate paid starts during concurrent polling. Finished/failed jobs remove temporary inputs/steps; output stays private. An abandoned pending job is cleaned when next checked after its timeout; no scheduled storage cleanup is installed in this checkpoint. No persistent person-photo gallery is added; browser photo selection lasts the current visit.

## Verification and operational boundary
Use fake provider/store/repository tests for content separation, quota refusal, ownership failures, sequential processing, concurrent starts, cleanup and foreign job IDs; no paid generation is inferred from successful mocks. Verify rendered dual import, local validation, paste/drop, wardrobe/look selection, mode persistence, desktop/mobile layout and error/progress/result states where feasible. Final evidence and limits belong in CURRENT_STATE. Cloud/DB writes, deployment, credentials and a real paid inference smoke test are not performed by this implementation checkpoint.
