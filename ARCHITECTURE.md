# Architecture

## Goal

Keep the assignment demo quick to build while preserving replaceable data boundaries for the long-lived product.

## Data flow

```text
App route → feature UI → hook / feature service → repository contract → data-source adapter
```

The UI depends on domain types and repository contracts, never on Firebase, Supabase, PostgreSQL, CSV, Excel, Notion, or mock storage details.

## Planned feature layout

```text
src/
├── app/                  routes and route composition
├── components/           truly shared UI and layout primitives
├── features/             feature-owned types, services, and components
├── lib/config/           feature flags and motion controls
├── mocks/                deterministic demo records
└── types/                cross-feature types only
```

Directories are created when their first real file is added; empty scaffolding is avoided.

## Domain boundary

The first domain contracts will be `User`, `Garment`, and `Outfit`. IDs are stable strings. Social objects such as `Post`, `Like`, and `Comment` remain separate from `Outfit` and are out of scope.

Repository contracts live with their owning feature. `src/lib/data/repositories.ts` is the composition root and the only place that selects concrete adapters. Mock list results are deterministic and return copies so callers cannot mutate seed records.

## Data source selection

`NEXT_PUBLIC_DATA_SOURCE=mock` selects the current demo adapter. Supabase PostgreSQL is the first planned durable adapter, through server-only repositories. A provider-neutral migration, constraint tests, a bounded `pg` pool, and a transactional account/workspace bootstrap now exist. No garment/outfit PostgreSQL repository, cloud connection, or application cutover exists yet. See [DATA_PLATFORM.md](./docs/DATA_PLATFORM.md) and [ADR 0006](./docs/adr/0006-use-provider-neutral-postgres-data-platform.md). ADR 0006 supersedes the older future-Firestore adapter assumptions without changing Firebase Auth/session.

## Import boundary

```text
CSV / XLSX / future Notion API → source adapter → raw rows → column mapping
→ GarmentImportDraft → validation and preview → user confirmation
→ GarmentRepository batch write
```

CSV is the planned common first path because both Excel and Notion can export it. `.xlsx` is a convenience adapter after CSV. Direct Notion API access is deferred until its OAuth, permissions, and synchronization behavior are justified.

Import drafts are not domain garments: incomplete values, unknown categories, invalid dates, and duplicate fingerprints must be resolved before repository writes.

## State

- Server state: repository-backed feature data.
- URL state: shareable Closet category and garment-detail selection through `category` and `item`.
- Local state: Circle/Grid display mode, carousel position, and transient builder interactions in the first demo.
- No global state library until a concrete cross-route need appears.

## Authentication and owner identity

Firebase Google authentication is isolated under `src/features/auth`. The Web SDK is loaded only by
the login surface. Its ID token is exchanged by `/api/auth/session` for a Firebase Admin session
cookie; continuing auth state comes from that HttpOnly cookie, not Firebase client persistence.

`proxy.ts` checks only whether the Profile request carries the cookie and may redirect early.
`getVerifiedFirebaseSession()` is the shared authoritative Firebase-cookie verifier.
`getPersonalWorkspaceSession()` composes it with the transactional database bootstrap, so any valid
Firebase account gets its own application user and personal workspace (open registration, ADR 0007).
Header state comes from the same session endpoint through a lightweight Client provider.

`getCurrentWardrobe()` (`src/features/wardrobe/current-wardrobe.ts`) is what Closet, Compose, and
Profile read. Signed-out visitors get the read-only demo wardrobe from the mock fixtures; a signed-in
member gets their own workspace from PostgreSQL; a signed-in member whose workspace cannot be loaded
gets an error state, never the demo (ADR 0011). Closet and Compose stream it inside `<Suspense>`
after a static shell. Looks are saved by the `saveLook` Server Action, which derives the workspace
from the verified session only. The bootstrap resolves the verified Firebase UID through
`auth_identities` to `app_users`, then requires the creator's active owner membership in the
personal workspace; the Firebase UID never becomes the domain owner ID. See ADR 0005 for session
behavior and ADR 0006 for data ownership.

## Garment detail navigation

The `v0.1` Closet uses `/closet?item=<stable-garment-id>` as the source of truth for the
detail modal. Opening a garment pushes a history entry; browser Back closes it, Forward reopens
it, and a reload restores it. Explicit Close or Escape removes only `item` with `replaceState`,
preserving `category` and keeping direct-link users inside the Closet.

