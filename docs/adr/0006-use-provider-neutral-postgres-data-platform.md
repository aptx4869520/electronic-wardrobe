# ADR 0006: Use a provider-neutral PostgreSQL data platform

Date: 2026-10-11

## Status

Accepted. A local provider-neutral PostgreSQL migration and constraint tests now implement the schema decision. No adapter, cloud connection, data cutover, or application runtime behavior is implemented.

## Context

The demo has stable `User`, `Garment`, and `Outfit` IDs and repository boundaries, but its server repositories are process-local mocks and new outfits live in one browser. Firebase Auth and its verified server session already work on localhost. The one-UID bridge to `user_cielo`, public Closet and Compose routes, and browser `ownerId` are demo behavior, not durable ownership or authorization.

ADR 0004 and ADR 0005 anticipated Firestore repositories, Firestore Security Rules, and Firebase UID as the data owner. The product now needs relational outfit membership, explicit image assets, provider-neutral application identities, and personal workspaces that can later have members.

## Decision

- Retain Firebase Google authentication, Firebase Admin verification, and the HttpOnly session-cookie boundary. A verified Firebase UID is an authentication subject, not a domain owner ID or a database primary key.
- Use Supabase-hosted PostgreSQL as the first durable data adapter. Keep PostgreSQL schema and repository contracts portable; Supabase is the initial host and storage integration, not a type exposed to feature UI.
- Keep data access in Next.js server routes/actions and server repositories for the first adapter. Resolve the verified Firebase subject to `auth_identities` and an internal `app_users.id`, then authorize a selected `workspaces.id` through `workspace_memberships` on the server before every personal data operation. Client-supplied user or workspace IDs never establish authority.
- Create one personal workspace for each application user. `workspace_id` is the ownership boundary for garments, outfits, and assets from the first migration. Memberships make future shared workspaces possible without presenting multi-user controls in the current product.
- Store outfit membership as relational `outfit_items`; store front and back garment images as explicit asset relations. Preserve stable string domain IDs and translate database rows, timestamps, and storage locators inside adapters.
- Preserve `UI → feature service → repository contract → adapter`. Existing demo contracts can evolve deliberately when the first migration and server adapter are implemented; this ADR does not silently change runtime types.
- Use workspace-scoped queries, constraints, transactions, and cursor pagination. Add indexes for actual access paths. Record source provenance where imports require it; defer connector runtimes, outbox, read models, and partitioning until measured needs justify them.

## Authorization boundary

The Next.js server verifies the Firebase session, resolves the internal identity, checks active workspace membership and capability, and scopes each query and mutation to that workspace. Authorization must cover direct reads, writes, foreign-key references, and asset access. Browser validation and a proxy cookie-presence check are not authorization.

A Supabase service-role key bypasses PostgreSQL Row Level Security. If a server adapter uses that key, RLS does **not** protect those queries: the server must enforce authorization and workspace scope itself, and the key must remain server-only. Prefer a least-privilege runtime database role where feasible. Any later direct client database or storage access requires a separate reviewed RLS policy and identity-token integration; Firebase session cookies do not automatically become Supabase RLS claims.

## Supersession and preserved decisions

This ADR supersedes only the **future data-adapter assumptions** in ADR 0004's “Firebase migration” section and ADR 0005's proposal to use Firebase UID as document owner with Firestore Security Rules. It does not rewrite their accepted `v0.1` browser persistence or Firebase Auth/session behavior. The temporary one-UID demo bridge remains until a tested migration replaces it. ADR 0001's replaceable repository boundary remains in force.

## Consequences

- The first durable schema needs separate application identity and workspace membership records; a Firebase UID cannot be substituted for `app_users.id` or `workspace_id`.
- Personal data routes cannot remain public once they read or write durable owner data. Demo routes can remain unchanged until the authenticated adapter cutover.
- Browser-saved outfits require an explicit migration decision and validation before they can appear in server Profile or another device.
- Database credentials, service-role keys, migrations against a cloud project, deployment, and schema rollout remain outside this local schema checkpoint.

## Revisit when

Revisit provider hosting, runtime database role, RLS, and scaling tactics when the implemented workload, access pattern, security review, or measured latency/cost provides evidence. Do not add empty infrastructure for hypothetical scale.
