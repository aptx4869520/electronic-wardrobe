# ADR 0108 — Studio tool navigation and remaining FASHN image tools

Date: 2026-11-27. Owner explicitly requested the remaining Studio functions, a mannequin-centered ICON rail, existing points/margin/refund rules and separate outputs. Supplements ADR 0104/0106; no schema or dependency change.

## Interface and flow
The toolbar uses the same columns/max-width/gap as the mannequin workspace, so its first-column center matches the mannequin stage. Twelve distinct ICON entries: mannequin/photo try-on, create/swap model, face swap, packshot, edit, crop, reframe, upscale, background removal and video. Desktop labels reveal to the right; touch labels stay readable. The rail remains one line and scrolls internally when necessary.

URL: `/model?tool=generate&action=<kind>`; unknown actions fall back to edit. Leaving tools clears action; existing native history safeguards remain. Uploaded source stays mounted across tool switches. A completed background job redirects only while its Studio workspace is active on /model, avoiding unwanted navigation after the member leaves. Model creation works without a source, with a required description, portrait 3:4 default and optional face reference. Existing saved photos expose the same tools. Outputs and uploaded face references remain private Library originals/results, with automatic categories. Existing video service and its prices are reused unchanged.

## API and prices (official docs verified 2026-11-27)
- Model Create: https://docs.fashn.ai/api-reference/model-create
- Model Swap: https://docs.fashn.ai/api-reference/model-swap
- Background Remove: https://docs.fashn.ai/api-reference/background-remove
- Agent Images: https://docs.fashn.ai/api-reference/agent-images
- API credit price: https://help.fashn.ai/plans-and-pricing/api-pricing

Direct model-create/model-swap use balanced, one image, explicit 1k/2k: 2/3 API credits → 4/6 website points. Optional face_reference adds 3 credits → 6 extra website points (10/12 total). Model creation requests white seamless studio background by default. Background removal is 1 credit → 2 points and separately stores an alpha PNG, including matching download extension. VIP remains uncharged.

No independent Face Swap endpoint is documented in the current API reference. Face swap and Packshot therefore use Agent Images, fixed task instructions, fast/1k, one requested generation, maximum eight documented operations. Reserve 12 points; actual total credits 1..8 settle to max(2,ceil(1.5*credits)), refund remainder through the existing atomic ledger. This follows the owner's previously approved bounded Agent settlement. It is not a claim that the Agent always performs exactly one operation. Successful final output must be generate-image, HTTPS FASHN CDN, with known bounded usage. Unknown usage/unexpected result fails/refunds; operator may bear provider anomaly costs. No automatic restart.

Margin basis unchanged from ADR 0104: planning NT$2.475/API credit, cheapest normal Pro annual revenue NT$3.699/site point. New fixed tools exceed 55% generation-cost contribution; Agent worst case eight credits/twelve points is about 55.4%. This excludes overhead, tax and payment costs; planning FX is not a live quote. December provider pricing changes should be rechecked before changing prices.

## Authorization and storage
Sources and face references resolve only within authenticated workspace, ready/private namespace/path and valid raster limits, before any reservation. No user-supplied remote URLs. Input requests contain stable photo IDs only. New outputs reuse `photo-tool1|kind|source-or-null|hash` and immutable originals. Background PNG retains alpha; other operations save JPEG. Existing compare-and-set completion and atomic settlement/refund remain authoritative. Source and face-reference bytes are never written to logs.

## Verification boundary
Contract/service tests cover direct request shapes, entitlement/source/reference checks before charge, fixed/variable pricing, original retention, PNG alpha, start/terminal failure, duplicate settlement, VIP and Agent usage/host/tool bounds. Browser uses actual components on a temporary local route, removed before final build. No paid FASHN generation, production migration/deploy or signed-in paid end-to-end quality verification.
