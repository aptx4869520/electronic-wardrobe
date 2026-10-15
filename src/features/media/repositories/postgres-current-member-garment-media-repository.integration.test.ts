import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  bootstrapPersonalWorkspace,
  type AuthorizedPersonalWorkspaceContext,
} from "@/features/auth/services/bootstrap-personal-workspace";
import type { CurrentMemberGarmentRepository } from "@/features/garments/repositories/current-member-garment-repository";
import { createPostgresCurrentMemberGarmentRepository } from "@/features/garments/repositories/postgres-current-member-garment-repository";
import type { CurrentMemberGarmentMediaRepository } from "@/features/media/repositories/current-member-garment-media-repository";
import { createPostgresCurrentMemberGarmentMediaRepository } from "@/features/media/repositories/postgres-current-member-garment-media-repository";
import { createPostgresCurrentMemberOutfitRepository } from "@/features/outfits/repositories/postgres-current-member-outfit-repository";
import {
  RepositoryConflictError,
  RepositoryEntityNotFoundError,
} from "@/lib/errors/repository-error";
import {
  createTransactionRunner,
  type SqlTransaction,
  type TransactionRunner,
} from "@/lib/server/database/transaction";

// Runs against the isolated local Supabase database only; skipped without TEST_DATABASE_URL.
const connectionString = process.env.TEST_DATABASE_URL;
const testPrefix = `media-repo-${randomUUID()}`;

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

const newAssetId = () => `asset_${randomUUID()}`;