The Server route loads an owner-scoped garment archive through the garment access service. The
client resolves `item` only against that already-scoped collection, so URL input never selects a
garment outside the accessible archive. This is the demo identity boundary, not production
authentication or authorization.

`GarmentDetailContent` owns the reusable garment presentation. `GarmentDetailModal` owns native
dialog behavior and modal lifecycle. Neither imports a repository or reads URL state.

This query-backed modal is temporary navigation architecture, not a permanent prohibition on an
independent detail page. When public wardrobes, sharing, route metadata, or social navigation need
hard-navigation detail pages, add `/closet/[id]` and compose the same content through Next.js
Intercepting Routes and a Parallel Route modal slot. See ADR 0003.

## Outfit workspace

`/outfits` is Server-first. `loadOutfitWorkspace(ownerId, repositories)` performs the two
owner-scoped repository reads and resolves each recorded outfit's garment IDs against the same
accessible archive. This keeps repository joins and missing-reference behavior outside the Client
Component.

`OutfitBuilder` receives the serializable workspace and owns transient composition state. Selecting
a second garment in one category replaces the first; dresses conflict with separate tops and
bottoms. `Save look` opens the naming dialog only on demand, then calls the `saveOutfit` service.

For `v0.1`, `LocalStorageOutfitRepository` implements the existing repository contract and stores
versioned browser records. A client composition root constructs the adapter; the service validates
the owner-scoped garment IDs before calling `create()`, and the UI never imports Firebase or calls
storage directly. Seed and browser-created looks
are merged by stable ID in Compose. This is real same-browser reload persistence, not cloud sync;
Profile remains server-backed until both surfaces share a future authenticated server adapter.
See ADR 0004 for current browser behavior and ADR 0006 for the superseding data-adapter direction.

## Profile summary

`/profile` remains a Server Component because it combines verified owner identity with repository
reads and renders a summary. It derives counts and outfit previews from owner-scoped data and uses
a typographic monogram while the optional avatar asset is unavailable. Do not add a profile service
until the same summary logic has another caller such as a public wardrobe route.

## Images

The demo uses local assets behind `imageUrl`. The durable model records front/back assets explicitly
and resolves storage locators in a server adapter; the garment UI must not depend on bucket paths.

## Motion ownership

- CSS handles hover, focus, press, and complete static first frames.
- Motion is reserved for product state, layout continuity, filter reflow, and garment-detail transitions.
- GSAP is reserved for the authored Landing hero and a small number of justified scroll sequences.
- Two systems must never control the same element property.
- Three.js is not part of `v0.1`; add it only when WebGL communicates something the semantic interface cannot.
- Continuous animation must expose an explicit pause control. Motion must never block reading or interaction.

## Decisions

See `docs/adr/` for decisions and revisit conditions. ADR 0004 records temporary browser persistence;
ADR 0005 records Firebase Google identity, session-cookie, Profile authorization, and the demo-owner
bridge. ADR 0006 supersedes only their future Firebase/Firestore data-adapter assumptions and records
the PostgreSQL identity, workspace, and authorization direction.


## Personal-photo try-on (ADR 0066)

MODEL switches between the existing mannequin workspace and a separate member-only photo studio.

```text
Local person + product files / owned wardrobe selection
  → local JPEG preview (no upload)
  → explicit Try it on → authenticated server action
  → verified workspace repositories + bounded image normalization
  → existing atomic member/site quota claim (photo1 content key)
  → private temporary inputs + manifest → reserved FASHN steps
  → owner-only signed result → local download
```

The photo pipeline does not apply mannequin sizing, placement, cutout or head restoration. Both modes share quota records but distinct result identities. No schema changes. Temporary source/step objects are removed on observed completion/failure; abandoned jobs need a later poll to time out and clean up. Personal-photo results are excluded from public outfit lookup and automatic sharing. See [ADR 0066](docs/adr/0066-personal-photo-try-on-mode.md) for lifecycle and limits.

Personal-photo new-job update (2026-11-04): [ADR 0067](docs/adr/0067-face-reference-white-studio.md) replaces the first step with Product to Model using a face and fixed white-studio reference. Later steps keep Try-On Max. New photo2-white-studio identities include backdrop/prompt; existing photo1 jobs resume as before. The generated body is not a reconstruction of the uploader's measurements.
