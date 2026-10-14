# Image import consistency and guided upload specification

Status: accepted 2026-10-15 for PostgreSQL and Supabase Storage. Ported from the Firestore trial
(`feature/firebase-private-data`, `f06e124`), where M2–M3B of this contract were implemented and
tested; that code is ported, not merged ([ADR 0007](./adr/0007-return-to-postgresql-after-firestore-trial.md)).
Storage, authorization, and the upload workflow are defined in [MEDIA_ARCHITECTURE.md](./MEDIA_ARCHITECTURE.md)
and [ADR 0009](./adr/0009-use-supabase-storage-for-garment-images.md). This document does not select
an AI provider, retain raw source photos, or authorize route or cloud changes.

This specification consolidates the earlier product discussions on image normalization, guided
photography, and upload UX. Where those discussions assumed Firestore, Firebase Storage, or
Storage Security Rules, this document and the ADRs above take precedence.

## Outcome

Complete one reliable private 2D import path before adding background removal, thumbnails, 360°,
or 3D. Local preparation is separate from remote persistence, so a member inspects the selected
source and the normalized candidate before any database or storage write.

> A selected photo is import input. A confirmed normalized WebP is the current wardrobe display
> asset. They have different lifetimes even when they originate from the same pixels.

This prevents uploading before consent, treating an unconfirmed preview as durable data, and later
confusing AI-derived catalog assets with the member's source photo.

## Current state on this branch

- Closet cards, circle items, detail heroes, and thumbnails use square containers with
  `object-fit: contain`. The visual target is a square display surface, not a 3:4 canvas.
- Closet still renders local mock `imageUrl` cutouts. No route uses PostgreSQL or Storage yet.
- The garment repository reports a `ready` front asset as `primaryMediaId`; no upload path exists.
- The trial's preprocessor, prepare/commit service, and `/closet/new` guided path are the porting
  source for the steps below.

## Two meanings of normalization

### Layer A — ingestion normalization (mandatory baseline)

1. Validate declared MIME against bytes.
2. Decode the file and apply browser-supported orientation.
3. Enforce centralized byte, pixel, and output limits.
4. Preserve aspect ratio and never upscale.
5. Encode a bounded WebP, stripping source metadata through re-encoding.
6. Compute output SHA-256 and return dimensions and byte size.

Browser WebP encoders are not byte-identical across engines; real-browser fixtures are required
before claiming codec compatibility.

### Layer B — catalog visual normalization (deferred enhancement)

Layer B creates the uniform catalog look:

- optional background removal;
- foreground and bounding-box detection;
- fixed square canvas composition;
- category-aware scale and position presets;
- manual zoom and position adjustment;
- original/processed comparison and derived variants.

Layer B is not implemented and must never be described as such. It stays optional until
representative real garments prove acceptable silhouette, color, texture, transparency, performance,
and cost. A Layer B failure falls back to the Layer A candidate and never blocks garment creation.
Layer B is non-generative: it may remove background and reposition, but must not invent or alter
garment shape, color, material, or details.

## Source-photo policy for the MVP

- The selected raw file stays only in browser memory during the import session.
- A local object URL may be used for preview and must be revoked on replacement, cancel, completion,
  and unmount.
- Cancel before confirmation causes zero database rows and zero stored objects.
- Confirmation persists only the Layer A normalized display WebP.
- "Use original" means keep the source composition and background but still pass through Layer A; it
  never uploads unvalidated original bytes.
- Do not persist filenames, EXIF/GPS metadata, object URLs, or signed URLs.
- Long-term original retention is a future opt-in decision requiring a concrete feature, privacy
  wording, deletion semantics, quota and cost evidence, and explicit source/display lineage.

## Prepare / confirm / commit boundary

```ts
interface PreparedCoverCandidate {
  readonly candidateId: string;
  readonly previewUrl: string; // local and revocable; never persisted
  readonly contentType: "image/webp";
  readonly byteSize: number;
  readonly width: number;
  readonly height: number;
  readonly sha256: string;
  readonly processorVersion: 1;
  // The normalized bytes remain behind the application boundary.
}
```

Invariants:

- `prepareCover` performs no server call and no write.
- Prepared bytes cannot be replaced by caller-supplied bytes during commit.
- Selecting a different source invalidates the previous candidate and creates a new candidate ID.
- Confirmation creates one operation ID; retries of the same confirmed candidate reuse it.
- A new source or edited candidate requires a new operation ID.
- Workspace, provider, storage key, and signed URLs stay internal to the server.
- Refreshing the page discards an uncommitted candidate; the MVP does not resume a local draft.
- Commit runs the begin → direct upload → finalize workflow in MEDIA_ARCHITECTURE.md.

An in-memory candidate registry is enough for the first path. Do not add IndexedDB, a queue, a
worker service, or a drafts table until a concrete resume requirement exists.

## Guided upload state model

```text
idle
  -> validating
  -> preview
  -> saving
  -> completed

validating -> failed-preparation -> retry or choose another file
preview    -> idle               -> cancel/discard
saving     -> failed-save        -> retry same operation ID
```

- Never show a fabricated percentage; use descriptive stages or an indeterminate indicator until the
  adapter exposes real transferred-byte progress.
- Disable duplicate confirmation while saving.
- Preparation errors and persistence errors are distinct; only persistence retry reuses the
  operation ID.
- Label the source and normalized previews. Do not label the baseline candidate "AI processed".
- If garment creation succeeds but cover commit fails, keep the garment with no cover, show a
  recoverable retry, and do not silently delete the garment.
