# Database health schedule

Checks Supabase from GitHub Actions every 6 hours. Executes only a fixed `BEGIN READ ONLY; ... SELECT 1; COMMIT;` against PostgreSQL. No app startup, AI requests, table writes, new table, service-role API key, or npm install. It checks connectivity, not wardrobe data or Storage availability. This creates database activity but is not a guarantee against Free-plan pausing.

## One-time activation

1. Review `.github/workflows/database-health.yml`, `tools/ops/database-health.mjs` and its tests. Commit/publish these files and `src/lib/server/database/config.ts` together to the repository's **default branch** through the normal review process. Merely keeping this local or on a feature branch will not start the schedule.
2. In repository **Settings → Secrets and variables → Actions**, add these repository **Secrets** manually:
   - `SUPABASE_HEALTH_DATABASE_URL`: a connection string for a dedicated least-privilege database login, preferably the Transaction Pooler (port 6543, IPv4 friendly). Use `?sslmode=verify-full`. A health-only login needs `CONNECT` to the database; this script needs no application-table privileges. Have the owner create/configure the account in Supabase; this task creates no role and does not change grants. Do not copy the web app's admin credentials into a chat or committed file.
   - `SUPABASE_HEALTH_ROOT_CERT`: the project's PEM root certificate from Supabase's connection/SSL settings. It is public certificate material, not the database password. Newlines or literal \n are accepted.
3. Add repository **Variables**:
   - `SUPABASE_HEALTH_PROJECT_REF`: the intended project ID. The warning supplied by the owner names `ieadpsrroowrjdlgnszz`; verify that this is the active wardrobe project before using it.
   - `SUPABASE_HEALTH_ENABLED`: `true` to enable scheduled checks. Leave unset/false until credentials are ready.
4. Open **Actions → Database health → Run workflow** on the default branch. Success logs `{"ok":true,"query":"read-only-select-1",...}`. Check that GitHub Actions failure notifications are enabled for your account. This task adds no third-party email or messaging integration.
5. Check the next scheduled run actually appears. Schedule is UTC 00:23/06:23/12:23/18:23, Taiwan 08:23/14:23/20:23/02:23. Scheduled runs use the default branch and may be delayed or dropped under load. Public repositories can have schedules disabled after 60 days without repository activity. Review Actions periodically; do not add artificial commits to hide inactivity.

The workflow is opt-in until `SUPABASE_HEALTH_ENABLED=true`. Manual dispatch deliberately reports missing configuration instead of silently succeeding. It uses the hosted Ubuntu 24.04 `psql` client and Node 22's type stripping to reuse the project's TLS validation; the app is not built and dependencies are not installed. Execution consumes your existing GitHub Actions allowance; this checkpoint adds no paid plan or runner.

## Local execution

Requires Node >=22.12 and `psql`. Set the three script environment names in your shell using your local secret-management method, then run from the checkout:

```sh
node --experimental-strip-types /Users/cieloyu/Git/electronic-wardrobe/tools/ops/database-health.mjs
```

The script does not load `.env`/`.env.local` and never falls back to `DATABASE_URL`. It validates project/host binding and full TLS, uses a private temporary certificate, and deletes it on completion. Credentials travel only in the child environment, not process arguments. Raw psql diagnostics are suppressed to avoid leaking connection details. Fixed limits: 8s connection, 5s query, 2s lock wait, 15s client process; the workflow job has a 2-minute bound. Disable by changing `SUPABASE_HEALTH_ENABLED` to `false` (manual runs remain available).

## Failures

- `missing-health-configuration`: fill the two Secrets and project-reference Variable.
- `invalid-project-reference` / `project-target-mismatch`: verify project ID and direct/pooler connection. Only `db.<ref>.supabase.co` or a Supabase pooler with `<role>.<ref>` login is accepted.
- `invalid-tls-configuration` / `unsupported-connection-options`: use the project's PEM certificate and exactly `sslmode=verify-full`; driver override/extra URL query options are rejected.
- `psql-not-installed`: install a PostgreSQL client locally; hosted-runner software availability must be checked if its image changes.
- `database-check-failed`: check project status, read-only login credentials, network restrictions and TLS certificate in your secure dashboard. A paused project must be resumed manually. This script does not resume it or modify billing.

## Evidence and limits

Offline tests exercise SQL restrictions, TLS/target rejection, credential placement, cleanup and failure results. No live cloud query or GitHub scheduled execution is claimed until activation and a successful run are recorded. GitHub log timestamps show actual execution; they do not prove Supabase will always classify the project as active.

Sources checked 2026-11-06: [Supabase pausing](https://supabase.com/docs/guides/platform/free-project-pausing), [GitHub schedule rules](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule), [Ubuntu runner software](https://github.com/actions/runner-images/blob/main/images/ubuntu/Ubuntu2404-Readme.md).

## Publication checkpoint — 2026-11-11

Owner approved publishing these isolated health files to the existing default branch and one manual test. SUPABASE_HEALTH_ENABLED remains false. Native tests require no npm install: `node --experimental-strip-types --test tools/ops/database-health.test.mjs`. No app/UI changes or credential contents are included. Live results must be recorded after execution.
