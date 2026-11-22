import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  bootstrapPersonalWorkspace,
  type AuthorizedPersonalWorkspaceContext,
} from "@/features/auth/services/bootstrap-personal-workspace";
import { createPostgresCurrentMemberGarmentRepository } from "@/features/garments/repositories/postgres-current-member-garment-repository";
import { createPostgresPackingRepository } from "@/features/packing/repositories/postgres-packing-repository";
import { RepositoryValidationError } from "@/lib/errors/repository-error";
import {
  createTransactionRunner,
  type SqlTransaction,
  type TransactionRunner,
} from "@/lib/server/database/transaction";

// Runs against the isolated local Supabase database only. Without TEST_DATABASE_URL the
// suite is skipped, so `npm test` stays green on machines without Docker.
const connectionString = process.env.TEST_DATABASE_URL;
const testPrefix = `packing-repo-${randomUUID()}`;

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

describeDatabase("PostgreSQL packing lists (ADR 0099)", () => {
  const clientPool = pool as Pool;
  const runTransaction = transactionRunner(clientPool);
  let memberA: AuthorizedPersonalWorkspaceContext;
  let memberB: AuthorizedPersonalWorkspaceContext;
  let coat: string;
  let jeans: string;

  beforeAll(async () => {
    const identity = (suffix: string) => ({
      provider: "supabase" as const,
      providerSubject: `${testPrefix}-${suffix}`,
      displayName: `Member ${suffix}`,
      avatarUrl: null,
    });
    memberA = await bootstrapPersonalWorkspace(runTransaction, identity("a"));
    memberB = await bootstrapPersonalWorkspace(runTransaction, identity("b"));
    const garments = createPostgresCurrentMemberGarmentRepository(runTransaction, memberA);
    coat = (await garments.create({ name: "Coat", category: "outerwear" })).id;
    jeans = (await garments.create({ name: "Jeans", category: "bottoms" })).id;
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

  it("makes a list, adds pieces once, ticks one, takes one off and deletes the list", async () => {
    const packing = createPostgresPackingRepository(runTransaction, memberA);
    const id = await packing.create({ name: " Tainan ", startsOn: "2026-12-01", endsOn: "2026-12-03" });
    await packing.setPiece(id, coat, true);
    await packing.setPiece(id, jeans, true);
    await packing.setPiece(id, coat, true);
    await packing.setPacked(id, coat, true);
    expect(await packing.list()).toEqual([{ id, name: "Tainan", startsOn: "2026-12-01", endsOn: "2026-12-03", items: [
      { garmentId: coat, packed: true }, { garmentId: jeans, packed: false },
    ] }]);
    await packing.setPiece(id, jeans, false);
    expect((await packing.list())[0].items).toEqual([{ garmentId: coat, packed: true }]);
    await packing.remove(id);
    expect(await packing.list()).toEqual([]);
  });

  it("refuses a nameless list, a trip ending before it starts, and another member's list or pieces", async () => {
    const packing = createPostgresPackingRepository(runTransaction, memberA);
    await expect(packing.create({ name: "  " })).rejects.toBeInstanceOf(RepositoryValidationError);
    await expect(packing.create({ name: "Back to front", startsOn: "2026-12-05", endsOn: "2026-12-01" })).rejects.toBeInstanceOf(RepositoryValidationError);
    const id = await packing.create({ name: "Mine" });
    const other = createPostgresPackingRepository(runTransaction, memberB);
    await expect(other.setPiece(id, coat, true)).rejects.toBeInstanceOf(RepositoryValidationError);
    await expect(other.remove(id)).rejects.toBeInstanceOf(RepositoryValidationError);
    const theirs = await other.create({ name: "Theirs" });
    await expect(other.setPiece(theirs, coat, true)).rejects.toBeInstanceOf(RepositoryValidationError);
    expect(await other.list()).toHaveLength(1);
  });
});
