# Local database workflow

This directory is the local-only PostgreSQL migration source for the first durable adapter. It does
not link to a Supabase cloud project and it does not replace Firebase Auth.

## Recreate and verify

Requirements: Supabase CLI and a Docker-compatible runtime. The repository was initialized with CLI
`v2.120.0`; use that version or review newer generated configuration before accepting changes.

```bash
npx --yes supabase@2.120.0 db start
npx --yes supabase@2.120.0 db reset --local
npx --yes supabase@2.120.0 test db --local
npx --yes supabase@2.120.0 db lint --local --level warning
TEST_DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54322/postgres npm run test:db
npx --yes supabase@2.120.0 stop
```

`db reset --local` is destructive only to the isolated local database. Never add `--linked`, run
`db push`, or connect a cloud project without a separately authorized rollout checkpoint.

## Recovery policy

Migrations are forward-only once shared or applied outside a disposable local database. Before that,
edit and replay this baseline with `db reset --local`. After a migration has been shared or applied,
repair it with a new migration; do not rewrite migration history or reset a database containing user
data.

The seed file is intentionally empty. Importing current mock or browser data requires a separately
reviewed ownership map and an idempotent migration plan.
