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
import { createTryOnService, IDM_VTON_VERSION, LAYER_MODEL, SHADE_MODEL } from "@/features/try-on/services/try-on-service";
import { openingKeyOf, roughOpeningKeyOf } from "@/lib/server/media/front-opening";
import { OPENING_MODEL } from "@/lib/server/media/front-opening-model";
import { REPLICATE_BACKGROUND_MODEL_VERSION } from "@/lib/server/media/replicate-background-remover";
import type { PredictionTarget, ReplicatePredictions } from "@/lib/server/media/replicate-predictions";
import { createSupabaseMediaObjectStore } from "@/lib/server/media/supabase-media-object-store";
import { createTransactionRunner, type SqlTransaction } from "@/lib/server/database/transaction";

// Looks laid on by code and shaded (ADR 0052), end to end on the local database and Storage, with
// fake models. Skipped unless both are configured.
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

// Fake models that finish at once. The shading model hands back the composite it was given, so its
// picture lines up, unless told to draw a blank one (or to fail) the next few times. The model that
// marks open fronts answers `opening` (closed unless told otherwise), on the whole piece or a close-up.
function fakePredictions() {
  const started: PredictionTarget[] = [];
  const mode = { blankShades: 0, failShades: 0, opening: { whole: '{"open": false}', closeUp: "" } };
  const predictions: ReplicatePredictions = {
    async start(target) {
      started.push(target);
      return `p${started.length}`;
    },
    async check(id) {
      const target = started[Number(id.slice(1)) - 1];
      if (target.model === OPENING_MODEL) {
        return { status: "succeeded", output: /close-up/.test(String(target.input.prompt)) ? mode.opening.closeUp : mode.opening.whole };
      }
      if (target.model === SHADE_MODEL && mode.failShades > 0) {
        mode.failShades -= 1;
        return { status: "failed" };
      }
      return { status: "succeeded", output: target.version === REPLICATE_BACKGROUND_MODEL_VERSION ? "fake:cutout" : `fake:${id}` };
    },
    async download(url) {
      if (url === "fake:cutout") {
        return new Uint8Array(await sharp({ create: { width: 768, height: 1024, channels: 4, background: { r: 90, g: 90, b: 90, alpha: 0.5 } } }).png().toBuffer());
      }
      const target = started[Number(url.slice("fake:p".length)) - 1];
      if (target.model === SHADE_MODEL && mode.blankShades > 0) mode.blankShades -= 1;
      else if (target.model === SHADE_MODEL) return Buffer.from(String(target.input.control_image).split(",")[1], "base64");
      return new Uint8Array(await sharp({ create: { width: 864, height: 1184, channels: 3, background: "#ddd" } }).jpeg().toBuffer());
    },
  };
  return { started, predictions, mode };
}

