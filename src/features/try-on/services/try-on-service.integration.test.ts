import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  bootstrapPersonalWorkspace,
  type AuthorizedPersonalWorkspaceContext,
} from "@/features/auth/services/bootstrap-personal-workspace";
import { createPostgresPointsReader } from "@/features/credits/credit-ledger";
import { createPostgresCurrentMemberGarmentRepository } from "@/features/garments/repositories/postgres-current-member-garment-repository";
import { createPostgresCurrentMemberGarmentMediaRepository } from "@/features/media/repositories/postgres-current-member-garment-media-repository";
import { createGarmentImageService } from "@/features/media/services/garment-image-upload";
import { createPostgresTryOnRepository } from "@/features/try-on/repositories/postgres-try-on-repository";
import { DEFAULT_MANNEQUIN } from "@/features/try-on/server/mannequin-pictures";
import { toDataUri } from "@/features/try-on/server/try-on-images";
import {
  createTryOnService,
  FASHN_CUTOUT_MODEL,
  FASHN_EDIT_MODEL,
  FASHN_TRY_ON_MODEL,
} from "@/features/try-on/services/try-on-service";
import type { PredictionTarget, ReplicatePredictions } from "@/lib/server/media/replicate-predictions";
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

// Fake models: every prediction finishes at once; the cutout step returns a transparent PNG.
function fakePredictions(mode: { fail: boolean; dropOnce?: boolean }) {
  const started: PredictionTarget[] = [];
  const predictions: ReplicatePredictions = {
    async start(target) {
      started.push(target);
      return `p${started.length}`;
    },
    async check(id) {
      if (mode.dropOnce) {
        mode.dropOnce = false;
        throw new TypeError("fetch failed");
      }
      if (mode.fail) return { status: "failed" };
      const target = started[Number(id.slice(1)) - 1];
      return { status: "succeeded", output: target.model === FASHN_CUTOUT_MODEL ? "fake:cutout" : "fake:step" };
    },
    async download(url) {
      return url === "fake:cutout"
        ? new Uint8Array(await sharp({ create: { width: 768, height: 1024, channels: 4, background: { r: 90, g: 90, b: 90, alpha: 0.5 } } }).png().toBuffer())
        : new Uint8Array(await sharp({ create: { width: 864, height: 1184, channels: 3, background: "#555" } }).jpeg().toBuffer());
    },
  };
  return { started, predictions };
}

