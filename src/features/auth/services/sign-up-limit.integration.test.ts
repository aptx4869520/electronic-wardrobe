import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { afterAll, afterEach, describe, expect, it } from "vitest";
import { bootstrapPersonalWorkspace } from "@/features/auth/services/bootstrap-personal-workspace";
import { admitSignUp } from "@/features/auth/services/sign-up-limit";
import { createTransactionRunner, type SqlTransaction } from "@/lib/server/database/transaction";

const connectionString = process.env.TEST_DATABASE_URL;
if (connectionString && !/^postgresql:\/\/[^@]+@127\.0\.0\.1:54322\/postgres$/.test(connectionString)) {
  throw new Error("TEST_DATABASE_URL must target the isolated local Supabase database at 127.0.0.1:54322/postgres");
}

const describeDatabase = connectionString ? describe : describe.skip;
const pool = connectionString ? new Pool({ connectionString, max: 6 }) : null;
const prefix = `sign-up-${randomUUID()}`;
const address = `${prefix}-address`;

describeDatabase("admitSignUp against local PostgreSQL", () => {
  const clientPool = pool as Pool;
  const run = createTransactionRunner(async () => (await clientPool.connect()) as unknown as SqlTransaction & { release(destroy?: boolean): void });
  const limits = { perHour: 2, perDay: 3 };
  const signUp = (subject: string, addressHash: string | null = address) =>
    admitSignUp(run, { provider: "firebase", providerSubject: `${prefix}-${subject}`, addressHash }, limits);

  afterEach(async () => {
    await clientPool.query("delete from public.sign_up_events where address_hash like $1", [`${prefix}%`]);
    const users = await clientPool.query<{ app_user_id: string }>(
      "select app_user_id from public.auth_identities where provider_subject like $1",
      [`${prefix}%`],
    );
    const ids = users.rows.map((row) => row.app_user_id);
    await clientPool.query("delete from public.workspaces where created_by_app_user_id = any($1::text[])", [ids]);
    await clientPool.query("delete from public.app_users where id = any($1::text[])", [ids]);
  });

  afterAll(async () => {
    await clientPool.end();
  });

  it("admits new accounts up to the hourly limit, then turns the address away", async () => {
    expect(await signUp("a")).toBe("admitted");
    expect(await signUp("b")).toBe("admitted");
    expect(await signUp("c")).toBe("limited");
    // Another address is counted on its own.
    expect(await signUp("d", `${prefix}-other`)).toBe("admitted");
  });

  it("applies the daily limit to sign-ups older than an hour", async () => {
    await clientPool.query(
      "insert into public.sign_up_events (address_hash, created_at) values ($1, now() - interval '3 hours'), ($1, now() - interval '2 hours')",
      [address],
    );
    expect(await signUp("a")).toBe("admitted");
    expect(await signUp("b")).toBe("limited");
  });

  it("always lets an existing member in, even from a limited address", async () => {
    await bootstrapPersonalWorkspace(run, { provider: "firebase", providerSubject: `${prefix}-member`, displayName: "Member", avatarUrl: null });
    await signUp("a");
    await signUp("b");
    expect(await signUp("c")).toBe("limited");
    expect(await signUp("member")).toBe("member");
  });

  it("does not count when no address is known", async () => {
    for (const subject of ["a", "b", "c"]) expect(await signUp(subject, null)).toBe("admitted");
  });

  it("lets only the allowed number through when sign-ups arrive at once", async () => {
    const results = await Promise.all(["a", "b", "c", "d", "e"].map((subject) => signUp(subject)));
    expect(results.filter((result) => result === "admitted")).toHaveLength(2);
  });
});
