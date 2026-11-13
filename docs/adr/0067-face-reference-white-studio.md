# ADR 0067: Face reference and default white studio

Date: 2026-11-04

## Decision and authorization
Owner selected face photo + clothes with a white seamless studio, acknowledging the first-piece 5-credit option. This supersedes ADR 0066's Try-On-Max-only new-job pipeline. Mannequin generation remains intact.

New jobs start with Product to Model: face_reference, match_reference, fixed background_reference, full-length 3:4, 1k/balanced, JPEG, seed 42. Later garments use Try-On Max on the preceding output, preserving face/body/pose/background. A fixed bright white cyclorama reference plus prompt requests continuous wall/floor, soft lighting, subtle contact shadows and no props/frame/hard horizon. It is not a white JPEG flattening workaround. Face-only references do not establish real body measurements; the UI explicitly says body proportions are generated.

## Compatibility and operational limits
New cache prefix photo2-white-studio| hashes portrait prompt, background bytes, face, product bytes and garment prompts. Existing photo1 jobs retain their saved prompts and Try-On Max behavior; both namespaces are excluded from mannequin advancement. Private storage, quota, concurrency guards and cleanup policy remain unchanged. No schema/dependency change or Agent API migration.

Owner-approved provider cost at documented 1k/balanced: Product to Model 2 credits plus face_reference 3 credits; subsequent Try-On Max 2 credits each. Existing quota counts a requested look, not provider credits. No additional automatic background edit or hidden retry is added.

## Evidence and verification
Official sources reviewed 2026-11-04: [Product to Model](https://docs.fashn.ai/api-reference/product-to-model), [Try-On Max](https://docs.fashn.ai/api-reference/tryon-max), [Agent Images](https://docs.fashn.ai/api-reference/agent-images), and the supplied [article](https://fashn.ai/blog/fashn-agent-api-getting-started). Product to Model directly supports face/background references; Agent Images uses a separate experimental endpoint and variable operation billing, so is not used.

Mocks verify actual outgoing fields, backdrop dimensions/brightness, subsequent model-image chaining, cache isolation, legacy jobs and existing permission/quota/concurrency/cleanup behavior. No paid inference or authenticated cloud end-to-end run is implied. Visual face likeness, product fidelity and white-studio consistency require live review.
