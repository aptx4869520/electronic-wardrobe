import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  bootstrapPersonalWorkspace,
  type AuthorizedPersonalWorkspaceContext,
} from "@/features/auth/services/bootstrap-personal-workspace";
import { createPostgresCurrentMemberGarmentRepository } from "@/features/garments/repositories/postgres-current-member-garment-repository";
import { createPostgresCurrentMemberGarmentMediaRepository } from "@/features/media/repositories/postgres-current-member-garment-media-repository";
import {
  createGarmentImageService,
  GarmentImageUploadError,
  MEDIA_POLICY,
} from "@/features/media/services/garment-image-upload";
import { BackgroundRemovalUnavailableError, type BackgroundRemover } from "@/lib/server/media/background-remover";
import { createSupabaseMediaObjectStore } from "@/lib/server/media/supabase-media-object-store";
import {
  createTransactionRunner,
  type SqlTransaction,
} from "@/lib/server/database/transaction";

// Needs the local database and local Storage; skipped unless both are configured.
const databaseUrl = process.env.TEST_DATABASE_URL;
const storageUrl = process.env.TEST_SUPABASE_URL;
const serviceKey = process.env.TEST_SUPABASE_SERVICE_ROLE_KEY;
if (databaseUrl && !databaseUrl.startsWith("postgresql://postgres:postgres@127.0.0.1:54322/")) {
  throw new Error("TEST_DATABASE_URL must target the local Supabase database");
}
if (storageUrl && new URL(storageUrl).host !== "127.0.0.1:54321") {
  throw new Error("TEST_SUPABASE_URL must target the local Supabase stack");
}
const configured = Boolean(databaseUrl && storageUrl && serviceKey);
const describeFlow = configured ? describe : describe.skip;
const pool = configured ? new Pool({ connectionString: databaseUrl, max: 4 }) : null;
const testPrefix = `image-flow-${randomUUID()}`;

async function photo(width = 600, height = 800) {
  return new Uint8Array(await sharp({
    create: { width, height, channels: 3, background: { r: 225, g: 222, b: 215 } },
  }).composite([{
    input: await sharp({ create: { width: width / 2, height: height / 2, channels: 3, background: "#222" } }).png().toBuffer(),
    left: width / 4,
    top: height / 4,
  }]).jpeg().toBuffer());
}