describeFlow("laid-on try-on (local database and Storage)", () => {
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
  // Reads of a piece's image that fail before the rest go through (Storage trouble while laying on).
  const reads = { failing: 0 };

  const service = () => createTryOnService({
    workspaceId: member.workspaceId,
    tryOns: createPostgresTryOnRepository(runTransaction, member.workspaceId),
    garments: createPostgresCurrentMemberGarmentRepository(runTransaction, member),
    media: createPostgresCurrentMemberGarmentMediaRepository(runTransaction, member),
    store: {
      ...store,
      async read(key) {
        if (key.endsWith("/display.webp") && reads.failing > 0) {
          reads.failing -= 1;
          throw new Error("Storage read failed");
        }
        return store.read(key);
      },
    },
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
    ids.box = await piece("Box trousers", "bottoms", { subcategory: "trousers", measurements: { waist: 76, total: 100 } });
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

  it("lays the pieces on, shades them once, puts the boots on, cuts out, and keeps only the finished picture", async () => {
    const before = fake.started.length;
    const start = await service().start([ids.boots, ids.shirt, ids.trousers]);
    // First the shirt's front is looked at (closed), then laid on and shaded. Laid on, three seeds,
    // boots, cutout: 6 steps.
    expect(start).toMatchObject({ status: "processing", step: 0, steps: 6 });
    const done = await runToEnd(start);
    expect(done.status).toBe("ready");
    expect(modelsSince(before)).toEqual([OPENING_MODEL, SHADE_MODEL, LAYER_MODEL, REPLICATE_BACKGROUND_MODEL_VERSION]);
    const shade = fake.started[before + 1].input;
    expect(shade).toMatchObject({ seed: 42, guidance: 30, megapixels: "match_input" });
    expect(String(shade.prompt)).toMatch(/wearing Knot shirt over Pleated trousers, on a light grey/);
    expect(String(shade.control_image)).toMatch(/^data:image\/png;base64,/);
    // The composite is the bare mannequin with the two pieces on it: dark cloth across the chest.
    const composite = await sharp(Buffer.from(String(shade.control_image).split(",")[1], "base64")).raw().toBuffer({ resolveWithObject: true });
    expect(composite.info).toMatchObject({ width: 768, height: 1024 });
    const chest = (400 * 768 + 380) * composite.info.channels;
    expect(composite.data[chest]).toBeLessThan(120);
    const prefix = `workspaces/${member.workspaceId}/try-on/${(done as { id: string }).id}`;
    expect(await store.stat(`${prefix}/step-0.png`)).toBeNull();
    expect(await store.stat(`${prefix}/step-1.jpg`)).toBeNull();
  }, 30_000);

  it("marks a top's open front in two passes, keeps it beside its image, opens the top there, and once only", async () => {
    const jacket = await piece("Open jacket", "outerwear", { outline: "coat", measurements: { shoulder: 49, length: 120, sleeve: 62 } });
    const images = await createPostgresCurrentMemberGarmentMediaRepository(runTransaction, member).listGarmentImages([jacket]);
    const displayKey = images.get(jacket)?.front?.storageKey ?? "";
    const { width = 0, height = 0 } = await sharp(await store.read(displayKey)).metadata();
    // A V on the whole piece, then on the close-up one as wide as the close-up itself.
    fake.mode.opening = {
      whole: '{"open": true, "left": [150, 380], "right": [150, 620], "bottom": [330, 500]}',
      closeUp: '```json\n{"left": [0, 0], "right": [0, 1000], "bottom": [1000, 500]}\n```',
    };
    const before = fake.started.length;
    const done = await runToEnd(await service().start([jacket, ids.trousers]));
    expect(done.status).toBe("ready");
    // The jacket only, not the trousers: the whole piece, then the close-up.
    expect(modelsSince(before).slice(0, 3)).toEqual([OPENING_MODEL, OPENING_MODEL, SHADE_MODEL]);
    const kept = await sharp(await store.read(openingKeyOf(displayKey) ?? "")).metadata();
    expect([kept.width, kept.height]).toEqual([width, height]);
    expect(await store.stat(roughOpeningKeyOf(displayKey) ?? "")).not.toBeNull();
    // The composite shows the bare mannequin (light) where the jacket opens, below the chin.
    const shade = fake.started[before + 2].input;
    const composite = await sharp(Buffer.from(String(shade.control_image).split(",")[1], "base64")).raw().toBuffer({ resolveWithObject: true });
    let light = 0;
    for (let y = 200; y < 320; y += 1) {
      for (let x = 360; x < 410; x += 1) if (composite.data[(y * 768 + x) * composite.info.channels] > 150) light += 1;
    }
    expect(light).toBeGreaterThan(500);
    // Another look with the same jacket does not look again.
    const again = fake.started.length;
    await runToEnd(await service().start([jacket, ids.box]));
    expect(modelsSince(again)).not.toContain(OPENING_MODEL);
    fake.mode.opening = { whole: '{"open": false}', closeUp: "" };
  }, 60_000);

  it("dresses the look on the body the sliders set, as its own picture, and previews it laid flat", async () => {
    const body = { height: 160, shoulders: 38, chest: 88, waist: 62, hips: 86 };
    const before = fake.started.length;
    const done = await runToEnd(await service().start([ids.shirt, ids.trousers], "front", body));
    expect(done.status).toBe("ready");
    const record = await clientPool.query<{ look_key: string }>("select look_key from public.try_on_looks where id = $1", [(done as { id: string }).id]);
    expect(record.rows[0].look_key).toContain("|studio-neutral-v15~160-38-88-62-86|");
    // The 160 cm mannequin stands lower in the frame than the 175 cm one. Measured on the studio-neutral
    // v15 mannequin (2026-11-13): the 175 cm crown is near y 193, the 160 cm one near y 258. The crown is
    // found, not read at a fixed pixel, so a new mannequin's shading does not break the check.
    const shade = fake.started.slice(before).find((target) => target.model === SHADE_MODEL)!.input;
    const composite = await sharp(Buffer.from(String(shade.control_image).split(",")[1], "base64")).greyscale().raw().toBuffer({ resolveWithObject: true });
    const lit = (y: number) => composite.data[(y * 768 + 384) * composite.info.channels];
    const backdrop = lit(100);
    const crown = Array.from({ length: 400 }, (_, i) => 60 + i).find((y) => lit(y) > backdrop + 8);
    expect(crown).toBeDefined(); // its egg head, lighter than the backdrop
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

  it("redraws a shading that does not line up, or failed, with the next seed", async () => {
    const before = fake.started.length;
    fake.mode.blankShades = 1;
    fake.mode.failShades = 1;
    const done = await runToEnd(await service().start([ids.shirt, ids.trousers]));
    expect(done.status).toBe("ready");
    expect(modelsSince(before)).toEqual([SHADE_MODEL, SHADE_MODEL, SHADE_MODEL, REPLICATE_BACKGROUND_MODEL_VERSION]);
    expect(fake.started.slice(before, before + 3).map((target) => target.input.seed)).toEqual([42, 7, 99]);
  }, 30_000);

  it("falls back to the image models after the last seed, in the same look and counted once", async () => {
    const before = fake.started.length;
    fake.mode.blankShades = 3;
    const start = await service().start([ids.trousers]);
    const done = await runToEnd(start);
    expect(done).toMatchObject({ status: "ready", id: (start as { id: string }).id });
    expect(modelsSince(before)).toEqual([SHADE_MODEL, SHADE_MODEL, SHADE_MODEL, IDM_VTON_VERSION, REPLICATE_BACKGROUND_MODEL_VERSION]);
    const looks = await clientPool.query("select count(*)::int as n from public.try_on_looks where workspace_id = $1 and look_key like 'layers2|studio-neutral-v15|bottoms%' and look_key not like '%+%'", [member.workspaceId]);
    expect(looks.rows[0].n).toBe(1);
  }, 30_000);

  it("falls back at once when the pieces cannot be laid on", async () => {
    const before = fake.started.length;
    reads.failing = 1;
    const start = await service().start([ids.box, ids.shirt]);
    // ADR 0026's steps for the same look: the trousers, the shirt, the cutout.
    expect(start).toMatchObject({ status: "processing", step: 0, steps: 3 });
    expect((await runToEnd(start)).status).toBe("ready");
    expect(modelsSince(before)).toEqual([IDM_VTON_VERSION, IDM_VTON_VERSION, REPLICATE_BACKGROUND_MODEL_VERSION]);
  }, 30_000);
});