describeFlow("member try-on (local database and Storage)", () => {
  const clientPool = pool as Pool;
  const runTransaction = createTransactionRunner(async () => {
    const client = await clientPool.connect();
    return client as unknown as SqlTransaction & { release(destroy?: boolean): void };
  });
  const store = configured
    ? createSupabaseMediaObjectStore({ url: storageUrl as string, serviceKey: serviceKey as string, bucket: "garment-images" })
    : (null as never);
  const mode: { fail: boolean; dropOnce?: boolean } = { fail: false };
  const fake = fakePredictions(mode);
  let member: AuthorizedPersonalWorkspaceContext;
  const ids: Record<string, string> = {};

  const service = () => createTryOnService({
    workspaceId: member.workspaceId,
    tryOns: createPostgresTryOnRepository(runTransaction, member.workspaceId),
    garments: createPostgresCurrentMemberGarmentRepository(runTransaction, member),
    media: createPostgresCurrentMemberGarmentMediaRepository(runTransaction, member),
    store,
    predictions: fake.predictions,
    // These tests check the member's limit holds; the site's is tested on its own below, since the
    // local database is shared with other tests and its site-wide count is theirs too.
    dailyLimit: 3,
    siteDailyLimit: null,
  });

  // A garment with a cutout front image, uploaded through the real image flow.
  async function garmentWithImage(name: string, category: "tops" | "bottoms" | "outerwear" | "footwear") {
    const garment = await createPostgresCurrentMemberGarmentRepository(runTransaction, member).create({ name, category });
    const images = createGarmentImageService({
      context: member,
      media: createPostgresCurrentMemberGarmentMediaRepository(runTransaction, member),
      store,
      remover: {
        version: "fake-remover-v1",
        async removeBackground() {
          const box = await sharp({ create: { width: 200, height: 300, channels: 4, background: { r: 40, g: 40, b: 120, alpha: 1 } } }).png().toBuffer();
          return new Uint8Array(await sharp({ create: { width: 400, height: 500, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
            .composite([{ input: box, left: 100, top: 100 }]).png().toBuffer());
        },
      },
    });
    const bytes = new Uint8Array(await sharp({ create: { width: 400, height: 500, channels: 3, background: "#ddd" } }).jpeg().toBuffer());
    const begun = await images.begin({ garmentId: garment.id, role: "front", mimeType: "image/jpeg", byteSize: bytes.byteLength });
    await fetch(begun.uploadUrl, { method: "PUT", headers: { "content-type": "image/jpeg" }, body: bytes });
    await images.finalize({ assetId: begun.assetId });
    return garment.id;
  }

  // The same member's service with no daily limit.
  const unlimited = () => createTryOnService({
    workspaceId: member.workspaceId,
    tryOns: createPostgresTryOnRepository(runTransaction, member.workspaceId),
    garments: createPostgresCurrentMemberGarmentRepository(runTransaction, member),
    media: createPostgresCurrentMemberGarmentMediaRepository(runTransaction, member),
    store,
    predictions: fake.predictions,
    dailyLimit: null,
    siteDailyLimit: null,
  });

  async function runToEnd(start: Awaited<ReturnType<ReturnType<typeof service>["start"]>>, using = service) {
    let view = start;
    for (let guard = 0; view.status === "processing" && guard < 10; guard += 1) {
      view = (await using().advance(view.id)) ?? view;
    }
    return view;
  }

  beforeAll(async () => {
    member = await bootstrapPersonalWorkspace(runTransaction, {
      provider: "firebase",
      providerSubject: `try-on-${randomUUID()}`,
      displayName: "Try-on tester",
      avatarUrl: null,
    });
    ids.shirt = await garmentWithImage("Shirt", "tops");
    ids.jeans = await garmentWithImage("Jeans", "bottoms");
    ids.coat = await garmentWithImage("Coat", "outerwear");
    ids.boots = await garmentWithImage("Boots", "footwear");
  });

  afterAll(async () => {
    const keys = await clientPool.query<{ storage_key: string }>(
      `select storage_key from public.assets where workspace_id = $1
       union all select storage_key from public.try_on_looks where workspace_id = $1 and storage_key is not null`,
      [member.workspaceId],
    );
    await store.remove(keys.rows.flatMap((row) => [row.storage_key, row.storage_key.replace("display.webp", "depth.png")]));
    await clientPool.query("delete from public.workspaces where id = $1", [member.workspaceId]);
    await clientPool.query("delete from public.app_users where id = $1", [member.appUserId]);
    await clientPool.end();
  });

  it("dresses bottoms, the top and the coat, puts shoes on, cuts out, all with FASHN, and keeps only the finished picture (ADR 0081)", async () => {
    // Looking (Model) starts nothing and shows the day's allowance.
    expect(await service().peek([ids.coat, ids.boots, ids.shirt, ids.jeans])).toEqual({ status: "not-started", remaining: 3, limit: 3, cost: null, balance: null });
    expect(fake.started).toHaveLength(0);
    const start = await service().start([ids.coat, ids.boots, ids.shirt, ids.jeans]);
    expect(start).toMatchObject({ status: "processing", step: 0, steps: 5 });
    // A dropped connection is retried on the next poll, not counted as a failure.
    mode.dropOnce = true;
    expect(await service().advance((start as { id: string }).id)).toMatchObject({ status: "processing", step: 0 });
    const done = await runToEnd(start);
    expect(done.status).toBe("ready");

    expect(fake.started.map((target) => target.version ?? target.model)).toEqual([
      FASHN_TRY_ON_MODEL, FASHN_TRY_ON_MODEL, FASHN_TRY_ON_MODEL, FASHN_TRY_ON_MODEL, FASHN_CUTOUT_MODEL,
    ]);
    // From the light mannequin, at balanced 1k, each garment as a product image.
    expect(fake.started[0].input).toMatchObject({ prompt: "try on the garment to the mannequin", generation_mode: "balanced", resolution: "1k" });
    expect(fake.started[0].input.model_image).toBe(toDataUri(DEFAULT_MANNEQUIN.front));
    expect(String(fake.started[0].input.product_image)).toMatch(/^data:image\/(png|jpeg|webp);base64,/);
    expect(String(fake.started[1].input.model_image)).toMatch(/^data:image\/jpeg;base64,/);
    expect(String(fake.started[3].input.prompt)).toMatch(/^try on the shoes to the mannequin's bare feet/);
    expect(fake.started[4].input).toHaveProperty("image");

    const picture = await fetch((done as { imageUrl: string }).imageUrl);
    expect(await sharp(new Uint8Array(await picture.arrayBuffer())).metadata()).toMatchObject({ format: "webp", width: 768, height: 1024, hasAlpha: true });
    const prefix = `workspaces/${member.workspaceId}/try-on/${(done as { id: string }).id}`;
    for (const step of [0, 1, 2, 3]) expect(await store.stat(`${prefix}/step-${step}.jpg`)).toBeNull();
  });

  it("reuses a finished look without running any model", async () => {
    const before = fake.started.length;
    expect((await service().start([ids.jeans, ids.boots, ids.shirt, ids.coat])).status).toBe("ready");
    expect((await service().peek([ids.jeans, ids.boots, ids.shirt, ids.coat])).status).toBe("ready");
    expect(fake.started.length).toBe(before);
  });

  it("marks a failed step, lets the member retry, and stops new looks at the daily limit of 3", async () => {
    mode.fail = true;
    const failed = await runToEnd(await service().start([ids.shirt]));
    expect(failed.status).toBe("failed");
    mode.fail = false;
    expect((await runToEnd(await service().start([ids.shirt]))).status).toBe("ready");
    // The failed attempt does not count: the full look, the shirt and the jeans use up the day.
    expect((await service().start([ids.jeans])).status).toBe("processing");
    expect(await service().start([ids.coat])).toEqual({ status: "quota-exceeded" });
  });

  it("finds nothing for an unknown id or a look without clothing", async () => {
    expect(await service().advance(`tryon_${randomUUID()}`)).toBeNull();
    expect(await service().start([`garment_${randomUUID()}`])).toEqual({ status: "nothing-to-wear" });
  });
  it("turns the finished front around for the back, kept apart from the front (ADR 0041)", async () => {
    // Run last, without a limit, so it does not use up the allowance the test above counts.
    // The back waits for the front, then turns it around.
    expect(await unlimited().peek([ids.shirt, ids.jeans], "back")).toEqual({ status: "front-first" });
    expect(await unlimited().start([ids.shirt, ids.jeans], "back")).toEqual({ status: "front-first" });
    expect((await runToEnd(await unlimited().start([ids.shirt, ids.jeans]), unlimited)).status).toBe("ready");
    const before = fake.started.length;
    const start = await unlimited().start([ids.shirt, ids.jeans], "back");
    expect(start).toMatchObject({ status: "processing", step: 0, steps: 2 });
    const done = await runToEnd(start, unlimited);
    expect(done.status).toBe("ready");
    const targets = fake.started.slice(before);
    expect(targets.map((target) => target.version ?? target.model)).toEqual([FASHN_EDIT_MODEL, FASHN_CUTOUT_MODEL]);
    expect(String(targets[0].input.prompt)).toMatch(/from directly behind/);
    // Edit turns the finished front, one image.
    expect(String(targets[0].input.image)).toMatch(/^data:image\/jpeg;base64,/);
    // Front and back are kept as two pictures.
    const frontView = await unlimited().peek([ids.shirt, ids.jeans]);
    const backView = await unlimited().peek([ids.shirt, ids.jeans], "back");
    expect(backView).toMatchObject({ status: "ready" });
    expect((backView as { id: string }).id).not.toBe((frontView as { id: string }).id);
  });

  it("makes a finished picture again on request, setting its back aside, within the daily limit", async () => {
    // Over the limit (the test above used up the day's 3): the picture is kept as it was.
    const shirt = await service().peek([ids.shirt]);
    expect(shirt.status).toBe("ready");
    expect(await service().redo([ids.shirt])).toEqual({ status: "quota-exceeded" });
    // The signed link's token carries the second it was made, so compare the picture it points at.
    const pictureOf = (view: typeof shirt) => ({ ...view, imageUrl: new URL((view as { imageUrl: string }).imageUrl).pathname });
    expect(pictureOf(await service().peek([ids.shirt]))).toEqual(pictureOf(shirt));

    // Without a limit: the front starts again as a new request, and its back waits for the new front.
    const oldFront = await unlimited().peek([ids.shirt, ids.jeans]);
    const before = fake.started.length;
    const redo = await unlimited().redo([ids.shirt, ids.jeans]);
    expect(redo).toMatchObject({ status: "processing", step: 0 });
    expect((redo as { id: string }).id).not.toBe((oldFront as { id: string }).id);
    expect(fake.started.length).toBe(before + 1);
    expect(await unlimited().peek([ids.shirt, ids.jeans], "back")).toEqual({ status: "front-first" });
    expect((await runToEnd(redo, unlimited)).status).toBe("ready");
    expect(await unlimited().peek([ids.shirt, ids.jeans], "back")).toMatchObject({ status: "not-started" });
  });

  it("stops everyone's new looks at the site's daily limit, and keeps finished ones open", async () => {
    const used = await createPostgresTryOnRepository(runTransaction, member.workspaceId)
      .countAllSince(new Date(Date.now() - 24 * 60 * 60 * 1000));
    // A site whose day is used up exactly now, with the member's own limit far away.
    const siteFull = () => createTryOnService({
      workspaceId: member.workspaceId,
      tryOns: createPostgresTryOnRepository(runTransaction, member.workspaceId),
      garments: createPostgresCurrentMemberGarmentRepository(runTransaction, member),
      media: createPostgresCurrentMemberGarmentMediaRepository(runTransaction, member),
      store,
      predictions: fake.predictions,
      dailyLimit: 100,
      siteDailyLimit: used,
    });
    const before = fake.started.length;
    expect(await siteFull().peek([ids.boots])).toEqual({ status: "site-closed" });
    expect(await siteFull().start([ids.boots])).toEqual({ status: "site-closed" });
    expect(await siteFull().redo([ids.shirt])).toEqual({ status: "site-closed" });
    expect(fake.started.length).toBe(before);
    // A picture already made still opens.
    expect((await siteFull().start([ids.shirt])).status).toBe("ready");
    // One more allowed, and the next look starts.
    const roomForOne = () => createTryOnService({
      workspaceId: member.workspaceId,
      tryOns: createPostgresTryOnRepository(runTransaction, member.workspaceId),
      garments: createPostgresCurrentMemberGarmentRepository(runTransaction, member),
      media: createPostgresCurrentMemberGarmentMediaRepository(runTransaction, member),
      store,
      predictions: fake.predictions,
      dailyLimit: 100,
      siteDailyLimit: used + 1,
    });
    expect((await roomForOne().start([ids.boots])).status).toBe("processing");
    expect(await roomForOne().start([ids.coat, ids.boots])).toEqual({ status: "site-closed" });
  });
  it("pays for a new look in points, opens a finished one free, and gives the points back when it fails (ADR 0082)", async () => {
    const points = createPostgresPointsReader(runTransaction, member.workspaceId);
    const paying = () => createTryOnService({
      workspaceId: member.workspaceId,
      tryOns: createPostgresTryOnRepository(runTransaction, member.workspaceId),
      garments: createPostgresCurrentMemberGarmentRepository(runTransaction, member),
      media: createPostgresCurrentMemberGarmentMediaRepository(runTransaction, member),
      store,
      predictions: fake.predictions,
      dailyLimit: null,
      siteDailyLimit: null,
      points,
    });
    const start = (await points.balance()).total;
    // The coat alone: one piece (2) and the cutout (1).
    expect(await paying().peek([ids.coat])).toMatchObject({ status: "not-started", cost: 3, balance: start });
    expect((await runToEnd(await paying().start([ids.coat]))).status).toBe("ready");
    expect((await points.balance()).total).toBe(start - 3);
    expect((await paying().start([ids.coat])).status).toBe("ready");
    expect((await points.balance()).total).toBe(start - 3);
    // Coat and boots (5): failed, so given back.
    mode.fail = true;
    expect((await runToEnd(await paying().start([ids.coat, ids.boots]))).status).toBe("failed");
    mode.fail = false;
    expect((await points.balance()).total).toBe(start - 3);
  });
  it("lists finished mannequin looks for Photos, with their pieces and side, and deletes a front with its back", async () => {
    const front = await runToEnd(await unlimited().start([ids.jeans]), unlimited);
    const back = await runToEnd(await unlimited().start([ids.jeans], "back"), unlimited);
    expect(front.status).toBe("ready");
    expect(back.status).toBe("ready");
    const frontId = (front as { id: string }).id;
    const backId = (back as { id: string }).id;
    const looks = await unlimited().looks();
    expect(looks.find((look) => look.id === frontId)).toMatchObject({ garmentIds: [ids.jeans], side: "front" });
    expect(looks.find((look) => look.id === backId)).toMatchObject({ garmentIds: [ids.jeans], side: "back" });
    expect(looks.every((look) => look.imageUrl.length > 0)).toBe(true);
    expect(await unlimited().forget(frontId)).toBe(true);
    const after = (await unlimited().looks()).map((look) => look.id);
    expect(after).not.toContain(frontId);
    expect(after).not.toContain(backId);
    expect(await unlimited().forget(frontId)).toBe(false);
  });
});
