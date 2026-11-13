import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { checkDatabaseHealth, HEALTH_SQL } from "../../../../tools/ops/database-health.mjs";
const ref = "ieadpsrroowrjdlgnszz";
const certificate = "-----BEGIN CERTIFICATE-----\nTEST-ONLY\n-----END CERTIFICATE-----";
const env = {
  SUPABASE_HEALTH_PROJECT_REF: ref,
  SUPABASE_HEALTH_DATABASE_URL: `postgresql://healthcheck.${ref}:private-test-password@aws-0-example.pooler.supabase.com:6543/postgres?sslmode=verify-full`,
  SUPABASE_HEALTH_ROOT_CERT: certificate,
};
describe("external read-only database health check", () => {
  it("runs fixed read-only SQL with TLS, credentials outside argv, and removes its temporary CA", () => {
    let certificatePath = "";
    const run = vi.fn((_cmd, args, options) => {
      certificatePath = options.env.PGSSLROOTCERT;
      expect(readFileSync(certificatePath, "utf8")).toBe(certificate);
      expect(JSON.stringify(args)).not.toContain("private-test-password");
      expect(options.env).toMatchObject({ PGSSLMODE: "verify-full", PGUSER: `healthcheck.${ref}`, PGPASSWORD: "private-test-password", PGPORT: "6543" });
      expect(options.input).toBe(HEALTH_SQL); expect(HEALTH_SQL).toContain("BEGIN READ ONLY;"); expect(HEALTH_SQL).toContain("SELECT 1 AS database_health;");
      expect(options.timeout).toBe(15_000);
      return { status: 0, stdout: "1\n" };
    });
    expect(checkDatabaseHealth(env, run as never)).toEqual({ ok: true, query: "read-only-select-1" });
    expect(existsSync(certificatePath)).toBe(false); expect(run).toHaveBeenCalledTimes(1);
  });
  it("rejects missing credentials, TLS downgrade, local/foreign project and URL overrides before connecting", () => {
    const run = vi.fn();
    for (const e of [{}, { ...env, SUPABASE_HEALTH_ROOT_CERT: "" },
      { ...env, SUPABASE_HEALTH_DATABASE_URL: env.SUPABASE_HEALTH_DATABASE_URL.replace("verify-full", "require") },
      { ...env, SUPABASE_HEALTH_DATABASE_URL: env.SUPABASE_HEALTH_DATABASE_URL.replace(ref, "anotherprojectref0000") },
      { ...env, SUPABASE_HEALTH_DATABASE_URL: "postgresql://postgres:secret@127.0.0.1/postgres" },
      { ...env, SUPABASE_HEALTH_DATABASE_URL: env.SUPABASE_HEALTH_DATABASE_URL + "&host=evil.test" },
    ]) expect(checkDatabaseHealth(e, run as never).ok).toBe(false);
    expect(run).not.toHaveBeenCalled();
  });
  it("returns a failure exit result for process errors or unexpected query output without leaking diagnostics", () => {
    for (const result of [{ status: 1, stderr: "private-test-password" }, { status: null, error: { code: "ETIMEDOUT", message: "secret" } }, { status: 0, stdout: "other" }]) {
      const output = checkDatabaseHealth(env, (() => result) as never);
      expect(output).toMatchObject({ ok: false, reason: "database-check-failed" }); expect(JSON.stringify(output)).not.toContain("secret");
    }
    expect(checkDatabaseHealth(env, (() => ({ error: { code: "ENOENT" } })) as never)).toEqual({ ok: false, reason: "psql-not-installed" });
  });
});
