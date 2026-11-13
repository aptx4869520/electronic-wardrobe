# Media architecture

Status: design accepted 2026-10-15 for PostgreSQL and Supabase Storage ([ADR 0007](./adr/0007-return-to-postgresql-after-firestore-trial.md),
[ADR 0009](./adr/0009-use-supabase-storage-for-garment-images.md)). Ported from the Firestore trial's
media architecture (`feature/firebase-private-data`, `f06e124`), whose provider-neutral decisions
were implemented and tested there. On this branch: the `assets` and `garment_assets` tables exist and
the garment repository reads the cover; no bucket, upload code, or route exists yet.

## Outcome

Build the product around one private 2D cover image per garment. Keep 360-degree spins and 3D models
as optional, separately versioned presentations that always retain the 2D cover as a fallback. Store
image bytes in a private Supabase Storage bucket behind a media object-store adapter, so a later
asset can live in another provider without changing garment UI or rewriting existing records.

This is a logical split between Garment Management and Media Management inside one Next.js
application. It is not a reason to add a second backend, worker, queue, or microservice to the MVP.

## Questions that constrain the design

1. If a signed URL expires or changes, can a garment still find its image? It must: PostgreSQL stores
   a provider and an opaque storage key, never a URL.
2. If a replacement upload fails halfway, does the garment lose its last working image? It must not:
   switch the cover only after the new asset is ready.
3. If another provider is introduced later, must every object move first? It must not: reads route by
   each asset's `storage_provider`, so providers may coexist during migration.
4. If 360-degree or 3D work proves too expensive, is the wardrobe still complete? It must be: 2D is
   the required product path and permanent fallback.
5. Does another account gain access by guessing an object key? It must not: the bucket is private, and
   only the server issues signed URLs after checking the session and workspace.

## Data model

The tables come from migration `20261011130000_data_platform_foundation.sql`:

```text
assets                         one stored object
  id                           asset_<uuid>
  workspace_id                 ownership boundary
  storage_provider             "supabase-storage" (closed set; add values only with an adapter)
  storage_key                  opaque provider-relative key, unique per workspace and provider
  mime_type                    "image/webp" for covers
  byte_size
  checksum                     SHA-256 of the normalized bytes
  lifecycle_state              pending | ready | failed | deleting
  created_at, updated_at

garment_assets                 how a garment uses an asset
  workspace_id, garment_id, asset_id
  role                         front | back | view   (front = the cover)
  display_order
```

Same-workspace foreign keys make it impossible to attach another workspace's asset to a garment.
A unique index allows at most one `front` and one `back` per garment. The garment repository exposes
the `ready` front asset as `primaryMediaId`.

Columns the first upload checkpoint must add in a new migration (not yet applied): `width`, `height`,
and `processor_version` on `assets`. Add each only with the code that writes and validates it.

A ready asset and its object key are immutable. Replacing or reprocessing a cover creates a new asset
and switches the `front` row; the old asset stays private in `deleting` until cleanup removes it. A
nested logical-media/version tree was considered and deferred until one logical asset genuinely needs
several retained renditions.

Object keys are created only by the server adapter:

```text
workspaces/{workspaceId}/garments/{garmentId}/assets/{assetId}/v1/display.webp
```

Do not store bucket names, signed URLs, local `blob:` URLs, SDK metadata, or original filenames. The
MVP does not keep the original upload; it keeps the normalized display image. An originals policy is
added only when a concrete editing or reprocessing feature needs it
(see [IMAGE_IMPORT_CONSISTENCY.md](./IMAGE_IMPORT_CONSISTENCY.md)).

## Application boundary

Product components see one narrow current-member service, unchanged from the trial:

```ts
interface CurrentMemberGarmentMediaService {
  prepareCover(source: Blob): Promise<PreparedGarmentCoverCandidate>;
  discardPreparedCover(candidateId: string): void;
  commitCover(input: {
    garmentId: string;
    operationId: string;
    candidateId: string;
  }): Promise<{ cover: GarmentCover; cleanupPending: boolean }>;
  readCover(garmentId: string): Promise<GarmentCoverPayload | null>;
  removeCover(garmentId: string): Promise<{ removed: boolean; cleanupPending: boolean }>;
  reconcile(garmentId: string): Promise<{ cleaned: number; remaining: number }>;
}
```

