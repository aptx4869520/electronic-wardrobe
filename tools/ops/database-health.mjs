import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { parseDatabaseConfig } from "../../src/lib/server/database/config.ts";

// Fixed read-only SQL: no user-supplied statement, no application table reads or mutations.
export const HEALTH_SQL = "BEGIN READ ONLY;\nSET LOCAL statement_timeout = '5s';\nSET LOCAL lock_timeout = '2s';\nSELECT 1 AS database_health;\nCOMMIT;\n";

/**
 * A fresh, bounded connection. Inject the process runner for offline verification.
 * @param {Readonly<Record<string, string | undefined>>} environment
 */
export function checkDatabaseHealth(environment = process.env, run = spawnSync) {
  const ref = environment.SUPABASE_HEALTH_PROJECT_REF?.trim();
  const connection = environment.SUPABASE_HEALTH_DATABASE_URL?.trim();
  const certificate = environment.SUPABASE_HEALTH_ROOT_CERT?.replace(/\\n/g, "\n").trim();
  if (!connection || !certificate || !ref) return { ok: false, reason: "missing-health-configuration" };
  if (!/^[a-z0-9]{20}$/.test(ref)) return { ok: false, reason: "invalid-project-reference" };
  const parsed = parseDatabaseConfig({ DATABASE_URL: connection, DATABASE_SSL_ROOT_CERT: certificate });
  if (!parsed.configured || !parsed.config.ssl) return { ok: false, reason: "invalid-tls-configuration" };
  const url = new URL(parsed.config.connectionString);
  let user;
  try { user = decodeURIComponent(url.username); } catch { return { ok: false, reason: "invalid-tls-configuration" }; }
  const direct = url.hostname === `db.${ref}.supabase.co`;
  const poolerHost = /(?:^|\.)pooler\.supabase\.(?:com|net)$/.test(url.hostname);
  const poolerUser = user.endsWith(`.${ref}`);
  const pooler = poolerHost && poolerUser;
  if (!direct && !pooler) return { ok: false, reason: "project-target-mismatch",
    targetChecks: { directHostMatchesProject: direct, poolerHostRecognized: poolerHost, poolerUsernameMatchesProject: poolerUser } };
  if ([...url.searchParams].length) return { ok: false, reason: "unsupported-connection-options" };
  let directory;
  try {
    directory = mkdtempSync(join(tmpdir(), "wardrobe-db-health-"));
    const ca = join(directory, "root.crt"); writeFileSync(ca, certificate, { mode: 0o600 });
    const result = run("psql", ["-X", "-qAt", "--no-password", "--set=ON_ERROR_STOP=1"], {
      // Keep credentials in the child environment, never in command arguments or log output.
      env: {
        PATH: environment.PATH ?? process.env.PATH, LANG: "C", LC_ALL: "C",
        PGHOST: url.hostname, PGPORT: url.port || "5432", PGDATABASE: decodeURIComponent(url.pathname.slice(1)) || "postgres",
        PGUSER: user, PGPASSWORD: decodeURIComponent(url.password),
        PGSSLMODE: "verify-full", PGSSLROOTCERT: ca, PGCONNECT_TIMEOUT: "8", PGAPPNAME: "electronic-wardrobe-db-health",
      },
      input: HEALTH_SQL, encoding: "utf8", timeout: 15_000, killSignal: "SIGTERM", maxBuffer: 64 * 1024,
      stdio: ["pipe", "pipe", "pipe"],
    });
    if (result.error?.code === "ENOENT") return { ok: false, reason: "psql-not-installed" };
    if (result.error || result.status !== 0 || result.stdout?.trim() !== "1") {
      // Classify known messages locally; never return provider diagnostics or credentials.
      const diagnostic = result.stderr ?? "";
      const categories = [
        ["pooler-user-not-found", /tenant or user not found/i],
        ["authentication-failed", /authentication|no password supplied|circuit breaker/i],
        ["tls-certificate-failed", /certificate|SSL error|SSL connection|could not load SSL/i],
        ["dns-resolution-failed", /could not translate host name|name or service not known/i],
        ["connection-unavailable", /connection refused|connection timed out|timeout expired|network is unreachable/i],
        ["database-access-denied", /permission denied|no pg_hba.conf entry/i],
      ];
      const category = categories.find(([, pattern]) => pattern.test(diagnostic))?.[0];
      return { ok: false, reason: "database-check-failed", ...(category ? { category } : { category: "unclassified", processExit: result.status, processError: Boolean(result.error) }) };
    }
    return { ok: true, query: "read-only-select-1" };
  } catch { return { ok: false, reason: "database-check-failed" }; }
  finally { if (directory) rmSync(directory, { recursive: true, force: true }); }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const result = checkDatabaseHealth();
  console.log(JSON.stringify({ ...result, checkedAt: new Date().toISOString() }));
  process.exitCode = result.ok ? 0 : 1;
}
