import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import {
  bootstrapPersonalWorkspace,
  bootstrapPersonalWorkspaceReporting,
  type VerifiedIdentityProfile,
} from "@/features/auth/services/bootstrap-personal-workspace";
import { DatabaseDataIntegrityError } from "@/lib/server/database/errors";
import {
  createTransactionRunner,
  type SqlTransaction,
  type TransactionRunner,
} from "@/lib/server/database/transaction";

const connectionString = process.env.TEST_DATABASE_URL;
const testPrefix = `integration-${randomUUID()}`;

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
const pool = connectionString ? new Pool({ connectionString, max: 12 }) : null;

function identity(suffix: string, displayName = "Cielo Test"): VerifiedIdentityProfile {
  return {
    provider: "supabase",
    providerSubject: `${testPrefix}-${suffix}`,
    displayName,
    avatarUrl: "https://example.test/avatar.png",
  };
}

function transactionRunner(clientPool: Pool): TransactionRunner {
  return createTransactionRunner(async () => {
    const client = await clientPool.connect();
    return client as unknown as SqlTransaction & { release(destroy?: boolean): void };
  });
}

async function cleanupTestRecords(clientPool: Pool): Promise<void> {
  const users = await clientPool.query<{ app_user_id: string }>(
    `select app_user_id
       from public.auth_identities
      where provider = 'supabase' and provider_subject like $1`,
    [`${testPrefix}%`],
  );
  const appUserIds = users.rows.map((row) => row.app_user_id);
  if (appUserIds.length === 0) return;

  await clientPool.query(
    "delete from public.workspaces where created_by_app_user_id = any($1::text[])",
    [appUserIds],
  );
  await clientPool.query("delete from public.app_users where id = any($1::text[])", [appUserIds]);
}