// A fake provider: returns a cutout of a dark rectangle, or fails on demand.
function fakeRemover(mode: { fail: boolean }): BackgroundRemover & { calls: string[] } {
  const calls: string[] = [];
  return {
    version: "fake-remover-v1",
    calls,
    async removeBackground(sourceUrl) {
      calls.push(sourceUrl);
      if (mode.fail) throw new BackgroundRemovalUnavailableError("busy");
      const source = await fetch(sourceUrl);
      expect(source.ok).toBe(true);
      const box = await sharp({ create: { width: 200, height: 300, channels: 4, background: { r: 30, g: 30, b: 30, alpha: 1 } } }).png().toBuffer();
      return new Uint8Array(await sharp({
        create: { width: 600, height: 800, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
      }).composite([{ input: box, left: 200, top: 250 }]).png().toBuffer());
    },
  };
}

describeFlow("garment image upload flow (local database and Storage)", () => {
  const clientPool = pool as Pool;
  const runTransaction = createTransactionRunner(async () => {
    const client = await clientPool.connect();
    return client as unknown as SqlTransaction & { release(destroy?: boolean): void };
  });
  const store = configured
    ? createSupabaseMediaObjectStore({ url: storageUrl as string, serviceKey: serviceKey as string, bucket: "garment-images" })
    : (null as never);
  const removerMode = { fail: false };
  const remover = fakeRemover(removerMode);
  // A fake masker: white where the fake remover's garment rectangle is; records the category.
  const maskCategories: string[] = [];
  const masker = {
    version: "fake-masker-v1",
    async warmUp() {},
    async maskGarment(_source: string, category: string) {
      maskCategories.push(category);
      const white = await sharp({ create: { width: 200, height: 300, channels: 3, background: "#fff" } }).png().toBuffer();
      return new Uint8Array(await sharp({ create: { width: 600, height: 800, channels: 3, background: "#000" } })
        .composite([{ input: white, left: 200, top: 250 }]).jpeg().toBuffer());
    },
  };
  // A fake depth model: a flat grey map; records the inputs it was given.
  const depthInputs: string[] = [];
  const depth = {
    version: "fake-depth-v1",
    async estimateDepth(source: string) {
      depthInputs.push(source);
      return new Uint8Array(await sharp({ create: { width: 768, height: 768, channels: 3, background: "#777" } }).png().toBuffer());
    },
  };
  let member: AuthorizedPersonalWorkspaceContext;

  const service = (now?: () => Date) => createGarmentImageService({
    context: member,
    media: createPostgresCurrentMemberGarmentMediaRepository(runTransaction, member),
    store,
    remover,
    masker,
    depth,
    garments: createPostgresCurrentMemberGarmentRepository(runTransaction, member),
    now,
  });

  async function upload(garmentId: string, role: "front" | "back", bytes: Uint8Array<ArrayBuffer>, contentType = "image/jpeg") {
    const begun = await service().begin({ garmentId, role, mimeType: "image/jpeg", byteSize: bytes.byteLength });
    const put = await fetch(begun.uploadUrl, { method: "PUT", headers: { "content-type": contentType }, body: bytes });
    expect(put.ok).toBe(true);
    return { begun, finalized: await service().finalize({ assetId: begun.assetId }) };
  }

  const objectKeys = async (assetId: string) =>
    (await clientPool.query<{ storage_key: string; lifecycle_state: string; processor_version: string | null }>(
      "select storage_key, lifecycle_state, processor_version from public.assets where id = $1",
      [assetId],
    )).rows[0];

  beforeAll(async () => {
    member = await bootstrapPersonalWorkspace(runTransaction, {
      provider: "supabase",
      providerSubject: `${testPrefix}-member`,
      displayName: "Uploader",
      avatarUrl: null,
    });
  });

  afterAll(async () => {
    const assets = await clientPool.query<{ storage_key: string }>(
      "select storage_key from public.assets where workspace_id = $1",
      [member.workspaceId],
    );
    await store.remove(assets.rows.flatMap((row) => [row.storage_key, row.storage_key.replace("display.webp", "depth.png")]));
    await clientPool.query("delete from public.workspaces where id = $1", [member.workspaceId]);
    await clientPool.query("delete from public.app_users where id = $1", [member.appUserId]);
    await clientPool.end();
  });

  it("uploads, removes the background, stores a square display image, and serves it", async () => {
    const garment = await createPostgresCurrentMemberGarmentRepository(runTransaction, member)
      .create({ name: "Skirt", category: "bottoms" });
    removerMode.fail = false;
    const { begun, finalized } = await upload(garment.id, "front", await photo());

    expect(finalized).toEqual({ garmentId: garment.id, role: "front", backgroundRemoved: true, packshotSetAside: false });
    const record = await objectKeys(begun.assetId);
    expect(record).toMatchObject({ lifecycle_state: "ready", processor_version: "fake-remover-v1+fake-masker-v1" });
    expect(maskCategories.at(-1)).toBe("bottoms");
    expect(record?.storage_key).toMatch(new RegExp(`/garments/${garment.id}/front/${begun.assetId}/display\\.webp$`));
    // The source photo is not kept.
    expect(await store.stat(record?.storage_key.replace("display.webp", "source.jpg") as string)).toBeNull();

    const urls = await service().readImageUrls([garment.id]);
    const served = await fetch(urls.get(garment.id)?.front as string);
    const metadata = await sharp(new Uint8Array(await served.arrayBuffer())).metadata();
    expect(metadata).toMatchObject({ format: "webp", hasAlpha: true });
    expect(metadata.width).toBe(metadata.height);

    // The cutout also gets a small square depth map beside it, for the 3D relief (ADR 0025).
    expect(depthInputs.at(-1)).toMatch(/^data:image\/jpeg;base64,/);
    const depthUrl = urls.get(garment.id)?.frontDepth;
    expect(depthUrl).toBeTruthy();
    const depthMap = await sharp(new Uint8Array(await (await fetch(depthUrl as string)).arrayBuffer())).metadata();
    expect(depthMap).toMatchObject({ format: "png", width: 512, height: 512 });
  });

  it("keeps the photo when background removal is unavailable", async () => {
    const garment = await createPostgresCurrentMemberGarmentRepository(runTransaction, member)
      .create({ name: "Coat", category: "outerwear" });
    removerMode.fail = true;
    const { begun, finalized } = await upload(garment.id, "back", await photo());

    expect(finalized.backgroundRemoved).toBe(false);
    // A photo has no outline to build a relief from, so no depth map is made.
    expect((await service().readImageUrls([garment.id])).get(garment.id)?.frontDepth).toBeUndefined();
    expect(await objectKeys(begun.assetId)).toMatchObject({ lifecycle_state: "ready", processor_version: MEDIA_POLICY.photoProcessorVersion });
    // A back image alone still gives the garment something to show.
    expect((await service().readImageUrls([garment.id])).get(garment.id)?.front).toBeTruthy();
  });

  it("replaces a cover and removes the old object", async () => {
    const garment = await createPostgresCurrentMemberGarmentRepository(runTransaction, member)
      .create({ name: "Shirt", category: "tops" });
    removerMode.fail = false;
    const first = await upload(garment.id, "front", await photo());
    const firstKey = (await objectKeys(first.begun.assetId))?.storage_key as string;
    await upload(garment.id, "front", await photo(500, 700));

    expect(await objectKeys(first.begun.assetId)).toBeUndefined();
    expect(await store.stat(firstKey)).toBeNull();
    // Its depth map goes with it.
    expect(await store.stat(firstKey.replace("display.webp", "depth.png"))).toBeNull();
  });

  it("rejects finalize before the upload, mismatched files, and other workspaces' garments", async () => {
    const garment = await createPostgresCurrentMemberGarmentRepository(runTransaction, member)
      .create({ name: "Tote", category: "accessories" });

    const begun = await service().begin({ garmentId: garment.id, role: "front", mimeType: "image/jpeg", byteSize: 10 });
    await expect(service().finalize({ assetId: begun.assetId })).rejects.toMatchObject({ code: "upload-missing" });

    // Declared JPEG, uploaded as PNG.
    const png = new Uint8Array(await sharp({ create: { width: 8, height: 8, channels: 3, background: "#000" } }).png().toBuffer());
    const mismatched = await service().begin({ garmentId: garment.id, role: "front", mimeType: "image/jpeg", byteSize: png.byteLength });
    await fetch(mismatched.uploadUrl, { method: "PUT", headers: { "content-type": "image/png" }, body: png });
    await expect(service().finalize({ assetId: mismatched.assetId })).rejects.toMatchObject({ code: "invalid-image" });
    expect((await objectKeys(mismatched.assetId))?.lifecycle_state).toBe("failed");

    await expect(service().begin({
      garmentId: `garment_${randomUUID()}`, role: "front", mimeType: "image/jpeg", byteSize: 10,
    })).rejects.toMatchObject({ code: "not-found" });
    await expect(service().begin({
      garmentId: garment.id, role: "side", mimeType: "image/gif", byteSize: 10,
    })).rejects.toBeInstanceOf(GarmentImageUploadError);
  });

  it("enforces the daily upload limit", async () => {
    const garment = await createPostgresCurrentMemberGarmentRepository(runTransaction, member)
      .create({ name: "Boots", category: "footwear" });
    const media = createPostgresCurrentMemberGarmentMediaRepository(runTransaction, member);
    const used = await media.countUploadsSince(new Date(Date.now() - 86_400_000));
    for (let index = used; index < MEDIA_POLICY.dailyUploadLimit; index += 1) {
      await media.beginUpload({
        assetId: `asset_${randomUUID()}`,
        garmentId: garment.id,
        storageProvider: "supabase-storage",
        sourceKey: `${testPrefix}/${index}/source.jpg`,
        mimeType: "image/jpeg",
        byteSize: 1,
      });
    }
    await expect(service().begin({ garmentId: garment.id, role: "front", mimeType: "image/jpeg", byteSize: 10 }))
      .rejects.toMatchObject({ code: "quota-exceeded" });
    // The window rolls: a day later the same member may upload again.
    const tomorrow = () => new Date(Date.now() + 86_400_000 + 60_000);
    await expect(service(tomorrow).begin({ garmentId: garment.id, role: "front", mimeType: "image/jpeg", byteSize: 10 }))
      .resolves.toHaveProperty("uploadUrl");
  });
});
