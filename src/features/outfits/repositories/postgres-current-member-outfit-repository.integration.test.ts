import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  bootstrapPersonalWorkspace,
  type AuthorizedPersonalWorkspaceContext,
} from "@/features/auth/services/bootstrap-personal-workspace";
import type { CurrentMemberGarmentRepository } from "@/features/garments/repositories/current-member-garment-repository";
import { createPostgresCurrentMemberGarmentRepository } from "@/features/garments/repositories/postgres-current-member-garment-repository";
import type {
  CurrentMemberOutfit,
  CurrentMemberOutfitRepository,
} from "@/features/outfits/repositories/current-member-outfit-repository";
import { createPostgresCurrentMemberOutfitRepository } from "@/features/outfits/repositories/postgres-current-member-outfit-repository";
import {
  RepositoryConflictError,
  RepositoryEntityNotFoundError,
  RepositoryValidationError,
} from "@/lib/errors/repository-error";
import {
  createTransactionRunner,
  type SqlTransaction,
  type TransactionRunner,
} from "@/lib/server/database/transaction";

// Runs against the isolated local Supabase database only; skipped without TEST_DATABASE_URL.
const connectionString = process.env.TEST_DATABASE_URL;
const testPrefix = `outfit-repo-${randomUUID()}`;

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

const newOutfitId = () => `outfit_${randomUUID()}`;

