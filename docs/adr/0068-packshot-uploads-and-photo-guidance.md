# ADR 0068: Packshot uploads and contextual photo examples

Date: 2026-11-04

## Scope and authorization
Owner requested FASHN Packshot instead of the current single-piece cleanup and approved making Packshot + transparent removal the default for every new front/back upload, acknowledging that Packshot's separate API price is not listed in the public API table and background removal adds 1 credit/output. Existing images are not rerun. Nano remains only in the separate optional Touch up feature; the former automatic uploader used 851-labs + SAM, not Nano.

## Processing contract
With FASHN_API_KEY, call /v1/run using model_name packshot, product_image, 1:1, 1k/balanced, PNG, one output and fixed seed. Request a complete, straight flat-lay without people/hangers/props, preserving product details and the server-recovered front/back side. Pass that output to background-remove; verify PNG alpha before normalizing to the existing square WebP display. SDK source confirms the packshot contract even though the dedicated documentation URL was unavailable.

A reframesSubject capability prevents source-aligned SAM masks and hook trimming from cutting a rearranged packshot. No SAM warm-up when FASHN is selected. Depth uses the final display; source/display ownership, daily upload limit and failed-processing photo fallback remain. No paid-start retries or automatic switch to another paid provider after failure. Without a FASHN key the previous remover remains available; no configured provider keeps the photo.

Packshot is generative and can alter garment details. Keep the source privately as original-source beside new processed assets, excluded from normal signed display reads; replacement/deletion cleanup removes this sidecar too. No restoration UI is added. The transient source key is still removed after finalization. No database or dependency change.

The two-stage adapter has a shared 75-second request/response deadline, bounded output download and safe errors. The new-piece route budget increases to 120 seconds to include optional depth/storage; production hosting must permit that duration. Local checks do not verify hosting limits.

## Photo guidance
Six quiet image icons next to the photography tips reveal illustrative examples on hover/keyboard focus or tap. Escape, outside press, blur, pointer leave, scrolling and resize dismiss them. Fixed position is clamped to the viewport. Use existing project garment imagery, not external stock or paid generations. Guidance assets are examples, not Packshot performance evidence.

## Sources and acceptance boundary
Reviewed 2026-11-04: [official SDK request schema](https://github.com/fashn-AI/fashn-typescript-sdk/blob/main/src/resources/predictions.ts), [Packshot help](https://help.fashn.ai/using-fashn/studio/packshot), [background removal](https://docs.fashn.ai/api-reference/background-remove), [API pricing](https://help.fashn.ai/plans-and-pricing/api-pricing). App and API credit prices are distinct; do not infer Packshot API charges from the App table.

Mock HTTP/storage tests cover request sequencing, side preservation, alpha verification, failure/timeout, no duplicate starts, mask exclusion and original sidecar cleanup. Desktop/mobile browser checks cover the actual guidance component. No real paid processing, cloud writes or quality comparison are performed in this checkpoint.
