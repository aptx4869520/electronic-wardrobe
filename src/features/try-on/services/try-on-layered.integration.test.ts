import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import { Pool } from "pg";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  bootstrapPersonalWorkspace,
  type AuthorizedPersonalWorkspaceContext,
} from "@/features/auth/services/bootstrap-personal-workspace";
import type { GarmentMeasurements } from "@/features/garments/measurements";
import { createPostgresCurrentMemberGarmentRepository } from "@/features/garments/repositories/postgres-current-member-garment-repository";
import type { GarmentCategory } from "@/features/garments/types";
import { createPostgresCurrentMemberGarmentMediaRepository } from "@/features/media/repositories/postgres-current-member-garment-media-repository";
import { createGarmentImageService } from "@/features/media/services/garment-image-upload";
import { readFileSync } from "node:fs";
import { parseBodyModel } from "@/features/try-on/body/body-model";
import { createPostgresTryOnRepository } from "@/features/try-on/repositories/postgres-try-on-repository";
import { bodyMannequinsFrom } from "@/features/try-on/server/draw-body-mannequin";
import { createTryOnService, FASHN_CUTOUT_MODEL, FASHN_TRY_ON_MODEL } from "@/features/try-on/services/try-on-service";
import type { PredictionTarget, ReplicatePredictions } from "@/lib/server/media/replicate-predictions";
import { createSupabaseMediaObjectStore } from "@/lib/server/media/supabase-media-object-store";
import { createTransactionRunner, type SqlTransaction } from "@/lib/server/database/transaction";

// Looks whose pieces have their sizes (ADR 0052) on the local database and Storage, with fake models:
// since ADR 0081 their picture is FASHN's like any other look's, on the body the sliders set, and laying
// them on by code is the free preview's. Skipped unless both are configured.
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
const FIXTURES = fileURLToPath(new URL("../layering/__fixtures__/", import.meta.url));

// Fake models that finish at once; the cutout hands back a transparent PNG.
function fakePredictions() {
  const started: PredictionTarget[] = [];
  const predictions: ReplicatePredictions = {
    async start(target) {
      started.push(target);
      return `p${started.length}`;
    },
    async check(id) {
      const target = started[Number(id.slice(1)) - 1];
      return { status: "succeeded", output: target.model === FASHN_CUTOUT_MODEL ? "fake:cutout" : `fake:${id}` };
    },
    async download(url) {
      if (url === "fake:cutout") {
        return new Uint8Array(await sharp({ create: { width: 768, height: 1024, channels: 4, background: { r: 90, g: 90, b: 90, alpha: 0.5 } } }).png().toBuffer());
      }
      return new Uint8Array(await sharp({ create: { width: 864, height: 1184, channels: 3, background: "#ddd" } }).jpeg().toBuffer());
    },
  };
  return { started, predictions };
}