describeDatabase("PostgreSQL CurrentMemberOutfitRepository", () => {
  const clientPool = pool as Pool;
  const runTransaction = transactionRunner(clientPool);
  let memberA: AuthorizedPersonalWorkspaceContext;
  let memberB: AuthorizedPersonalWorkspaceContext;
  let outfitsA: CurrentMemberOutfitRepository;
  let outfitsB: CurrentMemberOutfitRepository;
  let garmentsA: CurrentMemberGarmentRepository;
  let garmentsB: CurrentMemberGarmentRepository;
  let dress: string;
  let boots: string;
  let tote: string;
  let coat: string;
  let otherMembersGarment: string;

  const storedItems = async (outfitId: string) =>
    (await clientPool.query<{ garment_id: string; position: number }>(
      "select garment_id, position from public.outfit_items where outfit_id = $1 order by position",
      [outfitId],
    )).rows;

  beforeAll(async () => {
    const identity = (suffix: string) => ({
      provider: "firebase" as const,
      providerSubject: `${testPrefix}-${suffix}`,
      displayName: null,
      avatarUrl: null,
    });
    memberA = await bootstrapPersonalWorkspace(runTransaction, identity("a"));
    memberB = await bootstrapPersonalWorkspace(runTransaction, identity("b"));
    outfitsA = createPostgresCurrentMemberOutfitRepository(runTransaction, memberA);
    outfitsB = createPostgresCurrentMemberOutfitRepository(runTransaction, memberB);
    garmentsA = createPostgresCurrentMemberGarmentRepository(runTransaction, memberA);
    garmentsB = createPostgresCurrentMemberGarmentRepository(runTransaction, memberB);

    dress = (await garmentsA.create({ name: "Column Dress", category: "dresses" })).id;
    boots = (await garmentsA.create({ name: "Square-Toe Boots", category: "footwear" })).id;
    tote = (await garmentsA.create({ name: "Structural Tote", category: "accessories" })).id;
    coat = (await garmentsA.create({ name: "Black Wool Coat", category: "outerwear" })).id;
    otherMembersGarment = (await garmentsB.create({ name: "Private Shirt", category: "tops" })).id;
  });

  afterAll(async () => {
    const users = await clientPool.query<{ app_user_id: string }>(
      `select app_user_id from public.auth_identities
        where provider = 'firebase' and provider_subject like $1`,
      [`${testPrefix}%`],
    );
    const appUserIds = users.rows.map((row) => row.app_user_id);
    if (appUserIds.length > 0) {
      await clientPool.query(
        "delete from public.workspaces where created_by_app_user_id = any($1::text[])",
        [appUserIds],
      );
      await clientPool.query("delete from public.app_users where id = any($1::text[])", [appUserIds]);
    }
    await clientPool.end();
  });

  it("creates an outfit with its garments in order and reads it back", async () => {
    const id = newOutfitId();
    const created = await outfitsA.create({ id, name: "Evening Column", garmentIds: [dress, boots, tote] });

    expect(created).toMatchObject({ id, name: "Evening Column", garmentIds: [dress, boots, tote] });
    expect(created.updatedAt).toBe(created.createdAt);
    expect(await outfitsA.getById(id)).toEqual(created);
    expect(await storedItems(id)).toEqual([
      { garment_id: dress, position: 0 },
      { garment_id: boots, position: 1 },
      { garment_id: tote, position: 2 },
    ]);
  });

  it("returns the stored outfit when the same save is retried, and rejects conflicting reuse", async () => {
    const id = newOutfitId();
    const first = await outfitsA.create({ id, name: "Retry Look", garmentIds: [coat, boots] });

    expect(await outfitsA.create({ id, name: "Retry Look", garmentIds: [coat, boots] })).toEqual(first);
    await expect(
      outfitsA.create({ id, name: "Different Look", garmentIds: [coat, boots] }),
    ).rejects.toBeInstanceOf(RepositoryConflictError);
    await expect(
      outfitsA.create({ id, name: "Retry Look", garmentIds: [boots, coat] }),
    ).rejects.toBeInstanceOf(RepositoryConflictError);
    // Another member cannot claim or detect the same ID either.
    await expect(
      outfitsB.create({ id, name: "Retry Look", garmentIds: [otherMembersGarment] }),
    ).rejects.toBeInstanceOf(RepositoryConflictError);
    expect(await outfitsA.getById(id)).toEqual(first);
  });

  it("rejects invalid outfits before or without writing", async () => {
    const reject = (input: { id?: string; name?: string; garmentIds?: string[] }) =>
      expect(outfitsA.create({ id: newOutfitId(), name: "Valid", garmentIds: [dress], ...input }))
        .rejects.toBeInstanceOf(RepositoryValidationError);

    await reject({ id: "outfit-not-canonical" });
    await reject({ name: "   " });
    await reject({ name: "n".repeat(49) });
    await reject({ garmentIds: [] });
    await reject({ garmentIds: Array.from({ length: 21 }, () => dress) });
    await reject({ garmentIds: [dress, dress] });

    const outfitCount = await clientPool.query<{ count: string }>(
      "select count(*) from public.outfits where workspace_id = $1 and name = 'Valid'",
      [memberA.workspaceId],
    );
    expect(outfitCount.rows[0]?.count).toBe("0");
  });

  it("does not write an outfit when a garment is missing or belongs to another member", async () => {
    for (const unavailable of ["garment_missing", otherMembersGarment]) {
      const id = newOutfitId();
      await expect(
        outfitsA.create({ id, name: "Broken", garmentIds: [dress, unavailable] }),
      ).rejects.toBeInstanceOf(RepositoryValidationError);
      expect(await outfitsA.getById(id)).toBeNull();
      expect(await storedItems(id)).toEqual([]);
    }
  });

  it("renames without touching garments and replaces garments atomically", async () => {
    const id = newOutfitId();
    await outfitsA.create({ id, name: "Weekend", garmentIds: [coat, boots] });
    await clientPool.query(
      "update public.outfits set created_at = created_at - interval '1 minute', updated_at = updated_at - interval '1 minute' where id = $1",
      [id],
    );

    const renamed = await outfitsA.update(id, { name: "Weekend Coat" });
    expect(renamed).toMatchObject({ name: "Weekend Coat", garmentIds: [coat, boots] });
    expect(renamed.updatedAt > renamed.createdAt).toBe(true);

    const replaced = await outfitsA.update(id, { garmentIds: [tote, coat, dress] });
    expect(replaced.garmentIds).toEqual([tote, coat, dress]);
    expect(await storedItems(id)).toHaveLength(3);
  });

  it("keeps an outfit unchanged when replacement garments are unavailable", async () => {
    const id = newOutfitId();
    const original = await outfitsA.create({ id, name: "Stable", garmentIds: [dress, boots] });

    await expect(
      outfitsA.update(id, { name: "Changed", garmentIds: [tote, otherMembersGarment] }),
    ).rejects.toBeInstanceOf(RepositoryValidationError);

    expect(await outfitsA.getById(id)).toEqual(original);
  });

  it("pages newest first and stays stable when timestamps are identical", async () => {
    const pagerContext = await bootstrapPersonalWorkspace(runTransaction, {
      provider: "firebase",
      providerSubject: `${testPrefix}-pager`,
      displayName: null,
      avatarUrl: null,
    });
    const pagerGarment = (await createPostgresCurrentMemberGarmentRepository(runTransaction, pagerContext)
      .create({ name: "Base Tee", category: "tops" })).id;
    const pager = createPostgresCurrentMemberOutfitRepository(runTransaction, pagerContext);
    const created: CurrentMemberOutfit[] = [];
    for (const name of ["One", "Two", "Three", "Four", "Five"]) {
      created.push(await pager.create({ id: newOutfitId(), name, garmentIds: [pagerGarment] }));
    }
    await clientPool.query(
      "update public.outfits set created_at = '2026-01-01T00:00:00Z' where id = any($1::text[])",
      [created.slice(1, 4).map((outfit) => outfit.id)],
    );

    const seen: string[] = [];
    let cursor: string | undefined;
    let pages = 0;
    do {
      const page = await pager.listPage({ limit: 2, after: cursor });
      expect(page.items.every((outfit) => outfit.garmentIds[0] === pagerGarment)).toBe(true);
      seen.push(...page.items.map((outfit) => outfit.id));
      cursor = page.nextCursor ?? undefined;
      pages += 1;
    } while (cursor && pages < 10);

    const expected = await clientPool.query<{ id: string }>(
      "select id from public.outfits where id = any($1::text[]) order by created_at desc, id desc",
      [created.map((outfit) => outfit.id)],
    );
    expect(seen).toEqual(expected.rows.map((row) => row.id));
    expect(pages).toBe(3);
    await expect(pager.listPage({ after: "bad" })).rejects.toBeInstanceOf(RepositoryValidationError);
  });

  it("never exposes or changes another member's outfit", async () => {
    const id = newOutfitId();
    await outfitsA.create({ id, name: "Private Look", garmentIds: [dress] });

    expect(await outfitsB.getById(id)).toBeNull();
    expect((await outfitsB.listPage({ limit: 100 })).items.map((outfit) => outfit.id)).not.toContain(id);
    await expect(outfitsB.update(id, { name: "Stolen" })).rejects.toBeInstanceOf(RepositoryEntityNotFoundError);
    await expect(outfitsB.remove(id)).rejects.toBeInstanceOf(RepositoryEntityNotFoundError);
    expect(await outfitsA.getById(id)).toMatchObject({ name: "Private Look" });
  });

  it("removes an outfit with its items", async () => {
    const id = newOutfitId();
    await outfitsA.create({ id, name: "Temporary", garmentIds: [coat] });

    await outfitsA.remove(id);

    expect(await outfitsA.getById(id)).toBeNull();
    expect(await storedItems(id)).toEqual([]);
    await expect(outfitsA.remove(id)).rejects.toBeInstanceOf(RepositoryEntityNotFoundError);
    await expect(outfitsA.update(id, { name: "Gone" })).rejects.toBeInstanceOf(RepositoryEntityNotFoundError);
  });
});
