# Data platform foundation

Status: locally verified schema and identity-bootstrap checkpoint, 2026-10-12. The first migration and database tests pass native local Supabase replay, pgTAP, and schema lint. A server-only `pg` boundary and transactional personal-workspace bootstrap also pass local integration tests. No Supabase project connection, storage bucket, feature repository, or application cutover exists yet. [ADR 0006](./adr/0006-use-provider-neutral-postgres-data-platform.md) is the decision record.

## Current boundary and vocabulary

Firebase Auth proves who signed in. `getVerifiedFirebaseSession()` now isolates that verification from the temporary demo-owner mapping. `getPersonalWorkspaceSession()` can resolve a verified identity through the database bootstrap, but no route calls it yet. `getOwnerSession()` still maps one configured UID to mock `user_cielo`; mock repositories and browser outfit storage remain active. Closet and Compose still show public demo data, and Profile still reads mock records. Do not describe those routes or browser-saved looks as PostgreSQL-backed or cross-device.

An **application user** is the provider-neutral account record. An **auth identity** links a verified provider subject, initially `firebase` plus UID, to that account. A **workspace** is the tenant and data ownership boundary; each user initially gets one personal workspace. A **membership** grants a user a role in a workspace. A garment, outfit, or asset belongs to a workspace, not directly to an auth provider or a user. A client may request a workspace, but the server must verify membership before using it.

## First local relational contract

Migration `supabase/migrations/20261011130000_data_platform_foundation.sql` expresses this contract. Its SQL applies from an empty native local Supabase PostgreSQL database; all 27 pgTAP checks and schema lint pass. Garment, outfit, profile, and asset repository adapters are still pending.

| Relation | Required fields and relationships | Required integrity |
| --- | --- | --- |
| `app_users` | Stable string `id`; profile fields corresponding to the current `User`; created/updated timestamps | Primary key; unique username when present; profile data independent of Firebase UID |
| `auth_identities` | Stable string `id`, `app_user_id`, `provider`, `provider_subject`, linked timestamp | FK to `app_users`; unique (`provider`, `provider_subject`); a provider subject cannot silently move between users |
| `workspaces` | Stable string `id`, kind (`personal` initially, `shared` later), display name, creator `app_user_id`, timestamps | PK and creator FK; personal workspace uniqueness per creator; no shared-workspace UI implied |
| `workspace_memberships` | `workspace_id`, `app_user_id`, role (`owner`, `editor`, `viewer`), status (`active` initially), timestamps | Composite unique membership; FKs; only active membership grants access; at least one active owner must remain; capability checks happen server-side |
| `garments` | Stable string `id`, `workspace_id`, current name/category/optional fields, timestamps | Workspace FK; category validity; workspace-scoped access and cursor ordering |
| `assets` | Stable string `id`, `workspace_id`, storage provider/key, MIME type, byte size, optional checksum, lifecycle state, timestamps | Workspace FK; storage locator is not a public authorization token; no binary image in the garment row |
| `garment_assets` | `workspace_id`, `garment_id`, `asset_id`, role (`front`, `back`, or later view), display order | FKs and same-workspace integrity; one canonical front and at most one canonical back per garment |
| `outfits` | Stable string `id`, `workspace_id`, name, timestamps | Workspace FK; owner-scoped query order |
| `outfit_items` | `workspace_id`, `outfit_id`, `garment_id`, position | Same-workspace outfit/garment integrity; unique garment per outfit and unique position per outfit |

Use stable string domain IDs across adapter boundaries. Database-generated or application-generated IDs are acceptable only when the adapter returns the final stable value; never use list position as identity. Database timestamps are translated to the domain's ISO strings in the adapter. Prefer explicit foreign keys, `NOT NULL`, uniqueness, and check constraints for invariants the database can enforce. Cross-workspace relationships must be impossible even when a caller knows another record ID; composite workspace keys or equivalent constraints must establish this in the migration. Application validation still owns user-facing rules such as outfit category conflicts.

The current garment detail derives a back URL by changing `/cutouts/` to `/backs/`. The durable asset relation replaces that path convention. The adapter may expose appropriate resolved image URLs to existing UI contracts during transition; raw private storage keys and privileged signed URL generation remain server-side. Upload, replacement, deletion, and orphan cleanup are separate functional work, not part of the first schema checkpoint.

## Request and authorization flow

```text
Firebase login → HttpOnly Firebase session cookie → Next server verifies session
→ (firebase, UID) auth identity → app user → active workspace membership
→ authorized workspace context → repository query/transaction → PostgreSQL
```

The server derives `app_user_id` from the verified subject and checks an active membership for the requested workspace. It passes a trusted workspace context to data services. No request body, query parameter, browser storage value, or old `ownerId` may assert ownership. Read, create, update, delete, outfit-item references, and asset operations must all be scoped. An unknown or inaccessible record must not reveal another workspace's data.

