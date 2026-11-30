# ADR 0109 — Models, scenes and reusable references

Date: 2026-11-27. Owner requested replacing Library's Photo tools tab with Models, plus Scenes and References, and choosing saved faces/clothes/backgrounds for generation. Supplements ADR 0104/0105/0108.

## Decision
Library sections are Photos / Videos / Models / Scenes / References. Generated `photo-tool1|model-create|...` results automatically belong to Models; ordinary transformations remain Photos. Scene/reference/model uploads use `library1|<scene|face|garment|model>|<content hash>` in the existing private media record/storage flow. No new table, dependency or charge. Upload entitlement remains Pro/VIP, matching existing photo uploads; existing saved media remains readable after downgrade.

Scenes shows seven existing server-drawn studio backgrounds plus private user uploads. References distinguishes face and garment uploads. Models and references can be selected inside Studio, face swap, and photo try-on. A generated full-body model starts from its saved image; a face reference goes through the existing face-to-full-body first step. Clothing references enter the upload-product path. Existing photo scene-change also gains the scene picker, retaining its existing price.

Model creation accepts a `backgroundId`: a known `studio:<id>` or a stable private image ID. The server accepts saved images only from the same workspace's ready `library1|scene|` records before reserving any points. Built-in references come from existing drawing code; custom scenes are read from private storage. FASHN Model Create receives `image_reference` plus explicit background instructions. This is generative scene guidance, not a pixel-identical background compositor. Existing new-photo try-on uses its supported background reference path. Default creation remains white seamless studio.

## UX and storage
One shared picker reads fresh signed URLs on open. ICON hover labels and responsive single-line navigation are retained. Section-keyed Library views avoid stale images when switching tabs. Selecting a scene/face/garment in Library opens the appropriate Studio with a stable ID; URLs never carry privileged signed URLs. Existing collections still share media references; preset scenes have no per-user row and cannot be deleted.

Private source bytes are normalized before upload, checked for image dimensions/size, and never overwrite a different original. Removing an uploaded reusable asset does not remove already-generated outputs. Source/reference validation and workspace-bound repositories remain authoritative; client asset IDs or URLs never grant access.

## Live-discovered compatibility fix
The local `garment-images` bucket allowed JPEG/PNG/WebP only, so transient JSON manifests failed before generation. Existing point refund worked (4-point reserve refunded). Migration `20261127134000_private_media_manifests.sql` adds application/json while leaving bucket visibility and ownership policies unchanged. Applied locally only. Verified bucket public=false and anonymous public read rejected. Production must apply this migration before deploying JSON-manifest workflows; no cloud state changed here.

## Evidence and limits
Paid API/service/ledger/storage evidence: [QA report](../qa/fashn-2026-11-27/README.md). All actual generations used synthetic adult identities or the existing garment guide. Material upload/list/selection-data tests use real local PostgreSQL and private Storage with a fixed authenticated test context; login remains unmodified and CAPTCHA was not bypassed. Browser visual checks use actual components with synthetic samples; full signed-in browser click-through is still unverified.
