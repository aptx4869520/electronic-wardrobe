import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { afterAll, describe, expect, it } from "vitest";
import { bootstrapPersonalWorkspace } from "@/features/auth/services/bootstrap-personal-workspace";
import { createPostgresCurrentMemberGarmentRepository } from "@/features/garments/repositories/postgres-current-member-garment-repository";
import { createPostgresCurrentMemberGarmentMediaRepository } from "@/features/media/repositories/postgres-current-member-garment-media-repository";
import { createGarmentImageService } from "@/features/media/services/garment-image-upload";
import { createPostgresCurrentMemberOutfitRepository } from "@/features/outfits/repositories/postgres-current-member-outfit-repository";
import { DEMO_WARDROBE_SAMPLES, NEW_ACCOUNT_SAMPLES, SAMPLE_PIECES } from "@/features/samples/sample-pieces";
import { seedSamplePieces } from "@/features/samples/server/seed-sample-pieces";
import { createSupabaseMediaObjectStore } from "@/lib/server/media/supabase-media-object-store";
import { createTransactionRunner, type SqlTransaction } from "@/lib/server/database/transaction";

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

describeFlow("sample pieces for a new account (local database and Storage)", () => {
  const clientPool = pool as Pool;
  const runTransaction = createTransactionRunner(async () => {
    const client = await clientPool.connect();
    return client as unknown as SqlTransaction & { release(destroy?: boolean): void };
  });
  const store = configured
    ? createSupabaseMediaObjectStore({ url: storageUrl as string, serviceKey: serviceKey as string, bucket: "garment-images" })
    : (null as never);

  afterAll(async () => {
    await clientPool.end();
  });

  it("adds the new-account samples, then only the missing demo pieces, and nothing on a repeat", async () => {
    const member = await bootstrapPersonalWorkspace(runTransaction, {
      provider: "supabase",
      providerSubject: `integration-samples-${randomUUID()}`,
      displayName: "Sample tester",
      avatarUrl: null,
    });
    const garments = createPostgresCurrentMemberGarmentRepository(runTransaction, member);
    const outfits = createPostgresCurrentMemberOutfitRepository(runTransaction, member);
    const images = createGarmentImageService({
      context: member,
      media: createPostgresCurrentMemberGarmentMediaRepository(runTransaction, member),
      store,
      remover: null,
    });

    const first = await seedSamplePieces({ garments, images, outfits }, NEW_ACCOUNT_SAMPLES);

    expect(first.addedGarmentIds).toHaveLength(4);
    expect(first.addedLooks).toBe(1);
    const listed = (await garments.listPage()).items;
    expect(listed).toHaveLength(4);
    for (const garment of listed) expect(garment).toMatchObject({ isSample: true, hiddenFromFriends: true });

    const urls = await images.readImageUrls(first.addedGarmentIds);
    for (const id of first.addedGarmentIds) {
      expect(urls.get(id)?.front).toBeTruthy();
      expect(urls.get(id)?.back).toBeTruthy();
    }
    // The coat ships with depth maps; the trainers do not.
    expect(urls.get(first.addedGarmentIds[0])?.frontDepth).toBeTruthy();

    // The whole demo wardrobe on top: only the six missing pieces, and the three demo looks.
    const demo = await seedSamplePieces({ garments, images, outfits }, DEMO_WARDROBE_SAMPLES);
    expect(demo.addedGarmentIds).toHaveLength(Object.keys(SAMPLE_PIECES).length - 4);
    expect(demo.addedLooks).toBe(3);
    const city = (await outfits.listPage()).items.find((look) => look.name === "City Monochrome");
    expect(city?.garmentIds.slice(0, 3)).toEqual(first.addedGarmentIds.slice(0, 3));

    // Again: nothing new.
    expect(await seedSamplePieces({ garments, images, outfits }, DEMO_WARDROBE_SAMPLES)).toEqual({ addedGarmentIds: [], addedLooks: 0 });
    expect((await garments.listPage()).items).toHaveLength(Object.keys(SAMPLE_PIECES).length);
    expect((await outfits.listPage()).items).toHaveLength(4);
  });
});
