import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { afterAll, describe, expect, it } from "vitest";

// The Before User Created hook that limits new accounts per network (ADR 0094). Runs against the
// isolated local Supabase database only; skipped without TEST_DATABASE_URL. Needs the local Vault
// secret `sign_up_hash_secret` (created once per local database).
const connectionString = process.env.TEST_DATABASE_URL;

function isExpectedLocalDatabase(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "postgresql:" && url.hostname === "127.0.0.1" && url.port === "54322"
      && url.pathname === "/postgres" && !url.search;
  } catch {
    return false;
  }
}

if (connectionString && !isExpectedLocalDatabase(connectionString)) {
  throw new Error("TEST_DATABASE_URL must target the isolated local Supabase database at 127.0.0.1:54322/postgres");
}

const describeDatabase = connectionString ? describe : describe.skip;
const pool = connectionString ? new Pool({ connectionString, max: 2 }) : null;
const started = new Date();

// A unique documentation-range address per run, so earlier runs never count.
const address = () => `198.51.100.${Math.floor(Math.random() * 200) + 1}-${randomUUID().slice(0, 8)}`;
const event = (ip: string | null) => ({ metadata: { ip_address: ip }, user: { app_metadata: { provider: "email" } } });

async function hook(ip: string | null) {
  const result = await (pool as Pool).query<{ answer: Record<string, unknown> }>(
    "select public.before_user_created_sign_up_limit($1::jsonb) as answer",
    [JSON.stringify(event(ip))],
  );
  return result.rows[0].answer;
}

describeDatabase("Before User Created sign-up limit (ADR 0094)", () => {
  afterAll(async () => {
    await pool?.query("delete from public.sign_up_events where created_at >= $1", [started]);
    await pool?.end();
  });

  it("lets 30 new accounts per network per hour through and refuses the 31st with 429", async () => {
    const ip = address();
    for (let i = 0; i < 30; i++) expect(await hook(ip)).toEqual({});
    expect(await hook(ip)).toEqual({
      error: { http_code: 429, message: "Too many new accounts from this network. Try again later." },
    });
    // Another network is counted on its own.
    expect(await hook(address())).toEqual({});
  });

  it("lets a sign-up through when there is no address", async () => {
    expect(await hook(null)).toEqual({});
  });

  it("keeps only a keyed hash of the address", async () => {
    const ip = address();
    await hook(ip);
    const stored = await (pool as Pool).query("select count(*)::int as n from public.sign_up_events where address_hash = $1", [ip]);
    expect(stored.rows[0].n).toBe(0);
  });

  it("can be run by Supabase Auth only, not by members or visitors", async () => {
    const result = await (pool as Pool).query<{ auth: boolean; anon: boolean; member: boolean }>(
      `select has_function_privilege('supabase_auth_admin', 'public.before_user_created_sign_up_limit(jsonb)', 'execute') as auth,
              has_function_privilege('anon', 'public.before_user_created_sign_up_limit(jsonb)', 'execute') as anon,
              has_function_privilege('authenticated', 'public.before_user_created_sign_up_limit(jsonb)', 'execute') as member`,
    );
    expect(result.rows[0]).toEqual({ auth: true, anon: false, member: false });
  });
});
