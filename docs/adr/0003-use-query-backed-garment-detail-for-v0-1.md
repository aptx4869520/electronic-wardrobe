# Decision: Query-backed garment detail for v0.1

## Status

Accepted for `v0.1`.

## Context

The Closet needs to retain its Circle/Grid context while garment detail remains shareable,
reloadable, and controlled by browser Back and Forward. The first demo does not yet need a
standalone detail page, route metadata, public wardrobes, or route-level authorization.

At the same time, the product is expected to add public closets, garment sharing, outfit
composition, and social navigation later. The current modal must therefore remain a temporary
navigation choice rather than becoming a permanent architectural restriction.

## Decision

- Use `/closet?item=<stable-garment-id>` as the `v0.1` garment-detail URL contract.
- Treat `category` and `item` as independent URL state.
- Push history when opening detail; use URL changes to drive rendering.
- Explicit Close or Escape removes only `item` with `replaceState`.
- Resolve the requested ID only against the owner-scoped archive loaded on the server.
- Keep garment detail content independent from the native dialog container, URL state, and
  repository implementation.
- Do not add an independent detail page, Parallel Route slot, or Intercepting Route in this
  milestone.

## Consequences

Direct links and reloads restore the modal. Browser Back closes it and Forward reopens it without
global state. Invalid or inaccessible IDs collapse to the same unavailable result and are removed
from the URL without revealing which condition occurred.

The current URL does not provide independent detail metadata, a server-rendered hard-navigation
page, route-level loading/error UI, or public-sharing semantics. Those remain explicit limitations,
not accidental omissions.

## Alternatives deferred

- Local component state was rejected because it cannot support sharing, reload restoration, or
  browser history.
- A hash was rejected because garment identity is application state rather than an in-page anchor.
- Immediate Intercepting and Parallel Routes were deferred because their additional route slots,
  defaults, catch-all closure behavior, and standalone page are not required by `v0.1`.

## Migration path

Revisit this decision when public wardrobes, SEO/metadata, independent sharing, route-level
loading/error states, or cross-feature garment links become active requirements.

The intended hybrid shape is:

```text
src/app/closet/[id]/page.tsx                 hard navigation and refresh
src/app/closet/@modal/default.tsx            inactive modal slot
src/app/closet/@modal/(.)[id]/page.tsx       soft-navigation modal
src/app/closet/@modal/[...catchAll]/page.tsx stale-slot closure
```

Both page and modal must reuse the same garment access service and `GarmentDetailContent` rather
than duplicating data rules or presentation logic.