describeDatabase("bootstrapPersonalWorkspace against local PostgreSQL", () => {
  const clientPool = pool as Pool;
  const runTransaction = transactionRunner(clientPool);

  beforeAll(async () => {
    const schema = await clientPool.query<{ relation: string | null }>(
      "select to_regclass('public.auth_identities')::text as relation",
    );
    expect(schema.rows[0]?.relation).toBe("auth_identities");
  });

  afterEach(async () => {
    await cleanupTestRecords(clientPool);
  });

  afterAll(async () => {
    await clientPool.end();
  });

  it("creates one complete personal workspace and returns it idempotently", async () => {
    const profile = identity("idempotent", "  Cielo First  ");
    const first = await bootstrapPersonalWorkspace(runTransaction, profile);
    const second = await bootstrapPersonalWorkspace(runTransaction, {
      ...profile,
      displayName: "A changed provider name",
      avatarUrl: "https://example.test/changed.png",
    });

    expect(second).toEqual(first);
    const records = await clientPool.query<{
      display_name: string;
      avatar_url: string | null;
      identity_count: string;
      workspace_count: string;
      membership_count: string;
    }>(
      `select app_user.display_name,
              app_user.avatar_url,
              count(distinct identity.id)::text as identity_count,
              count(distinct workspace.id)::text as workspace_count,
              count(distinct membership.workspace_id)::text as membership_count
         from public.app_users as app_user
         join public.auth_identities as identity on identity.app_user_id = app_user.id
         join public.workspaces as workspace on workspace.created_by_app_user_id = app_user.id
         join public.workspace_memberships as membership
           on membership.workspace_id = workspace.id and membership.app_user_id = app_user.id
        where identity.provider = 'supabase' and identity.provider_subject = $1
        group by app_user.id`,
      [profile.providerSubject],
    );

    expect(records.rows[0]).toEqual({
      display_name: "Cielo First",
      avatar_url: "https://example.test/avatar.png",
      identity_count: "1",
      workspace_count: "1",
      membership_count: "1",
    });
  });

  it("serializes an identity race through the unique identity constraint and one bounded retry", async () => {
    const profile = identity("concurrent");
    const contexts = await Promise.all(
      Array.from({ length: 10 }, () => bootstrapPersonalWorkspace(runTransaction, profile)),
    );

    expect(new Set(contexts.map((context) => context.appUserId))).toHaveLength(1);
    expect(new Set(contexts.map((context) => context.workspaceId))).toHaveLength(1);
  });

  it("reports the account as created exactly once, even when sign-ins race", async () => {
    const profile = identity("reporting");
    const results = await Promise.all(
      Array.from({ length: 6 }, () => bootstrapPersonalWorkspaceReporting(runTransaction, profile)),
    );

    expect(results.filter((result) => result.created)).toHaveLength(1);
    expect(new Set(results.map((result) => result.context.workspaceId))).toHaveLength(1);
    expect((await bootstrapPersonalWorkspaceReporting(runTransaction, profile)).created).toBe(false);
  });

  it("asks for the starting profile only when the account is new, and uses what it gets (ADR 0094)", async () => {
    let asked = 0;
    const profile = {
      ...identity("lazy-profile", "Ignored name"),
      loadProfile: async () => {
        asked += 1;
        return { displayName: "From Google", avatarUrl: "https://example.test/google.png" };
      },
    };
    const first = await bootstrapPersonalWorkspaceReporting(runTransaction, profile);
    const again = await bootstrapPersonalWorkspaceReporting(runTransaction, profile);
    expect([first.created, again.created, asked]).toEqual([true, false, 1]);
    const saved = await clientPool.query<{ display_name: string; avatar_url: string | null }>(
      "select display_name, avatar_url from public.app_users where id = $1",
      [first.context.appUserId],
    );
    expect(saved.rows[0]).toEqual({ display_name: "From Google", avatar_url: "https://example.test/google.png" });
  });

  it("keeps two verified Supabase subjects in separate personal workspaces", async () => {
    const [first, second] = await Promise.all([
      bootstrapPersonalWorkspace(runTransaction, identity("account-a")),
      bootstrapPersonalWorkspace(runTransaction, identity("account-b")),
    ]);

    expect(second.appUserId).not.toBe(first.appUserId);
    expect(second.workspaceId).not.toBe(first.workspaceId);
  });

  it("fails closed when an existing identity has no valid personal workspace", async () => {
    const profile = identity("incomplete");
    const appUserId = `usr_${randomUUID()}`;
    await clientPool.query(
      `insert into public.app_users (id, display_name) values ($1, 'Incomplete User')`,
      [appUserId],
    );
    await clientPool.query(
      `insert into public.auth_identities (id, app_user_id, provider, provider_subject)
       values ($1, $2, 'supabase', $3)`,
      [`idn_${randomUUID()}`, appUserId, profile.providerSubject],
    );

    await expect(bootstrapPersonalWorkspace(runTransaction, profile))
      .rejects.toBeInstanceOf(DatabaseDataIntegrityError);
  });

  it("rolls back every bootstrap record when a later write fails", async () => {
    // Its own name, so records other test files create at the same time are not counted.
    const displayName = `Rollback ${testPrefix}`;
    const profile = identity("rollback", displayName);
    const countRecords = () => clientPool.query<{
      app_users: string;
      auth_identities: string;
      workspaces: string;
      memberships: string;
    }>(
      `select (select count(*)::text from public.app_users where display_name = $2) as app_users,
              (select count(*)::text from public.auth_identities where provider_subject = $1) as auth_identities,
              (select count(*)::text from public.workspaces w
                 join public.app_users u on u.id = w.created_by_app_user_id where u.display_name = $2) as workspaces,
              (select count(*)::text from public.workspace_memberships m
                 join public.app_users u on u.id = m.app_user_id where u.display_name = $2) as memberships`,
      [profile.providerSubject, displayName],
    );
    const none = { app_users: "0", auth_identities: "0", workspaces: "0", memberships: "0" };
    expect((await countRecords()).rows[0]).toEqual(none);
    const failingRunner: TransactionRunner = async <Result>(operation: (
      transaction: SqlTransaction,
    ) => Promise<Result>) => runTransaction((transaction) => {
      const guardedTransaction: SqlTransaction = {
        query: (text: string, values?: unknown[]) => {
          if (text.includes("insert into public.workspace_memberships")) {
            throw new Error("simulated late transaction failure");
          }
          return transaction.query(text, values);
        },
      };
      return operation(guardedTransaction);
    });

    await expect(bootstrapPersonalWorkspace(failingRunner, profile))
      .rejects.toThrow("simulated late transaction failure");

    expect((await countRecords()).rows[0]).toEqual(none);
  });
}, 30_000);