- Navigation or cancel during saving must not assume failure; re-enter through the idempotent
  operation and reconciliation.

## Guided photography content

Guidance is configuration owned by the garment feature, not literals scattered through components.
It uses the existing category IDs:

| Category ID | Guidance emphasis |
|---|---|
| `tops` | Full neckline and sleeves; flat lay or hanger |
| `outerwear` | Full front outline and length; flat lay or hanger |
| `bottoms` | Waist through hem fully visible; flat lay |
| `dresses` | Full hem and silhouette; flat lay or hanger |
| `footwear` | Pair together; slight top angle; preserve full shape |
| `accessories` | Isolate one item; preserve handles and outer contour when applicable |

There is no separate `bags` category; bag guidance belongs under `accessories` until the category
model deliberately changes.

Five core principles (shown as the full guide):

1. **One item** — photograph one garment at a time.
2. **Clear background** — plain and contrasting with the garment; white is not required, and dark
   garments need a light background and vice versa.
3. **Full frame** — the whole garment in view with space around it.
4. **Soft light** — even light without harsh shadows or blown highlights.
5. **Straight angle** — from the front or directly above, minimizing perspective.

Progressive disclosure:

1. Always show one short tip near file selection.
2. Offer a keyboard-accessible guide dialog or drawer with good/avoid photo pairs.
3. Do not force the full guide on every upload; first-time emphasis is allowed, never blocking.
4. Later quality checks may show non-blocking, issue-specific suggestions; uncertainty never
   prevents saving.

Good/avoid examples are a separate content checkpoint using project-owned or properly licensed
matched photos; placeholders are not final evidence.

## Visual consistency baseline

Until Layer B exists:

- preview inside the same square, neutral surface used by Closet;
- show the full Layer A image with `contain`;
- do not crop, stretch, fabricate missing pixels, or claim subject-size normalization;
- keep the 2400px maximum-edge ingestion policy until real-browser fixtures justify a fixed canvas
  or a smaller rendition;
- guidance, complete framing, the neutral surface, and confirm-before-save are the consistency
  controls available now.

A fixed square pixel canvas is deliberately not added: padding a rectangular photo into a square
without a subject mask does not normalize garment scale or background.

Limits named precisely: decoded source ceiling 40 megapixels; persisted output at most 2400px per
edge, at most 5.76 megapixels, and at most 10 MiB.

## Error and fallback contract

| Failure | User-visible result | Remote effect |
|---|---|---|
| Unsupported, corrupt, or oversized source | Explain the violated limit; choose another file | None |
| Browser decode or WebP unavailable | Explain the browser limitation; never upload unverified bytes | None |
| Optional future background removal fails | Use the Layer A candidate or retry | Baseline save not blocked |
| Begin or upload definitively denied | Show save failure; the same candidate may retry after correction | Asset `failed`, recoverable |
| Upload or finalize result ambiguous | Show a retry/reconcile action, not "definitely failed" | Reuse operation ID |
| Replacement cleanup fails | New cover stays successful; no destructive rollback | Old asset private in `deleting` |

## Browser evidence required before calling 2D import complete

- orientation-6 JPEG renders upright with expected dimensions;
- PNG alpha remains transparent in the normalized WebP;
- JPEG, PNG, and WebP work from file selection; desktop drag-and-drop uses the same path;
- MIME/signature mismatch, corrupt bytes, source size, decoded pixels, and output size give
  understandable errors;
- cancel before confirmation creates no row and no object;
- save retry reuses the operation ID and does not duplicate assets;
- a mobile viewport can choose or capture a photo and reach preview without layout breakage;
- keyboard focus, labels, dialog close, and error announcement are usable;
- login, own garment and photo, second device, and second-account denial on signed read URLs.

Chrome is the minimum local evidence. Do not claim Safari or iOS compatibility without running there.

## Deferred decision gates

### AI and background removal

Do not select Cloudinary, remove.bg, or a browser model yet. A later evidence-based spike compares
current official documentation, output rights, commercial and model licensing (for example AGPL
terms of browser libraries), privacy and data retention, API-secret placement, mobile performance,
Vercel execution limits, pricing, failure semantics, and representative garment quality. The test set
includes black and white garments, long outerwear, wide bottoms, footwear, fuzzy material,
mesh or semi-transparent material, and complex backgrounds; succeeding on clean pre-cut assets is
not a pass.

### Original retention

Retain originals only after answering which product action needs them, how long they live, whether
members can delete or export them, how source and derivatives share a lifecycle, how quota is
enforced, and the measured storage and egress cost.

### Thumbnails and category presets

Add a list thumbnail once list pages are measured; with the free plan's 5 GB egress this is likely
needed before real usage. Add category composition presets only after foreground detection or manual
framing exists and the square UI is measured with real photos.

## Incremental order

Follows the steps in MEDIA_ARCHITECTURE.md:

1. Asset metadata and repositories.
2. Supabase Storage adapter against local Supabase.
3. Port the preprocessor and the prepare/commit/discard service onto begin/upload/finalize.
4. Port the guided `/closet/new` path: configured guidance, labelled source and candidate previews,
   confirm before write, indeterminate saving, separate preparation and persistence errors, RWD,
   native form/file/dialog semantics, live status, and visible focus.
5. Run the browser evidence matrix above; only then describe 2D import as complete and move Closet
   off mocks.
6. Optional Layer B research: compare background-removal approaches with primary sources and real
   garments, then decide whether to proceed, retain originals, or keep Layer A photos as the result.
