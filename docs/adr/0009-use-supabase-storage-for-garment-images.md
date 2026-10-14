# ADR 0009: Use Supabase Storage for garment images

Date: 2026-10-15

## Status

Accepted by the user on 2026-10-15. Documentation only: no bucket, policy, cloud project, or
upload code exists yet. ADR number 0008 is reserved for the Landing title film (`feature/title-film`).

## Context

ADR 0007 made PostgreSQL the long-term data platform and left image storage to its own decision.
The image requirements come from earlier product discussions that assumed Firestore and Firebase
Storage: a private 2D cover per garment, client-side normalization before upload, browser-direct
upload without relaying bytes through Vercel functions, opaque storage keys instead of permanent
URLs, a replaceable storage adapter, and future quotas, thumbnails, 360-degree, and 3D media.

Authorization now lives in PostgreSQL: a verified Firebase session resolves to an application user
and an active workspace membership (ADR 0006). Firebase Storage Security Rules can check a Firebase
UID but cannot read PostgreSQL workspace membership, so keeping Firebase Storage would split
authorization into two models and block future shared workspaces.

## Options

| | Supabase Storage (selected) | Firebase Storage |
|---|---|---|
| Authorization | Next.js server checks session and workspace, then issues short-lived signed URLs | Storage Rules by Firebase UID, separate from workspace membership |
| Browser-direct upload | Yes, via a server-issued signed upload URL | Yes |
| Shared workspaces later | Supported by the same server check | Not expressible in Rules |
| Byte verification | A trusted server step can inspect the stored object before marking it ready | Rules cannot prove a claimed hash or dimension |
| Providers to operate | One (Supabase hosts data and files) | Two (Supabase data, Firebase files) |
| Reuse from the Firestore trial | Preprocessing and UI; upload/read adapters rewritten | Upload adapters and Rules largely reusable |

## Decision

- Store garment images in a **private** Supabase Storage bucket. No public bucket, no permanent
  public URL, and no Storage policy that grants access to anonymous or Supabase-authenticated
  roles: the product does not use Supabase Auth, so every object access is brokered by the server.
- The Next.js server verifies the Firebase session, resolves the workspace, checks that the garment
  belongs to it, records a `pending` asset, and only then issues a signed upload URL for that exact
  object key. The browser uploads the already-normalized bytes directly with that URL.
- A server finalize step confirms the stored object (size and type, and content hash where
  practical) before marking the asset `ready` and switching the garment's cover in one PostgreSQL
  transaction. Reads use short-lived signed read URLs issued after the same workspace check.
- The Supabase service-role key exists only in server code and environment variables. It bypasses
  RLS, so the server's workspace check is the authorization boundary, as ADR 0006 already states.
- Keep the provider behind a media object-store adapter and record `storage_provider` on every
  asset, so a later provider (S3, R2, or another) can be added per asset without rewriting records.
- The detailed model and workflow are in [MEDIA_ARCHITECTURE.md](../MEDIA_ARCHITECTURE.md); the
  import and guided-upload contract is in [IMAGE_IMPORT_CONSISTENCY.md](../IMAGE_IMPORT_CONSISTENCY.md).

## Facts checked on 2026-10-15

From <https://supabase.com/pricing> and the JavaScript reference for `createSignedUploadUrl`:

- Free plan: 1 GB storage, 5 GB egress, 50 MB maximum file upload, image transformations not included.
- Pro plan: from US$25/month with 100 GB storage and 250 GB egress included; overage US$0.0213 per
  GB of storage and US$0.09 per GB of egress; 100 origin images of image transformations included.
- `createSignedUploadUrl(path)` creates a signed upload URL for one path; it is valid for 2 hours.

Prices and limits change; re-check them before any cloud setup or budget decision. The upload
client call (`uploadToSignedUrl`), overwrite behavior, CORS, and signed read URL caching were not
verified here and must be checked against current documentation when the adapter is implemented.

## Consequences

- The Firestore trial's Storage Rules, Firebase Storage adapters, and UID-based object paths are not
  ported. Its preprocessing, prepare/confirm/commit service seam, guided upload UI, and test
  scenarios are ported onto server-brokered Supabase Storage.
- Upload becomes three calls (begin, direct upload, finalize) instead of one client SDK call.
- Per-workspace quotas become enforceable on the server at the begin step, using PostgreSQL totals.
- The free plan's 1 GB storage and 5 GB egress are small for an image product; list views will need
  a smaller rendition before real usage, and budget alerts belong to the cloud setup checkpoint.
- Earlier specifications that say "keep Firestore and Firebase Storage" are superseded by ADR 0007
  and this ADR. Agents must follow these documents, not pasted copies of those specifications.