The initial connection is server-only. `DATABASE_URL` is parsed only in the server boundary; non-local URLs require exactly one `sslmode=verify-full`. Host and TLS query overrides are rejected, the mode is removed before driver parsing, and the pool explicitly requires certificate verification. One module-scoped pool uses one connection per server instance for transaction-pooler compatibility, and queries do not opt into named prepared statements. A Supabase service-role key bypasses RLS; when used, every authorization check and workspace predicate is an application-server obligation. A cookie-presence proxy and client validation do not satisfy it. Prefer a narrower database role if practical. RLS is a separate defense only when an authenticated database principal and policies are actually configured and tested; no such configuration exists now.

The bootstrap accepts only the provider subject produced by the verified server session. One transaction creates `app_users`, `auth_identities`, the personal workspace, and its active owner membership. Repeated access reads the same context without overwriting later profile edits. A first-access race is arbitrated by the identity unique constraint and one bounded retry; unrelated uniqueness failures are not retried. Existing incomplete or non-owner records fail closed instead of silently granting ownership.

`getPersonalWorkspaceSession()` currently expresses automatic account creation for any valid Firebase-project session, while the active mock route still permits only `FIREBASE_DEMO_OWNER_UID`. Open registration is decided (ADR 0007): every valid Firebase account gets its own application user and personal workspace. Remove the `FIREBASE_DEMO_OWNER_UID` allowlist when routes adopt the durable seam; do not combine both policies.

## Query and growth contract

- First reads: list garments and outfits by `workspace_id`, fetch one by (`workspace_id`, `id`), and resolve outfit items against garments in the same workspace. Avoid unscoped `getAll()` in durable personal routes.
- Paginate collections with a deterministic cursor `(created_at, id)` ordered newest first. Do not use offset pagination for growing collections. A caller cannot change the workspace through a cursor; cursor values must be validated and bound to the authorized workspace/filter.
- Start with indexes matching those reads: `(workspace_id, created_at DESC, id DESC)` on garments and outfits; `(workspace_id, category, created_at DESC, id DESC)` when category filtering is used; unique/indexed identity lookup and membership lookup; foreign-key indexes for outfit items and asset relations. Confirm with query plans after real data and queries exist.
- Use one transaction for operations that must be atomic: account/identity/personal-workspace bootstrap, outfit plus items, canonical asset replacement, and membership changes that must retain an owner. Require idempotent retry behavior where external callbacks or imports can repeat.
- Imports keep `parse → map → preview → validate → confirm → repository write`. Source provenance may later record connector kind, external source ID, import batch, and source revision on imported records or a linked provenance relation. A repeated external record needs a workspace-scoped source key and an idempotent update rule. Do not invent connector credentials, sync jobs, or empty source tables before the first import slice requires them.
- Consider outbox events only when an implemented asynchronous side effect requires durable delivery across a database commit. Consider read models only when representative query plans and measured latency miss an agreed response-time budget after normal indexes. Consider partitioning only when measured table growth or maintenance/query plans show a partition-pruning or operational benefit. Record the workload size, numeric latency/reliability budget, measurements, and migration path before adding any of these; no numeric production budget has been approved yet.

## Phased checkpoints and acceptance

1. **Documentation foundation.** ✅ ADR 0006, this contract, AI workflow, and project handoff agree on provider, identity, workspace ownership, authorization, assets, outfit relations, and deferred scale tactics.
2. **First local schema contract.** ✅ The nine relations, stable string IDs, same-workspace foreign keys, canonical image roles, active membership/last-owner integrity, indexes, forward-only recovery notes, and pgTAP cases pass native Supabase `db reset`, 27 pgTAP checks, and `db lint`. An embedded PostgreSQL run independently passed 12 direct integrity checks. No cloud connection exists.
3. **Server connection and account bootstrap.** ✅ A server-only connection boundary and transactional Firebase identity → application user → personal workspace bootstrap exist without changing product routes. Local integration verifies first use, repeat use, ten concurrent calls, two-account separation, fail-closed incomplete data, and full rollback. Firebase profile claims are copied only on first creation; email is not an identity-link key.
4. **Scoped repositories and cutover (in progress).** Garment repository done 2026-10-14 (`postgres-current-member-garment-repository.ts`, 10 integration cases); outfit repository done 2026-10-15 (`postgres-current-member-outfit-repository.ts`, 9 integration cases); route cutover pending. Media storage is decided in ADR 0009 and designed in [MEDIA_ARCHITECTURE.md](./MEDIA_ARCHITECTURE.md). Migration `20261014130000_delete_workspace_outfits_first.sql` lets a workspace with outfits be deleted (29 pgTAP checks). Implement workspace-scoped repositories, migrate/seed data deliberately, and protect Closet/Compose before they expose personal cloud records. Verify missing/forged/unlinked session denial, cross-workspace reads and writes, outfit atomicity, asset access, pagination, Profile/Compose consistency, and rollback behavior. Cloud configuration or deployment requires its own authorization and verification.

Do not treat a passing local migration as proof of production authentication, RLS, storage policy, deployment, or performance. Record each later check with its environment and evidence.