describeFlow("sized looks and the laid-flat preview (local database and Storage)", () => {
  const clientPool = pool as Pool;
  const runTransaction = createTransactionRunner(async () => {
    const client = await clientPool.connect();
    return client as unknown as SqlTransaction & { release(destroy?: boolean): void };
  });
  const store = configured
    ? createSupabaseMediaObjectStore({ url: storageUrl as string, serviceKey: serviceKey as string, bucket: "garment-images" })
    : (null as never);
  const fake = fakePredictions();
  // Any body the sliders make, from their model as the server reads it (ADR 0054).
  const modelFile = readFileSync(fileURLToPath(new URL("../../../../public/body/studio-neutral-v15.bin", import.meta.url)));
  const mannequins = bodyMannequinsFrom(async () =>
    parseBodyModel(modelFile.buffer.slice(modelFile.byteOffset, modelFile.byteOffset + modelFile.byteLength)));
  let member: AuthorizedPersonalWorkspaceContext;
  const ids: Record<string, string> = {};

  const service = () => createTryOnService({
    workspaceId: member.workspaceId,
    tryOns: createPostgresTryOnRepository(runTransaction, member.workspaceId),
    garments: createPostgresCurrentMemberGarmentRepository(runTransaction, member),
    media: createPostgresCurrentMemberGarmentMediaRepository(runTransaction, member),
    store,
    predictions: fake.predictions,
    dailyLimit: null,
    siteDailyLimit: null,
    mannequins,
  });

  // A piece uploaded through the real image flow, its cut-out one of the experiment's outlines (or a
  // plain box).
  async function piece(name: string, category: GarmentCategory, extra: { subcategory?: string; measurements: GarmentMeasurements; outline?: string }) {
    const garment = await createPostgresCurrentMemberGarmentRepository(runTransaction, member)
      .create({ name, category, subcategory: extra.subcategory ?? null, measurements: extra.measurements });
    let cutout: Uint8Array;
    if (extra.outline) {
      const { data, info } = await sharp(`${FIXTURES}${extra.outline}-cut.png`).greyscale().raw().toBuffer({ resolveWithObject: true });
      const rgba = new Uint8Array(info.width * info.height * 4);
      for (let i = 0; i < info.width * info.height; i += 1) rgba.set([60, 60, 70, data[i] > 127 ? 255 : 0], i * 4);
      cutout = new Uint8Array(await sharp(rgba, { raw: { width: info.width, height: info.height, channels: 4 } }).png().toBuffer());
    } else {
      const box = await sharp({ create: { width: 200, height: 300, channels: 4, background: { r: 40, g: 40, b: 120, alpha: 1 } } }).png().toBuffer();
      cutout = new Uint8Array(await sharp({ create: { width: 400, height: 500, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
        .composite([{ input: box, left: 100, top: 100 }]).png().toBuffer());
    }
    const images = createGarmentImageService({
      context: member,
      media: createPostgresCurrentMemberGarmentMediaRepository(runTransaction, member),
      store,
      remover: { version: "fake-remover-v1", removeBackground: async () => cutout },
    });
    const bytes = new Uint8Array(await sharp({ create: { width: 768, height: 1024, channels: 3, background: "#ddd" } }).jpeg().toBuffer());
    const begun = await images.begin({ garmentId: garment.id, role: "front", mimeType: "image/jpeg", byteSize: bytes.byteLength });
    await fetch(begun.uploadUrl, { method: "PUT", headers: { "content-type": "image/jpeg" }, body: bytes });
    await images.finalize({ assetId: begun.assetId });
    return garment.id;
  }

  async function runToEnd(start: Awaited<ReturnType<ReturnType<typeof service>["start"]>>) {
    let view = start;
    for (let guard = 0; view.status === "processing" && guard < 20; guard += 1) view = (await service().advance(view.id)) ?? view;
    return view;
  }

  const modelsSince = (before: number) => fake.started.slice(before).map((target) => target.version ?? target.model);

  beforeAll(async () => {
    member = await bootstrapPersonalWorkspace(runTransaction, {
      provider: "firebase",
      providerSubject: `try-on-layered-${randomUUID()}`,
      displayName: "Layered try-on tester",
      avatarUrl: null,
    });
    ids.trousers = await piece("Pleated trousers", "bottoms", { subcategory: "trousers", outline: "trousers", measurements: { waist: 76, total: 101 } });
    ids.shirt = await piece("Knot shirt", "tops", { outline: "frog-shirt", measurements: { shoulder: 58, length: 91.5, sleeve: 54 } });
    ids.boots = await piece("Boots", "footwear", { measurements: {} });
  }, 60_000);

  afterAll(async () => {
    const keys = await clientPool.query<{ storage_key: string }>(
      `select storage_key from public.assets where workspace_id = $1
       union all select storage_key from public.try_on_looks where workspace_id = $1 and storage_key is not null`,
      [member.workspaceId],
    );
    await store.remove(keys.rows.flatMap((row) => ["depth.png", "opening.png", "opening-rough.png"]
      .map((name) => row.storage_key.replace("display.webp", name)).concat(row.storage_key)));
    await clientPool.query("delete from public.workspaces where id = $1", [member.workspaceId]);
    await clientPool.query("delete from public.app_users where id = $1", [member.appUserId]);
    await clientPool.end();
  });

  it("dresses a sized look with FASHN like any other, not laid on (ADR 0081)", async () => {
    const before = fake.started.length;
    const start = await service().start([ids.boots, ids.shirt, ids.trousers]);
    expect(start).toMatchObject({ status: "processing", step: 0, steps: 4 });
    const done = await runToEnd(start);
    expect(done.status).toBe("ready");
    expect(modelsSince(before)).toEqual([FASHN_TRY_ON_MODEL, FASHN_TRY_ON_MODEL, FASHN_TRY_ON_MODEL, FASHN_CUTOUT_MODEL]);
    const record = await clientPool.query<{ look_key: string }>("select look_key from public.try_on_looks where id = $1", [(done as { id: string }).id]);
    expect(record.rows[0].look_key.startsWith("fashn1|studio-neutral-v15|")).toBe(true);
    // Sizes are the preview's: they are not part of the picture's key.
    expect(record.rows[0].look_key).not.toContain("~waist=");
  }, 30_000);

  it("dresses the look on the body the sliders set, as its own picture, and previews it laid flat", async () => {
    const body = { height: 160, shoulders: 38, chest: 88, waist: 62, hips: 86 };
    const before = fake.started.length;
    const done = await runToEnd(await service().start([ids.shirt, ids.trousers], "front", body));
    expect(done.status).toBe("ready");
    const record = await clientPool.query<{ look_key: string }>("select look_key from public.try_on_looks where id = $1", [(done as { id: string }).id]);
    expect(record.rows[0].look_key).toContain("|studio-neutral-v15~160-38-88-62-86|");
    // FASHN starts from that body's mannequin: the 160 cm one stands lower in the frame than the 175 cm
    // one. Measured on the studio-neutral v15 mannequin (2026-11-13): the 175 cm crown is near y 193, the
    // 160 cm one near y 258. The crown is found, not read at a fixed pixel.
    const first = fake.started.slice(before).find((target) => target.model === FASHN_TRY_ON_MODEL)!.input;
    const mannequin = await sharp(Buffer.from(String(first.model_image).split(",")[1], "base64")).greyscale().raw().toBuffer({ resolveWithObject: true });
    const lit = (y: number) => mannequin.data[(y * 768 + 384) * mannequin.info.channels];
    const backdrop = lit(100);
    const crown = Array.from({ length: 400 }, (_, i) => 60 + i).find((y) => Math.abs(lit(y) - backdrop) > 8);
    expect(crown).toBeDefined();
    expect(crown!).toBeGreaterThan(225); // well below the 175 cm crown
    expect(crown!).toBeLessThan(320);
    // The default body's picture of the same pieces is another one.
    const peeked = await service().peek([ids.shirt, ids.trousers], "front", null);
    expect(peeked.status).not.toBe("ready");
    // Letting go of a slider: the look laid flat, nothing started.
    const started = fake.started.length;
    const preview = await service().preview([ids.shirt, ids.trousers], body);
    const meta = preview ? await sharp(preview).metadata() : null;
    expect(meta?.format).toBe("webp");
    expect(meta?.hasAlpha).toBe(true); // cut out, as the finished picture
    const cut = await sharp(preview!).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const alphaAt = (x: number, y: number) => cut.data[(y * cut.info.width + x) * cut.info.channels + 3];
    expect(alphaAt(20, 500)).toBe(0); // beside the mannequin: nothing
    expect(alphaAt(384, 300)).toBe(255); // the shirt on the chest
    expect(alphaAt(384, 120)).toBe(0); // above the 160 cm mannequin's head
    expect(fake.started.length).toBe(started);
  }, 60_000);

  it("has no preview for a look that cannot be laid on, and starts nothing", async () => {
    const started = fake.started.length;
    expect(await service().preview([ids.boots], null)).toBeNull();
    expect(fake.started.length).toBe(started);
  });
});
