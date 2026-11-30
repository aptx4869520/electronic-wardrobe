# ADR 0104 — Photo tools and a source-aware media library

Date: 2026-11-27. Owner requested implementation, original preservation, separate outputs, existing point/refund transactions, upload tools in Model and saved-result tools in Photos. Owner selected automatic categories (no folder table) and a 12-point reserve settled to actual API use for upscaling.

## Product flow
- Model keeps mannequin/photo try-on and adds Generate: upload an original, then edit, crop/reframe, upscale, or use the existing video generation panel.
- Photos lists photo and mannequin results together. Videos has a separate library; Categories filters try-on/mannequin/upload/edit/crop/reframe/upscale/scene. Generate links to Model.
- Tools sit in photo details. Existing reveal-label motion is reused; native touch behavior keeps labels readable. Pro/VIP may use AI tools and upload originals; ordinary crop is free for existing saved images. No new dependency or schema.
- Outputs are separate rows/objects. Original photo bytes and garment relationships are untouched. Transient request manifests are removed on terminal completion where storage cleanup succeeds.

## APIs, points and margin
Official references verified 2026-11-27:
- https://docs.fashn.ai/api-reference/edit
- https://docs.fashn.ai/api-reference/reframe
- https://docs.fashn.ai/api-reference/agent-images
- https://fashn.ai/pricing

Edit/reframe explicitly use balanced, num_images=1: 1k costs 2 FASHN credits and 4 website points; 2k costs 3 credits and 6 points. Ordinary crop uses sharp and costs zero. Upscale uses async Agent Images (fixed upscale-only instruction, fast/4k), not an undocumented single-task endpoint.

Financial planning assumptions retained from the product: API credit US$0.075, planning FX 33 NT$/US$ (not a live exchange-rate quote), NT$2.475/credit; the lowest ordinary pass point revenue is Pro yearly 7990/(180*12)=NT$3.699. This is generation-cost contribution before tax, payment, storage and operating costs, not net profit. First-month Standard promotion is not used as the Pro-tool revenue baseline.

Upscale reserves 12 points. For 1..8 reported API credits charge max(2,ceil(1.5*credits)), refunding the rest to its original pools (paid before plan). At one credit, charge 2 points (~66.5% generation-cost contribution); at eight, charge 12 (~55.4%). In fast mode the documented eight-operation ceiling bounds the planned cost at eight credits. Returned total credits include intermediate operations. Unexpected/missing usage or no actual image-upscale result is not charged as a successful upscale; the customer receives a failure refund. Such provider anomalies may still cost the operator; no automatic retry/start.

## Storage, authorization and settlement
- Reuse private try_on_looks with photo-tool1|<kind>|<source id>|<hash> keys and existing private photo object storage; no new table. Source id is resolved only inside the authenticated workspace, checked against kept-photo/mannequin namespaces and owned storage paths before reserving points.
- Existing claim locks the workspace and deducts the reserve once. Existing compare-and-set advance completes once. settledCost refunds the unused reserve in the SAME database transaction as completion. Full-refund upsert can raise a partial refund to the original spend, never beyond it; repeated operations remain idempotent.
- Cropping does not invoke an AI provider. AI failures use the existing failed-job refund. Transient polling/storage failures retry without another provider start/charge. Pending jobs resume from Photos, including another browser/device. Stalled jobs fail on polling after 45 minutes (Agent may run ~30 minutes).
- Results preserve private garment ids and are listed through the photo service. Mannequin-only lists now exclude own/scene/photo/video namespaces. Videos use the existing private look-videos bucket, with fresh signed URLs for download and workspace-checked retirement for deletion.

## Validation boundary
Unit tests cover parsing, margin bounds, actual cropping, original preservation, denied/cross-workspace input, fixed/variable prices, start/failure refunds, duplicate completion and adapter contracts. Local PostgreSQL rollback test verifies partial/full refunds, both credit pools and concurrent compare-and-set completion. Browser inspected actual components using a temporary dev-only preview route; that route was removed. No cloud migration/deploy or paid generation is authorized by this record. Live FASHN quality, charged credits and signed-in end-to-end upload remain unverified until an explicitly budgeted smoke test.
