# ADR 0007: Return to PostgreSQL as the long-term data platform after the Firestore trial

Date: 2026-10-14

## Status

Accepted by the user on 2026-10-14. Reaffirms ADR 0006. Supersedes the Firestore data direction
recorded on branch `feature/firebase-private-data` (commit `f06e124`, its ADRs 0006–0008).

## Context

On 2026-10-11 the project chose Supabase-hosted PostgreSQL behind the repository boundary while
keeping Firebase Google authentication (ADR 0006 on this branch). On 2026-10-12 an instruction to
authorize private data "by Firebase UID through Firestore Security Rules" moved development to a
parallel Firestore and Firebase Storage implementation, which reached milestone M8A (private
Closet, Compose, media handling, metadata editing; 84 Vitest checks) without being merged.

Both directions stayed uncommitted in separate worktrees until 2026-10-14, when each was preserved
as a commit on its own branch. Their ADR numbers overlap, and they must not be merged together.

The product requirement is multiple independent accounts, each managing only its own garments,
outfits, and images. Firestore already satisfies that requirement, so the choice between the two is
not about multi-account support. The user chose PostgreSQL because the project is the main
full-stack portfolio piece: a relational schema, explicit authorization, and server-enforced
workspace scope are the engineering depth it should demonstrate, and the workspace and membership
model already designed here extends to future shared wardrobes.

## Decision

- PostgreSQL, hosted on Supabase, is the long-term data platform. This decision is final for the
  project; reopening it needs a new ADR with measured evidence, not a passing preference.
- Keep Firebase Google authentication and the HttpOnly session cookie (ADR 0005). A verified Firebase
  UID resolves to an internal application user and personal workspace (ADR 0006); it is never a
  domain owner ID or a database key.
- Keep open registration: every valid Firebase account gets its own application user and personal
  workspace on first access, as the user decided on 2026-10-12. That decision was about who may
  register and how data is isolated, and remains in force; only its Firestore mechanism is replaced.
- All personal data access runs through server-side, workspace-scoped repositories. Firestore
  Security Rules, client Firestore access, and Firebase Storage paths from the trial are not adopted.
- Port, do not merge, the trial's product work: reuse its UI, feature services, validation, and test
  scenarios where they fit, and re-implement their persistence against the PostgreSQL schema.
- Image storage (Supabase Storage or another object store) is decided in its own ADR before upload
  work starts.

## Consequences

- The trial branch remains as a reference and is never merged into a release branch.
- The private Closet, Compose, media, and editing features must be rebuilt on PostgreSQL adapters;
  this is the main cost of the decision and is accepted.
- Authorization moves from Security Rules to server code. Every repository operation receives a
  trusted workspace context and must be covered by cross-workspace denial tests.
- ADR numbers from other branches are renumbered when those branches merge into this line. The
  Landing title film ADR on `feature/title-film` becomes ADR 0008 when merged.
