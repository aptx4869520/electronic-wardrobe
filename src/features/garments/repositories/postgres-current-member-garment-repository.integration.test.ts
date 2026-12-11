import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  bootstrapPersonalWorkspace,
  type AuthorizedPersonalWorkspaceContext,
} from "@/features/auth/services/bootstrap-personal-workspace";
import type {
  CurrentMemberGarment,
  CurrentMemberGarmentRepository,
} from "@/features/garments/repositories/current-member-garment-repository";
import { createPostgresCurrentMemberGarmentRepository } from "@/features/garments/repositories/postgres-current-member-garment-repository";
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

// Runs against the isolated local Supabase database only. Without TEST_DATABASE_URL the
// suite is skipped, so `npm test` stays green on machines without Docker.
const connectionString = process.env.TEST_DATABASE_URL;
const testPrefix = `garment-repo-${randomUUID()}`;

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

describeDatabase("PostgreSQL CurrentMemberGarmentRepository", () => {
  const clientPool = pool as Pool;
  const runTransaction = transactionRunner(clientPool);
  let memberA: AuthorizedPersonalWorkspaceContext;
  let memberB: AuthorizedPersonalWorkspaceContext;
  let repoA: CurrentMemberGarmentRepository;
  let repoB: CurrentMemberGarmentRepository;

  const workspaceGarmentIds = async (workspaceId: string) =>
    (await clientPool.query<{ id: string }>(
      "select id from public.garments where workspace_id = $1 order by id",
      [workspaceId],
    )).rows.map((row) => row.id);

  beforeAll(async () => {
    const identity = (suffix: string) => ({
      provider: "supabase" as const,
      providerSubject: `${testPrefix}-${suffix}`,
      displayName: `Member ${suffix}`,
      avatarUrl: null,
    });
    memberA = await bootstrapPersonalWorkspace(runTransaction, identity("a"));
    memberB = await bootstrapPersonalWorkspace(runTransaction, identity("b"));
    repoA = createPostgresCurrentMemberGarmentRepository(runTransaction, memberA);
    repoB = createPostgresCurrentMemberGarmentRepository(runTransaction, memberB);
  });

  afterAll(async () => {
    const users = await clientPool.query<{ app_user_id: string }>(
      `select app_user_id from public.auth_identities
        where provider = 'supabase' and provider_subject like $1`,
      [`${testPrefix}%`],
    );
    const appUserIds = users.rows.map((row) => row.app_user_id);
    if (appUserIds.length > 0) {
      // Workspaces cascade to outfits, garments, assets, and their join rows; the
      // workspaces_delete_outfits_first trigger removes outfits before garments.
      await clientPool.query(
        "delete from public.workspaces where created_by_app_user_id = any($1::text[])",
        [appUserIds],
      );
      await clientPool.query("delete from public.app_users where id = any($1::text[])", [appUserIds]);
    }
    await clientPool.end();
  });

  it("creates a garment and reads it back with normalized optional fields", async () => {
    const created = await repoA.create({ name: "Column Dress", category: "dresses", brand: "Atelier" });

    expect(created.id).toMatch(/^garment_[0-9a-f-]{36}$/);
    expect(created).toMatchObject({
      name: "Column Dress",
      brand: "Atelier",
      category: "dresses",
      color: null,
      material: null,
      season: null,
      notes: null,
      primaryMediaId: null,
      hiddenFromFriends: false,
      isSample: false,
    });
    expect(new Date(created.createdAt).toISOString()).toBe(created.createdAt);
    expect(created.updatedAt).toBe(created.createdAt);
    expect(await repoA.getById(created.id)).toEqual(created);
  });

  it("creates a sample piece hidden from friends", async () => {
    const sample = await repoA.create({ name: "Sample Coat", category: "outerwear" }, { sample: true });

    expect(sample).toMatchObject({ isSample: true, hiddenFromFriends: true });
    expect(await repoA.getById(sample.id)).toEqual(sample);
  });

  it("keeps a bag's or accessory's kind, and refuses a kind from another category (ADR 0047)", async () => {
    const tote = await repoA.create({ name: "Canvas tote", category: "bags", subcategory: "tote" });
    expect(tote).toMatchObject({ category: "bags", subcategory: "tote" });
    expect(await repoA.updateMetadata(tote.id, { subcategory: "backpack" })).toMatchObject({ subcategory: "backpack" });
    expect(await repoA.updateMetadata(tote.id, { subcategory: null })).toMatchObject({ subcategory: null });
    await expect(repoA.updateMetadata(tote.id, { subcategory: "hat" })).rejects.toBeInstanceOf(RepositoryValidationError);
    await expect(repoA.create({ name: "Cap", category: "tops", subcategory: "hat" })).rejects.toBeInstanceOf(RepositoryValidationError);
    expect(await repoA.create({ name: "Wool scarf", category: "accessories", subcategory: "scarf" })).toMatchObject({ subcategory: "scarf" });
  });

  it("keeps trousers' and sleeveless kinds and a piece's flat sizes (ADR 0052)", async () => {
    const trousers = await repoA.create({ name: "Linen trousers", category: "bottoms", subcategory: "trousers", measurements: { waist: 90, total: 103 } });
    expect(trousers).toMatchObject({ subcategory: "trousers", measurements: { waist: 90, total: 103 } });
    expect(await repoA.updateMetadata(trousers.id, { measurements: { waist: 90, total: 103, hem: 23 } }))
      .toMatchObject({ measurements: { waist: 90, total: 103, hem: 23 } });
    expect(await repoA.updateMetadata(trousers.id, { measurements: null })).toMatchObject({ measurements: null });
    expect(await repoA.create({ name: "Waistcoat", category: "tops", subcategory: "sleeveless" })).toMatchObject({ measurements: null });
    expect(await repoA.create({ name: "Gilet", category: "outerwear", subcategory: "sleeveless" })).toMatchObject({ subcategory: "sleeveless" });
    await expect(repoA.create({ name: "Skirt top", category: "tops", subcategory: "skirt" })).rejects.toBeInstanceOf(RepositoryValidationError);
  });

  it("keeps the size on a piece's tag, up to 20 characters (ADR 0091)", async () => {
    const shoes = await repoA.create({ name: "Loafers", category: "footwear", size: "EU 38.5" });
    expect(shoes).toMatchObject({ size: "EU 38.5" });
    expect(await repoA.updateMetadata(shoes.id, { size: "EU 39" })).toMatchObject({ size: "EU 39" });
    expect(await repoA.updateMetadata(shoes.id, { size: null })).toMatchObject({ size: null });
    expect(await repoA.create({ name: "Tee", category: "tops" })).toMatchObject({ size: null });
    await expect(repoA.create({ name: "Long size", category: "tops", size: "x".repeat(21) })).rejects.toBeInstanceOf(RepositoryValidationError);
  });

  it("keeps the day a piece was bought, changes and clears it (ADR 0099)", async () => {
    const coat = await repoA.create({ name: "Camel coat", category: "outerwear", purchasedOn: "2025-12-24" });
    expect(coat).toMatchObject({ purchasedOn: "2025-12-24" });
    expect(await repoA.updateMetadata(coat.id, { purchasedOn: "2026-01-02" })).toMatchObject({ purchasedOn: "2026-01-02" });
    expect(await repoA.updateMetadata(coat.id, { purchasedOn: null })).toMatchObject({ purchasedOn: null });
    expect(await repoA.create({ name: "Tee", category: "tops" })).toMatchObject({ purchasedOn: null });
  });

  it("keeps the collection and style number of a piece, changes and clears them (ADR 0113)", async () => {
    const blazer = await repoA.create({ name: "Wool blazer", category: "outerwear", collection: "2021-AW", styleNumber: "F8-J04-100" });
    expect(blazer).toMatchObject({ collection: "2021-AW", styleNumber: "F8-J04-100" });
    expect(await repoA.updateMetadata(blazer.id, { collection: "2026-SS", styleNumber: "J04" })).toMatchObject({ collection: "2026-SS", styleNumber: "J04" });
    expect(await repoA.updateMetadata(blazer.id, { collection: null, styleNumber: null })).toMatchObject({ collection: null, styleNumber: null });
    await expect(repoA.create({ name: "Coat", category: "outerwear", collection: "SS26" })).rejects.toBeInstanceOf(RepositoryValidationError);
    await expect(repoA.create({ name: "Coat", category: "outerwear", styleNumber: "x".repeat(61) })).rejects.toBeInstanceOf(RepositoryValidationError);
  });

  it("keeps long and short sleeves on tops, blazers and jackets in outerwear (ADR 0088)", async () => {
    expect(await repoA.create({ name: "Tee", category: "tops", subcategory: "short-sleeve" })).toMatchObject({ subcategory: "short-sleeve" });
    expect(await repoA.create({ name: "Oxford", category: "tops", subcategory: "long-sleeve" })).toMatchObject({ subcategory: "long-sleeve" });
    expect(await repoA.create({ name: "Navy blazer", category: "outerwear", subcategory: "blazer" })).toMatchObject({ subcategory: "blazer" });
    expect(await repoA.create({ name: "Bomber", category: "outerwear", subcategory: "jacket" })).toMatchObject({ subcategory: "jacket" });
    await expect(repoA.create({ name: "Blazer top", category: "tops", subcategory: "blazer" })).rejects.toBeInstanceOf(RepositoryValidationError);
    await expect(repoA.create({ name: "Short coat", category: "outerwear", subcategory: "short-sleeve" })).rejects.toBeInstanceOf(RepositoryValidationError);
  });

  it("keeps a dress's sleeves, a skirt's length and a shoe's kind (ADR 0089)", async () => {
    expect(await repoA.create({ name: "Slip dress", category: "dresses", subcategory: "sleeveless" })).toMatchObject({ subcategory: "sleeveless" });
    expect(await repoA.create({ name: "Wrap dress", category: "dresses", subcategory: "long-sleeve" })).toMatchObject({ subcategory: "long-sleeve" });
    expect(await repoA.create({ name: "Pleated skirt", category: "bottoms", subcategory: "midi-skirt" })).toMatchObject({ subcategory: "midi-skirt" });
    await expect(repoA.create({ name: "Old skirt", category: "bottoms", subcategory: "skirt" })).rejects.toBeInstanceOf(RepositoryValidationError);
    await expect(repoA.create({ name: "Blazer dress", category: "dresses", subcategory: "blazer" })).rejects.toBeInstanceOf(RepositoryValidationError);
    expect(await repoA.create({ name: "Kitten mules", category: "footwear", subcategory: "mules" })).toMatchObject({ subcategory: "mules" });
    expect(await repoA.create({ name: "Cowboy boots", category: "footwear", subcategory: "western-boots" })).toMatchObject({ subcategory: "western-boots" });
    await expect(repoA.create({ name: "Shoe skirt", category: "footwear", subcategory: "midi-skirt" })).rejects.toBeInstanceOf(RepositoryValidationError);
  });

  it("keeps a price in whole NT$ and up to three styles, listed or the member's own (ADR 0048)", async () => {
    const coat = await repoA.create({ name: "Priced coat", category: "outerwear", purchasePrice: 18000, styles: ["minimal", "formal"] });
    expect(coat).toMatchObject({ purchasePrice: 18000, styles: ["minimal", "formal"] });
    expect(await repoA.updateMetadata(coat.id, { purchasePrice: null, styles: [] })).toMatchObject({ purchasePrice: null, styles: [] });
    await expect(repoA.updateMetadata(coat.id, { purchasePrice: -1 })).rejects.toBeInstanceOf(RepositoryValidationError);
    await expect(repoA.updateMetadata(coat.id, { styles: ["minimal", "formal", "casual", "street"] })).rejects.toBeInstanceOf(RepositoryValidationError);
    // The member's own words are kept (ADR 0048 addendum), but only trimmed and up to 30 characters.
    expect(await repoA.updateMetadata(coat.id, { styles: ["Gothic"] })).toMatchObject({ styles: ["Gothic"] });
    await expect(repoA.updateMetadata(coat.id, { styles: [" gothic"] })).rejects.toBeInstanceOf(RepositoryValidationError);
    await expect(repoA.updateMetadata(coat.id, { styles: ["x".repeat(31)] })).rejects.toBeInstanceOf(RepositoryValidationError);
  });

  it("rejects invalid input without writing anything", async () => {
    const before = await workspaceGarmentIds(memberA.workspaceId);

    await expect(repoA.create({ name: "   ", category: "tops" })).rejects.toBeInstanceOf(RepositoryValidationError);
    await expect(
      repoA.create({ name: "Cape", category: "capes" as never }),
    ).rejects.toBeInstanceOf(RepositoryValidationError);

    expect(await workspaceGarmentIds(memberA.workspaceId)).toEqual(before);
  });

  it("pages newest first and stays stable when timestamps are identical", async () => {
    const pager = createPostgresCurrentMemberGarmentRepository(
      runTransaction,
      await bootstrapPersonalWorkspace(runTransaction, {
        provider: "supabase",
        providerSubject: `${testPrefix}-pager`,
        displayName: null,
        avatarUrl: null,
      }),
    );
    const created: CurrentMemberGarment[] = [];
    for (const name of ["One", "Two", "Three", "Four", "Five"]) {
      created.push(await pager.create({ name, category: "tops" }));
    }
    // Force a three-way timestamp tie so ordering must fall back to the ID.
    await clientPool.query(
      "update public.garments set created_at = '2026-01-01T00:00:00Z' where id = any($1::text[])",
      [created.slice(1, 4).map((garment) => garment.id)],
    );

    const seen: string[] = [];
    let cursor: string | undefined;
    let pages = 0;
    do {
      const page = await pager.listPage({ limit: 2, after: cursor });
      expect(page.items.length).toBeLessThanOrEqual(2);
      seen.push(...page.items.map((garment) => garment.id));
      cursor = page.nextCursor ?? undefined;
      pages += 1;
    } while (cursor && pages < 10);

    const expected = await clientPool.query<{ id: string }>(
      `select id from public.garments where id = any($1::text[])
        order by created_at desc, id desc`,
      [created.map((garment) => garment.id)],
    );
    expect(seen).toEqual(expected.rows.map((row) => row.id));
    expect(pages).toBe(3);
  });

  it("rejects malformed cursors and out-of-range page sizes", async () => {
    await expect(repoA.listPage({ after: "not-a-cursor" })).rejects.toBeInstanceOf(RepositoryValidationError);
    await expect(repoA.listPage({ limit: 0 })).rejects.toBeInstanceOf(RepositoryValidationError);
    await expect(repoA.listPage({ limit: 101 })).rejects.toBeInstanceOf(RepositoryValidationError);
  });

  it("updates only the supplied metadata and advances updatedAt", async () => {
    const garment = await repoA.create({
      name: "Slate Blazer",
      category: "outerwear",
      brand: "North",
      color: "slate",
    });
    await clientPool.query(
      "update public.garments set created_at = created_at - interval '1 minute', updated_at = updated_at - interval '1 minute' where id = $1",
      [garment.id],
    );
    const before = await repoA.getById(garment.id);

    const updated = await repoA.updateMetadata(garment.id, { name: "Slate Wool Blazer", brand: null });

    expect(updated).toMatchObject({ name: "Slate Wool Blazer", brand: null, color: "slate", category: "outerwear" });
    expect(updated.createdAt).toBe(before?.createdAt);
    expect(updated.updatedAt > updated.createdAt).toBe(true);
  });

  it("reports a missing garment on update and remove", async () => {
    await expect(repoA.updateMetadata("garment_missing", { name: "X" })).rejects.toBeInstanceOf(
      RepositoryEntityNotFoundError,
    );
    await expect(repoA.remove("garment_missing")).rejects.toBeInstanceOf(RepositoryEntityNotFoundError);
  });

  it("removes a garment", async () => {
    const garment = await repoA.create({ name: "Mesh Trainers", category: "footwear" });

    await repoA.remove(garment.id);

    expect(await repoA.getById(garment.id)).toBeNull();
    await expect(repoA.remove(garment.id)).rejects.toBeInstanceOf(RepositoryEntityNotFoundError);
  });

  it("never exposes or changes another member's garment", async () => {
    const garment = await repoA.create({ name: "Private Coat", category: "outerwear" });

    expect(await repoB.getById(garment.id)).toBeNull();
    const pageB = await repoB.listPage({ limit: 100 });
    expect(pageB.items.map((item) => item.id)).not.toContain(garment.id);
    await expect(repoB.updateMetadata(garment.id, { name: "Stolen" })).rejects.toBeInstanceOf(
      RepositoryEntityNotFoundError,
    );
    await expect(repoB.remove(garment.id)).rejects.toBeInstanceOf(RepositoryEntityNotFoundError);

    expect(await repoA.getById(garment.id)).toMatchObject({ name: "Private Coat" });
  });

  it("lists the member's own brands once each, never another member's", async () => {
    await repoA.create({ name: "Long Coat", category: "outerwear", brand: "Yohji Yamamoto" });
    await repoA.create({ name: "Wide Trousers", category: "bottoms", brand: "Yohji Yamamoto" });
    await repoA.create({ name: "Plain Tee", category: "tops" });
    await repoB.create({ name: "Other Coat", category: "outerwear", brand: "Private Label" });

    const brands = await repoA.brands();
    expect(brands.filter((brand) => brand === "Yohji Yamamoto")).toHaveLength(1);
    expect(brands).not.toContain("Private Label");
  });

  it("counts a piece as the member's own only when it is not a sample", async () => {
    await clientPool.query("delete from public.garments where workspace_id = $1", [memberB.workspaceId]);
    expect(await repoB.hasOwnPieces()).toBe(false);
    await repoB.create({ name: "Sample Tee", category: "tops" }, { sample: true });
    expect(await repoB.hasOwnPieces()).toBe(false);
    await repoB.create({ name: "Own Tee", category: "tops" });
    expect(await repoB.hasOwnPieces()).toBe(true);
  });

  it("refuses to remove a garment that an outfit still uses", async () => {
    const garment = await repoA.create({ name: "Structural Tote", category: "accessories" });
    const outfitId = `outfit_${randomUUID()}`;
    await clientPool.query(
      "insert into public.outfits (id, workspace_id, name) values ($1, $2, 'Evening Column')",
      [outfitId, memberA.workspaceId],
    );
    await clientPool.query(
      "insert into public.outfit_items (workspace_id, outfit_id, garment_id, position) values ($1, $2, $3, 0)",
      [memberA.workspaceId, outfitId, garment.id],
    );

    await expect(repoA.remove(garment.id)).rejects.toBeInstanceOf(RepositoryConflictError);
    expect(await repoA.getById(garment.id)).not.toBeNull();
  });

  it("leaves the looks that use a garment when asked, deleting a look left empty", async () => {
    const tote = await repoA.create({ name: "Tote", category: "accessories" });
    const boots = await repoA.create({ name: "Boots", category: "footwear" });
    const pair = `outfit_${randomUUID()}`;
    const alone = `outfit_${randomUUID()}`;
    await clientPool.query(
      "insert into public.outfits (id, workspace_id, name) values ($1, $3, 'Pair'), ($2, $3, 'Alone')",
      [pair, alone, memberA.workspaceId],
    );
    await clientPool.query(
      `insert into public.outfit_items (workspace_id, outfit_id, garment_id, position)
       values ($1, $2, $3, 0), ($1, $2, $4, 1), ($1, $5, $3, 0)`,
      [memberA.workspaceId, pair, tote.id, boots.id, alone],
    );

    expect([...await repoA.lookNamesUsing(tote.id)].sort()).toEqual(["Alone", "Pair"]);
    await repoA.remove(tote.id, { fromLooks: true });

    expect(await repoA.getById(tote.id)).toBeNull();
    const looks = await clientPool.query("select id from public.outfits where id = any($1::text[])", [[pair, alone]]);
    expect(looks.rows.map((row) => row.id)).toEqual([pair]);
    const items = await clientPool.query("select garment_id from public.outfit_items where outfit_id = $1", [pair]);
    expect(items.rows.map((row) => row.garment_id)).toEqual([boots.id]);
  });

  it("reports the ready front image as primaryMediaId", async () => {
    const garment = await repoA.create({ name: "Ink Denim", category: "bottoms" });
    const assetId = `asset_${randomUUID()}`;
    await clientPool.query(
      `insert into public.assets (id, workspace_id, storage_provider, storage_key, mime_type, byte_size, lifecycle_state)
       values ($1, $2, 'test', $3, 'image/webp', 1024, 'pending')`,
      [assetId, memberA.workspaceId, `${testPrefix}/${assetId}.webp`],
    );
    await clientPool.query(
      "insert into public.garment_assets (workspace_id, garment_id, asset_id, role) values ($1, $2, $3, 'front')",
      [memberA.workspaceId, garment.id, assetId],
    );

    // A front image still uploading is not a cover yet.
    expect((await repoA.getById(garment.id))?.primaryMediaId).toBeNull();

    await clientPool.query("update public.assets set lifecycle_state = 'ready', width = 800, height = 800, processor_version = 'test' where id = $1", [assetId]);
    expect((await repoA.getById(garment.id))?.primaryMediaId).toBe(assetId);
    const listed = (await repoA.listPage({ limit: 100 })).items.find((item) => item.id === garment.id);
    expect(listed?.primaryMediaId).toBe(assetId);
  });
});
