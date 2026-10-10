# ADR 0004: Use browser persistence for v0.1 outfits

Date: 2026-10-10

## Status

Accepted for `v0.1`; replace when authenticated cloud persistence is implemented.

## Context

Compose now needs a real create-and-reload workflow. The existing `Outfit` domain model and
`OutfitRepository.create()` contract already express the required mutation, but the mock adapter
stores records only in a process-local `Map`. That storage can disappear when a process restarts
and is not durable across Vercel Function instances.

Adding Firebase now would expand the milestone into authentication, security rules, cloud schema,
and deployment configuration. Writing JSON to the application filesystem would also be unsuitable
for Vercel. A Server Action backed by the existing in-memory adapter would look persistent during
one process lifetime without providing the requested durability.

## Decision

User-created `v0.1` outfits are stored by `LocalStorageOutfitRepository`, a versioned browser
adapter that implements the existing `OutfitRepository` interface. A client composition root
constructs the adapter. `OutfitBuilder` calls the `saveOutfit` feature service; it does not import
the concrete adapter or read and write local storage directly.

The service validates the name, owner-scoped garment IDs, duplicates, and category conflicts before
calling `create()`. Existing looks are never updated by this flow. Success is shown only after the
created record can be read back from the repository.

Server-provided seed looks and browser-created looks are merged by stable ID for Compose. Browser
records persist across reloads on the same browser and origin. The interface states this boundary as
"Saved looks stay on this device."

## Consequences

- Saving, reloading, and loading a created look are real browser data operations.
- The implementation remains deployable as a static Next.js route on Vercel and does not depend on
  process memory for user-created records.
- Browser-created looks are not available across devices, browsers, cleared site data, or origins.
- The Server-rendered Profile cannot include browser-created looks; it continues to show repository
  seed data until a shared cloud adapter exists.
- Concurrent writes from multiple tabs are not coordinated in `v0.1`.

## Firebase migration

Introduce a Firebase `OutfitRepository` adapter and select it in the composition root. Firebase Auth
must supply the owner identity, and Firestore Security Rules must enforce owner access. Convert
Firestore timestamps to the domain ISO-string fields inside the adapter so Firebase types never
reach feature UI. Once both server and client reads share that adapter, remove the browser adapter
and the device-only copy without changing `OutfitBuilder` or the `Outfit` contract.