No method accepts a user, workspace, provider, bucket, storage key, or URL. Preparation runs in the
browser; every remote step is a server call (Route Handler or Server Action) that derives the
workspace from the verified session. Internally:

- `ImagePreprocessor` (browser) — detects, decodes, orients, resizes, re-encodes, and hashes an image.
  Port the trial's implementation unchanged.
- `MediaObjectStore` (server) — provider adapter: create signed upload URL, verify a stored object,
  create signed read URLs, delete by validated internal reference. Supabase Storage first.
- `AssetRepository` (server, PostgreSQL) — creates and transitions `assets` rows, scoped to the workspace.
- `GarmentCoverLinkRepository` (server, PostgreSQL) — switches the garment's `front` row in a
  transaction.

The service-role key is used only inside the server adapter. The browser never receives it, an
object key, or a bucket name; it receives a single-use signed upload URL and short-lived read URLs.

## Image preprocessing policy

All limits live in one `MEDIA_POLICY` configuration and are covered by tests:

- Accept source JPEG, PNG, and WebP only. Reject SVG, animated GIF, HEIC, video, archives, and model
  files in the 2D workflow.
- Inspect file signatures and perform a real decode; never trust only the filename or declared MIME.
- Reject empty or corrupt images, more than 20 MiB of source bytes, more than 40 megapixels decoded,
  or an output above 10 MiB (well under the Supabase free plan's 50 MB file limit).
- Apply EXIF orientation, do not upscale, limit the longest edge to 2400 pixels, then re-encode to
  WebP near quality 0.82. Re-encoding removes EXIF and GPS metadata.
- Preserve alpha. If the runtime cannot produce the required WebP output, fail with a clear
  unsupported-browser error rather than upload unverified bytes.
- Compute SHA-256 of the normalized output.

Client preprocessing improves UX and cost; it is not authorization. The server enforces session,
workspace, garment ownership, allowed type, size ceiling, and the exact object key.

## Upload, consistency, and retry workflow

PostgreSQL and Storage cannot commit atomically. The service owns an explicit state machine keyed by
an idempotent `operationId`.

### New or replacement cover

1. **Prepare (browser).** Validate and normalize the image. No remote call.
2. **Begin (server).** Verify the session and workspace, confirm the garment belongs to it, check the
   per-object limits (and later the workspace quota), then insert a `pending` asset whose ID is
   derived from `operationId`, or reuse it on retry. Return a signed upload URL for that asset's exact
   key.
3. **Upload (browser).** Send the prepared bytes directly to Storage with the signed URL. Bytes never
   pass through a Vercel function.
4. **Finalize (server).** Confirm the object exists with the expected size and type (and hash where
   practical). In one transaction: compare the current cover with the one captured at begin, mark the
   asset `ready`, switch the `front` row, and mark the replaced asset `deleting`.
5. **Clean up (server).** Delete the replaced object idempotently, then its asset row.

A retry reuses the same operation, asset, and key. Definitive input or permission failures mark the
asset `failed`; ambiguous network failures leave it `pending` because the object may already exist.
A cleanup failure leaves the old object private and unreferenced in `deleting` for `reconcile()`
rather than invalidating the new cover. Product reads return only `ready` assets. No background queue
yet: retry from the initiating screen and keep a small development cleanup command.

Unlike Storage Rules in the trial, the finalize step is trusted server code, so it can verify the
stored bytes instead of trusting the client's claimed size and hash.

### Removal

In one transaction, delete the `front` row only if it still targets that asset and mark the asset
`deleting`. Then delete the object idempotently and remove the asset row. If object deletion fails,
the garment stays valid and cleanup can be retried. Deleting a garment cascades its `garment_assets`
rows; its objects must be queued for the same cleanup, never left as unreferenced files.

### Reads

List and detail pages request signed read URLs from the server for the `ready` assets they display,
in one batch per page. URLs are short-lived, never stored, and re-requested when they expire.

## Background removal and display images (ADR 0011, implemented 2026-10-15)

The implementation differs from the original cover-only plan in three places:

- **The browser uploads the photo, not the final image.** It decodes, orients, and resizes the photo
  to a 2048 px JPEG (EXIF and GPS dropped) and PUTs it to `.../{role}/{assetId}/source.jpg`.
- **Finalize processes it on the server.** `garment-image-upload.ts` verifies the stored object, sends
  a 10-minute signed read URL to Replicate (or, when Storage is local and unreachable from the
  internet, a JPEG data URI under 1 MB), cleans the soft alpha, trims to the garment, and frames it as
  a square transparent WebP (max 1280 px) at `.../display.webp`, matching the demo cutouts and the
  1 × 1 3D card. If removal is unavailable the photo is framed the same way (`photo-v1`) and the
  fallback is logged with `console.warn`. The source object is then deleted.
- **Front and back.** Both roles use the same flow; `garment_assets` holds at most one of each.

Cost guards: 60 uploads per member per rolling day (counted from `assets.created_at`), and the
remover's 45 s budget honours Replicate's `retry_after`. Replicate throttles to 6 predictions per
minute (burst 1) while the account balance is below US$5.

## Quotas and cost

Per-object limits (type, bytes, pixels) apply from the first upload. A per-workspace quota becomes
enforceable at the begin step by summing `byte_size` of the workspace's non-deleted assets. Set the
numbers from measured usage and the plan's limits before opening registration publicly, together
with budget alerts in the cloud setup checkpoint. See ADR 0009 for the checked plan limits.

## 360-degree and 3D boundary

The 2D cover remains the accessible, low-bandwidth fallback. Do not add frame arrays or model fields
to every garment now. When a real experiment begins, add an optional, versioned presentation table
that references ready assets:

```text
garment_presentations
  id, workspace_id, garment_id
  type              spin-360 | model-3d
  status            draft | ready | failed
  fallback_asset_id the 2D cover
  version
  # spin-360: ordered frame assets (join table); model-3d: model asset plus poster asset
```

A spin is published only after every frame is ready. Start with a 12-frame feasibility test on a few
garments; consider 24 only if capture consistency, upload time, mobile memory, and smoothness pass. A
model experiment starts with one GLB plus the 2D poster. Model MIME and size limits belong to that
feature, never to the 2D image allowlist.

## Migration risks

- No cloud data exists yet on either branch, so nothing must be migrated from Firebase Storage.
- Local mock `imageUrl` records are demo fixtures, not stored assets; the route cutover needs an
  explicit seed or import decision.
- Adding a provider later: write new assets with the new `storage_provider`, keep reading old ones
  through their adapter, copy and verify before deleting any old object, and never assume an atomic
  cross-provider rename.

## Incremental implementation

Each step keeps routes unchanged until the cutover step.

Status 2026-10-15: steps 1–4 implemented on `feature/midterm-integration`; step 5 is the Preview
deployment with real phones.

1. **Asset metadata and repositories.** Migration for `width`, `height`, `processor_version`;
   workspace-scoped asset and cover-link repositories with integration tests (pending, ready,
   replacement, cross-workspace denial, cleanup state).
2. **Supabase Storage adapter.** Private bucket in local Supabase, signed upload/read URLs,
   verification, idempotent delete; integration tests against local Storage.
3. **Service and preprocessing port.** Port the trial's preprocessor and prepare/commit/discard
   service onto the begin/upload/finalize calls.
4. **Guided create path.** Port the trial's `/closet/new` flow
   ([IMAGE_IMPORT_CONSISTENCY.md](./IMAGE_IMPORT_CONSISTENCY.md)).
5. **Real-browser evidence**, then the Closet cutover from mocks.
6. **Optional presentations** (360-degree, then GLB) only after the 2D path is complete.


## Packshot upload revision (2026-11-04)

[ADR 0068](adr/0068-packshot-uploads-and-photo-guidance.md) supersedes automatic 851-labs/SAM processing when FASHN is configured. Packshot creates the flat-lay, then FASHN background-remove provides alpha. Source-aligned masks/hook trimming are skipped for reframed output; depth is estimated from the final cutout. Existing quota/scoping/fallback behavior is retained. Original uploaded bytes for new generative assets are privately retained at the asset prefix /original-source and removed with asset replacement/deletion, while the transient source upload is deleted. The sidecar has no public display URL or restoration interface. Optional Nano Touch up is a separate unchanged feature. New-piece maxDuration is 120s; confirm host support before deployment.
