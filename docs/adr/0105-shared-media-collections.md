# ADR 0105 — Shared media collections

Date: 2026-11-27 · Accepted by owner: 「照建議做」.

## Scope

One member-owned collection can reference both saved photos (including mannequin results) and videos.
Photos and Videos each have Library / Collections navigation. Collection detail filters All / Photos /
Videos without creating separate folders. Automatic source/tool categories remain independent filters.
This supersedes only ADR 0104's no-custom-collection-schema limit; photo tools, billing and originals
remain unchanged. There are no new dependencies, provider calls, plan charges or public sharing.

## Data and authorization

```text
Verified member → personal workspace → collection repository
  media_collections (workspace, name)
    ↕ media_collection_items (workspace, collection, media)
  existing try_on_looks → existing private photo / video object stores
```

Migration: `20261127054512_media_collections.sql` adds two tables and a composite unique key to
`try_on_looks`. Composite FKs enforce same-workspace collection/media ownership, even if application
checks regress. Both tables enable RLS and revoke client `anon` / `authenticated` access. Every Server
Action derives workspace from the verified session and validates browser inputs. The existing pg
server boundary remains authoritative; no browser storage paths or user-supplied signed URLs.

Collections reference stable IDs, never duplicate files. A media item can be in multiple collections.
Removing membership or deleting a collection preserves originals. Retiring media clears memberships
in the same transaction; list/detail exclude unfinished, retired and invalid workspace paths. This
also handles existing mannequin front/back deletion. An edited result is a new item and is not
automatically put into its source's collections.

Names are trimmed, 1–60 characters and case-insensitively unique within a workspace. Bounded first
release: 100 collections per workspace, 500 items per collection, checked under parent row locks.
All membership additions are idempotent and serialize with retirement. Collection detail queries IDs
directly rather than intersecting the recent Library window, so older collected media stay accessible.
Fresh downloads use the same owner-checked direct lookup and signed URL generation. No FASHN key is
needed for collection management or collection downloads.

## Interface

Warm existing tokens, folder cards and a dashed New collection card follow the provided reference.
Separate media tabs and Library / Collections controls; compact rename/delete actions reveal labels
using the existing RevealLabel styles. Item actions use the existing hover labels. Native dialogs
handle focus and Escape; the item picker is portaled to body to avoid card CSS affecting its form.
Mutation errors are visible; failed list reads are not presented as an empty collection.

## Validation and rollout

- Local Supabase CLI 2.120.0 created the migration; local-only dry run listed only this migration,
  then it was applied locally. No cloud schema or deployment changed.
- Integration tests replay migration in a temporary schema inside rollback; check composite FKs,
  duplicate names/memberships, RLS/client grants, cascade behavior, owner isolation, pending/retired
  rejections, mixed media, original preservation and retirement cleanup.
- Browser uses a disposable local Supabase account and synthetic photo/video. Create, add photo and
  video, rename, filter and remove, and delete collection were exercised against real Server Actions.
  1440px dark and 390px light layouts checked; mobile document width equals viewport. Close/open focus
  restores button opacity. Test account/media are cleaned after verification.
- Full regression/build results are recorded in CURRENT_STATE.md. No paid generation was called.
- Before production deployment, apply this migration through the separately authorized release flow;
  retirement now expects the membership table. Do not deploy app code without the migration.

## Sources checked

[Supabase RLS](https://supabase.com/docs/guides/database/postgres/row-level-security),
[Supabase changelog](https://supabase.com/changelog.md), and local Next.js 16.4.6 `use-server.md`.
