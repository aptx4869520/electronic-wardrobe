# Architecture

## Goal

Keep the assignment demo quick to build while preserving replaceable data boundaries for the long-lived product.

## Data flow

```text
App route → feature UI → hook / feature service → repository contract → data-source adapter
```

The UI depends on domain types and repository contracts, never on Firebase, CSV, Excel, Notion, or mock storage details.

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

`NEXT_PUBLIC_DATA_SOURCE=mock` will select the first demo adapter. A future Firebase adapter must implement the same repository contract. Database schema and security rules will be re-evaluated before Firebase work begins.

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
- URL state: shareable filters or selections.
- Local state: transient builder interactions in the first demo.
- No global state library until a concrete cross-route need appears.

## Images

The demo will use local assets behind `imageUrl`. Future storage providers must not change garment UI contracts.

## Motion ownership

- CSS handles hover, focus, press, and complete static first frames.
- Motion is reserved for product state, layout continuity, filter reflow, and garment-detail transitions.
- GSAP is reserved for the authored Landing hero and a small number of justified scroll sequences.
- Two systems must never control the same element property.
- Three.js is not part of `v0.1`; add it only when WebGL communicates something the semantic interface cannot.
- Continuous animation must expose an explicit pause control. Motion must never block reading or interaction.

## Decisions

See `docs/adr/` for decisions and revisit conditions.
