import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { afterAll, describe, expect, it } from "vitest";
import { bootstrapPersonalWorkspace } from "@/features/auth/services/bootstrap-personal-workspace";
import { createPostgresCurrentMemberGarmentRepository } from "@/features/garments/repositories/postgres-current-member-garment-repository";
import { createPostgresCurrentMemberGarmentMediaRepository } from "@/features/media/repositories/postgres-current-member-garment-media-repository";
import { createGarmentImageService } from "@/features/media/services/garment-image-upload";
import { createPostgresCurrentMemberOutfitRepository } from "@/features/outfits/repositories/postgres-current-member-outfit-repository";
import { SAMPLE_LOOK_NAME, SAMPLE_PIECES } from "@/features/samples/sample-pieces";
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

  it("adds the sample pieces with readable images and depth maps, hidden from friends, and one look", async () => {
    const member = await bootstrapPersonalWorkspace(runTransaction, {
      provider: "firebase",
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

    const { garmentIds } = await seedSamplePieces({ garments, images, outfits });

    expect(garmentIds).toHaveLength(SAMPLE_PIECES.length);
    const listed = (await garments.listPage()).items;
    expect(listed).toHaveLength(SAMPLE_PIECES.length);
    for (const garment of listed) expect(garment).toMatchObject({ isSample: true, hiddenFromFriends: true });

    const urls = await images.readImageUrls(garmentIds);
    for (const [index, id] of garmentIds.entries()) {
      const set = urls.get(id);
      expect(set?.front).toBeTruthy();
      expect(set?.back).toBeTruthy();
      // Every piece but the trainers ships with depth maps.
      if (SAMPLE_PIECES[index].asset !== "mesh-trainers") expect(set?.frontDepth).toBeTruthy();
    }

    const looks = (await outfits.listPage()).items;
    expect(looks).toHaveLength(1);
    expect(looks[0]).toMatchObject({ name: SAMPLE_LOOK_NAME, garmentIds });
  });
});
