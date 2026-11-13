import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { checkDatabaseHealth, HEALTH_SQL } from "./database-health.mjs";
const ref = "ieadpsrroowrjdlgnszz";
const cert = "-----BEGIN CERTIFICATE-----\nTEST-ONLY\n-----END CERTIFICATE-----";
const env = { SUPABASE_HEALTH_PROJECT_REF: ref, SUPABASE_HEALTH_DATABASE_URL: `postgresql://health.${ref}:test-password@aws-0-example.pooler.supabase.com:6543/postgres?sslmode=verify-full`, SUPABASE_HEALTH_ROOT_CERT: cert };
test("read-only SQL, TLS, credentials outside argv and temporary CA cleanup", () => {
 let ca; let calls = 0;
 const result = checkDatabaseHealth(env, (cmd, args, opts) => {
  calls++; ca = opts.env.PGSSLROOTCERT;
  assert.equal(cmd, "psql"); assert.equal(readFileSync(ca, "utf8"), cert);
  assert.equal(JSON.stringify(args).includes("test-password"), false);
  assert.equal(opts.env.PGSSLMODE, "verify-full"); assert.equal(opts.env.PGPASSWORD, "test-password");
  assert.equal(opts.timeout, 15000); assert.equal(opts.input, HEALTH_SQL);
  assert.match(HEALTH_SQL, /^BEGIN READ ONLY;/); assert.match(HEALTH_SQL, /SELECT 1 AS database_health;/);
  return { status: 0, stdout: "1\n" };
 });
 assert.deepEqual(result, { ok: true, query: "read-only-select-1" }); assert.equal(calls, 1); assert.equal(existsSync(ca), false);
});
test("invalid or missing config refuses before connecting", () => {
 for (const c of [{}, { ...env, SUPABASE_HEALTH_ROOT_CERT: "" },
  { ...env, SUPABASE_HEALTH_DATABASE_URL: env.SUPABASE_HEALTH_DATABASE_URL.replace("verify-full", "require") },
  { ...env, SUPABASE_HEALTH_DATABASE_URL: env.SUPABASE_HEALTH_DATABASE_URL.replace(ref, "foreignprojectref0000") },
  { ...env, SUPABASE_HEALTH_DATABASE_URL: "postgresql://postgres:test@127.0.0.1/postgres" },
  { ...env, SUPABASE_HEALTH_DATABASE_URL: env.SUPABASE_HEALTH_DATABASE_URL + "&host=evil.test" }]) {
   let calls = 0; assert.equal(checkDatabaseHealth(c, () => { calls++; return { status: 0, stdout: "1\n" }; }).ok, false); assert.equal(calls, 0);
 }
});
test("process failures are sanitized and clean up CA", () => {
 for (const r of [{ status: 1, stderr: "private-password" }, { status: null, error: { code: "ETIMEDOUT" } }, { status: 0, stdout: "unexpected" }]) {
  let ca;
  assert.deepEqual(checkDatabaseHealth(env, (_cmd, _args, opts) => { ca = opts.env.PGSSLROOTCERT; return r; }), { ok: false, reason: "database-check-failed", category: "unclassified", processExit: r.status, processError: Boolean(r.error) });
  assert.equal(existsSync(ca), false);
 }
 assert.deepEqual(checkDatabaseHealth(env, () => ({ error: { code: "ENOENT" } })), { ok: false, reason: "psql-not-installed" });
});

test("target diagnostics expose booleans without connection details", () => {
 const bad = { ...env, SUPABASE_HEALTH_DATABASE_URL: env.SUPABASE_HEALTH_DATABASE_URL.replace(ref, "foreignprojectref0000") };
 assert.deepEqual(checkDatabaseHealth(bad), { ok: false, reason: "project-target-mismatch", targetChecks: { directHostMatchesProject: false, poolerHostRecognized: true, poolerUsernameMatchesProject: false } });
 assert.equal(JSON.stringify(checkDatabaseHealth(bad)).includes("test-password"), false);
});

test("known connection errors return only a safe category", () => {
 for (const [stderr, category] of [
  ["FATAL: Tenant or user not found", "pooler-user-not-found"],
  ['FATAL: password authentication failed for user "secret-user"', "authentication-failed"],
  ['FATAL: Authentication error, reason: private-details', "authentication-failed"],
  ['FATAL: Circuit breaker open: Too many authentication errors', "authentication-failed"],
  ["SSL error: certificate verify failed", "tls-certificate-failed"],
  ['could not translate host name "secret-host" to address', "dns-resolution-failed"],
  ["connection refused", "connection-unavailable"],
  ["permission denied for database secret-db", "database-access-denied"],
 ]) {
  const result = checkDatabaseHealth(env, () => ({ status: 2, stderr }));
  assert.deepEqual(result, { ok: false, reason: "database-check-failed", category });
  assert.equal(JSON.stringify(result).includes("secret-"), false);
 }
});
