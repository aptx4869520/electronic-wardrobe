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

## Decisions

See `docs/adr/` for decisions and revisit conditions.
