import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  bootstrapPersonalWorkspace,
  type AuthorizedPersonalWorkspaceContext,
} from "@/features/auth/services/bootstrap-personal-workspace";
import { createPostgresWishRepository } from "@/features/wishlist/repositories/postgres-wish-repository";
import {
  createTransactionRunner,
  type SqlTransaction,
  type TransactionRunner,
} from "@/lib/server/database/transaction";

// Runs against the isolated local Supabase database only. Without TEST_DATABASE_URL the
// suite is skipped, so `npm test` stays green on machines without Docker.
const connectionString = process.env.TEST_DATABASE_URL;
const testPrefix = `wish-repo-${randomUUID()}`;

function isExpectedLocalDatabase(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "postgresql:"
      && url.hostname === "127.0.0.1"
      && url.port === "54322"
      && url.pathname === "/postgres"
      && !url.search;
  } catch {
    return false;
  }
}

if (connectionString && !isExpectedLocalDatabase(connectionString)) {
  throw new Error(
    "TEST_DATABASE_URL must target the isolated local Supabase database at 127.0.0.1:54322/postgres",
  );
}

const describeDatabase = connectionString ? describe : describe.skip;
const pool = connectionString ? new Pool({ connectionString, max: 6 }) : null;

function transactionRunner(clientPool: Pool): TransactionRunner {
  return createTransactionRunner(async () => {
    const client = await clientPool.connect();
    return client as unknown as SqlTransaction & { release(destroy?: boolean): void };
  });
}

describeDatabase("PostgreSQL wishes (ADR 0099)", () => {
  const clientPool = pool as Pool;
  const runTransaction = transactionRunner(clientPool);
  let memberA: AuthorizedPersonalWorkspaceContext;
  let memberB: AuthorizedPersonalWorkspaceContext;

  beforeAll(async () => {
    const identity = (suffix: string) => ({
      provider: "supabase" as const,
      providerSubject: `${testPrefix}-${suffix}`,
      displayName: `Member ${suffix}`,
      avatarUrl: null,
    });
    memberA = await bootstrapPersonalWorkspace(runTransaction, identity("a"));
    memberB = await bootstrapPersonalWorkspace(runTransaction, identity("b"));
  });

  afterAll(async () => {
    const users = await clientPool.query<{ app_user_id: string }>(
      `select app_user_id from public.auth_identities
        where provider = 'supabase' and provider_subject like $1`,
      [`${testPrefix}%`],
    );
    const appUserIds = users.rows.map((row) => row.app_user_id);
    if (appUserIds.length > 0) {
      await clientPool.query("delete from public.workspaces where created_by_app_user_id = any($1::text[])", [appUserIds]);
      await clientPool.query("delete from public.app_users where id = any($1::text[])", [appUserIds]);
    }
    await clientPool.end();
  });

  it("keeps a member's wishes newest first, apart from another member's, and removes one", async () => {
    const wishes = createPostgresWishRepository(runTransaction, memberA);
    const first = await wishes.add({ name: "Loafers", category: "footwear", brand: null, price: 3200, url: null, note: null });
    const second = await wishes.add({ name: "Scarf", category: null, brand: "Wool & Co", price: null, url: "https://shop.example/scarf", note: "Grey" });
    expect((await wishes.list()).map((wish) => wish.name)).toEqual(["Scarf", "Loafers"]);
    expect(await wishes.get(second.id)).toEqual(second);
    const other = createPostgresWishRepository(runTransaction, memberB);
    expect(await other.list()).toEqual([]);
    expect(await other.get(first.id)).toBeNull();
    expect(await other.remove(first.id)).toBe(false);
    expect(await wishes.remove(first.id)).toBe(true);
    expect((await wishes.list()).map((wish) => wish.id)).toEqual([second.id]);
  });
});