describeDatabase("PostgreSQL current-member garment media repository", () => {
  const clientPool = pool as Pool;
  const runTransaction = transactionRunner(clientPool);
  let memberA: AuthorizedPersonalWorkspaceContext;
  let memberB: AuthorizedPersonalWorkspaceContext;
  let garmentsA: CurrentMemberGarmentRepository;
  let mediaA: CurrentMemberGarmentMediaRepository;
  let mediaB: CurrentMemberGarmentMediaRepository;

  const assetState = async (assetId: string) =>
    (await clientPool.query<{ lifecycle_state: string }>(
      "select lifecycle_state from public.assets where id = $1",
      [assetId],
    )).rows[0]?.lifecycle_state ?? null;

  // Begins and completes an upload; returns the asset ID.
  async function addImage(garmentId: string, role: "front" | "back", media = mediaA) {
    const assetId = newAssetId();
    await media.beginUpload({
      assetId,
      garmentId,
      storageProvider: "test",
      sourceKey: `${testPrefix}/${assetId}/source.jpg`,
      mimeType: "image/jpeg",
      byteSize: 2048,
    });
    const result = await media.completeUpload({
      assetId,
      garmentId,
      role,
      storageKey: `${testPrefix}/${assetId}/display.webp`,
      mimeType: "image/webp",
      byteSize: 1024,
      checksum: "sha256-test",
      width: 1254,
      height: 1254,
      processorVersion: "test-v1",
    });
    return { assetId, ...result };
  }

  beforeAll(async () => {
    const identity = (suffix: string) => ({
      provider: "firebase" as const,
      providerSubject: `${testPrefix}-${suffix}`,
      displayName: `Member ${suffix}`,
      avatarUrl: null,
    });
    memberA = await bootstrapPersonalWorkspace(runTransaction, identity("a"));
    memberB = await bootstrapPersonalWorkspace(runTransaction, identity("b"));
    garmentsA = createPostgresCurrentMemberGarmentRepository(runTransaction, memberA);
    mediaA = createPostgresCurrentMemberGarmentMediaRepository(runTransaction, memberA);
    mediaB = createPostgresCurrentMemberGarmentMediaRepository(runTransaction, memberB);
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

  it("records a pending upload idempotently and counts it toward the quota", async () => {
    const garment = await garmentsA.create({ name: "Pleated Skirt", category: "bottoms" });
    const since = new Date(Date.now() - 1000);
    const before = await mediaA.countUploadsSince(since);
    const input = {
      assetId: newAssetId(),
      garmentId: garment.id,
      storageProvider: "test",
      sourceKey: `${testPrefix}/pending/source.jpg`,
      mimeType: "image/jpeg",
      byteSize: 4096,
    };

    const first = await mediaA.beginUpload(input);
    expect(await mediaA.beginUpload(input)).toEqual(first);
    expect(first).toEqual({
      assetId: input.assetId,
      storageProvider: "test",
      storageKey: input.sourceKey,
      mimeType: "image/jpeg",
      byteSize: 4096,
    });
    expect(await mediaA.getPending(input.assetId)).toEqual(first);
    expect(await mediaA.countUploadsSince(since)).toBe(before + 1);

    await expect(mediaA.beginUpload({ ...input, sourceKey: `${testPrefix}/other.jpg` }))
      .rejects.toBeInstanceOf(RepositoryConflictError);
  });

  it("refuses uploads and reads across workspaces", async () => {
    const garment = await garmentsA.create({ name: "Private Coat", category: "outerwear" });
    const assetId = newAssetId();

    await expect(mediaB.beginUpload({
      assetId,
      garmentId: garment.id,
      storageProvider: "test",
      sourceKey: `${testPrefix}/b/source.jpg`,
      mimeType: "image/jpeg",
      byteSize: 1,
    })).rejects.toBeInstanceOf(RepositoryEntityNotFoundError);

    const { assetId: ownAsset } = await addImage(garment.id, "front");
    expect(await mediaB.listGarmentImages([garment.id])).toEqual(new Map());
    expect(await mediaB.getPending(ownAsset)).toBeNull();
    // Another workspace cannot reuse a taken asset ID either.
    await expect(mediaB.beginUpload({
      assetId: ownAsset,
      garmentId: (await createPostgresCurrentMemberGarmentRepository(runTransaction, memberB)
        .create({ name: "B top", category: "tops" })).id,
      storageProvider: "test",
      sourceKey: `${testPrefix}/b/steal.jpg`,
      mimeType: "image/jpeg",
      byteSize: 1,
    })).rejects.toBeInstanceOf(RepositoryConflictError);
  });

  it("makes a completed upload the cover and reports front and back images", async () => {
    const garment = await garmentsA.create({ name: "Poplin Shirt", category: "tops" });
    const front = await addImage(garment.id, "front");
    const back = await addImage(garment.id, "back");

    expect(front.replaced).toBeNull();
    expect((await garmentsA.getById(garment.id))?.primaryMediaId).toBe(front.assetId);
    const images = await mediaA.listGarmentImages([garment.id]);
    expect(images.get(garment.id)).toEqual({
      front: { assetId: front.assetId, storageProvider: "test", storageKey: `${testPrefix}/${front.assetId}/display.webp` },
      back: { assetId: back.assetId, storageProvider: "test", storageKey: `${testPrefix}/${back.assetId}/display.webp` },
    });
    expect(await mediaA.getPending(front.assetId)).toBeNull();
  });

  it("replaces a cover, queues the old image for cleanup, and forgets it afterwards", async () => {
    const garment = await garmentsA.create({ name: "Wide Trousers", category: "bottoms" });
    const first = await addImage(garment.id, "front");
    const second = await addImage(garment.id, "front");

    expect(second.replaced).toEqual({
      assetId: first.assetId,
      storageProvider: "test",
      storageKey: `${testPrefix}/${first.assetId}/display.webp`,
    });
    expect(await assetState(first.assetId)).toBe("deleting");
    expect((await garmentsA.getById(garment.id))?.primaryMediaId).toBe(second.assetId);
    expect((await mediaA.listDeleting(100)).map((item) => item.assetId)).toContain(first.assetId);

    await mediaA.forgetDeleted(first.assetId);
    await mediaA.forgetDeleted(first.assetId);
    expect(await assetState(first.assetId)).toBeNull();
    // forgetDeleted never removes a live image.
    await mediaA.forgetDeleted(second.assetId);
    expect(await assetState(second.assetId)).toBe("ready");
  });

  it("treats completing the current cover again as a no-op and rejects unknown assets", async () => {
    const garment = await garmentsA.create({ name: "Knit", category: "tops" });
    const { assetId } = await addImage(garment.id, "front");

    await expect(mediaA.completeUpload({
      assetId,
      garmentId: garment.id,
      role: "front",
      storageKey: "ignored",
      mimeType: "image/webp",
      byteSize: 1,
      checksum: "x",
      width: 1,
      height: 1,
      processorVersion: "x",
    })).resolves.toEqual({ replaced: null });

    await expect(mediaA.completeUpload({
      assetId: newAssetId(),
      garmentId: garment.id,
      role: "back",
      storageKey: "k",
      mimeType: "image/webp",
      byteSize: 1,
      checksum: "x",
      width: 1,
      height: 1,
      processorVersion: "x",
    })).rejects.toBeInstanceOf(RepositoryEntityNotFoundError);
  });

  it("marks a failed upload without touching ready images", async () => {
    const garment = await garmentsA.create({ name: "Tote", category: "accessories" });
    const ready = await addImage(garment.id, "front");
    const pendingId = newAssetId();
    await mediaA.beginUpload({
      assetId: pendingId,
      garmentId: garment.id,
      storageProvider: "test",
      sourceKey: `${testPrefix}/${pendingId}/source.jpg`,
      mimeType: "image/jpeg",
      byteSize: 1,
    });

    await mediaA.markFailed(pendingId);
    await mediaA.markFailed(ready.assetId);

    expect(await assetState(pendingId)).toBe("failed");
    expect(await assetState(ready.assetId)).toBe("ready");
  });

  it("queues a deleted garment's images for cleanup, but not when the delete is rejected", async () => {
    const kept = await garmentsA.create({ name: "In a look", category: "footwear" });
    const keptImage = await addImage(kept.id, "front");
    await createPostgresCurrentMemberOutfitRepository(runTransaction, memberA)
      .create({ id: `outfit_${randomUUID()}`, name: "Look", garmentIds: [kept.id] });

    await expect(garmentsA.remove(kept.id)).rejects.toBeInstanceOf(RepositoryConflictError);
    expect(await assetState(keptImage.assetId)).toBe("ready");

    const removed = await garmentsA.create({ name: "Gone", category: "tops" });
    const front = await addImage(removed.id, "front");
    const back = await addImage(removed.id, "back");
    await garmentsA.remove(removed.id);

    expect(await assetState(front.assetId)).toBe("deleting");
    expect(await assetState(back.assetId)).toBe("deleting");
  });
});
