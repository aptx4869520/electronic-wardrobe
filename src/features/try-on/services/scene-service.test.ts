import sharp from "sharp";
import { describe, expect, it } from "vitest";
import type { TryOnRecord, TryOnRepository } from "@/features/try-on/repositories/postgres-try-on-repository";
import { createSceneService, SCENE_MODEL } from "@/features/try-on/services/scene-service";
import type { MediaObjectStore } from "@/lib/server/media/media-object-store";
import type { PredictionTarget, ReplicatePredictions } from "@/lib/server/media/replicate-predictions";

const PHOTO = "tryon_00000000-0000-4000-8000-000000000001";
const image = async (color: string) => new Uint8Array(await sharp({ create: { width: 300, height: 400, channels: 3, background: color } }).jpeg().toBuffer());

async function fixture(options: { allowed?: boolean; outcome?: "succeeded" | "failed" } = {}) {
  const rows = new Map<string, TryOnRecord>([[PHOTO, {
    id: PHOTO, lookKey: "own1|abc", status: "ready", step: 1, predictionId: null,
    storageKey: `workspaces/owner/try-on/${PHOTO}/photo/result.jpg`, updatedAt: new Date(), garmentIds: null,
  }]]);
  const claims: { key: string; cost?: number }[] = [];
  const failed: string[] = [];
  let next = 2;
  const tryOns = {
    getById: async (id: string) => rows.get(id) ?? null,
    claim: async (key: string, limits: { cost?: number }) => {
      claims.push({ key, cost: limits.cost });
      const existing = [...rows.values()].find((r) => r.lookKey === key);
      if (existing && existing.status !== "failed") return { kind: "existing", record: existing };
      const record: TryOnRecord = { id: `tryon_00000000-0000-4000-8000-00000000000${next++}`, lookKey: key, status: "processing", step: 0, predictionId: null, storageKey: null, updatedAt: new Date(), garmentIds: null };
      rows.set(record.id, record);
      return { kind: "claimed", record };
    },
    advance: async (id: string, _from: string | null, change: Partial<TryOnRecord>) => {
      const r = rows.get(id); if (!r) return false;
      rows.set(id, { ...r, ...change, status: change.status ?? "processing" }); return true;
    },
    fail: async (id: string) => { failed.push(id); const r = rows.get(id); if (r) rows.set(id, { ...r, status: "failed" }); },
  } as unknown as TryOnRepository;
  const objects = new Map<string, Uint8Array>([[`workspaces/owner/try-on/${PHOTO}/photo/result.jpg`, await image("#888888")]]);
  const store: MediaObjectStore = {
    provider: "memory", createSignedUpload: async () => ({ url: "" }), stat: async () => null, remove: async () => undefined,
    read: async (key) => { const value = objects.get(key); if (!value) throw new Error("missing"); return value; },
    write: async (key, bytes) => { objects.set(key, bytes); },
    createSignedReadUrls: async (keys) => new Map(keys.map((key) => [key, `https://signed.test/${key}`])),
  };
  const targets: PredictionTarget[] = [];
  const output = await image("#223344");
  const predictions: ReplicatePredictions = {
    start: async (target) => { targets.push(target); return "prediction-1"; },
    check: async () => (options.outcome === "failed" ? { status: "failed" } : { status: "succeeded", output: "https://replicate.test/out.jpg" }),
    download: async () => output,
  };
  const service = createSceneService({ workspaceId: "owner", tryOns, store, predictions, allowed: options.allowed ?? true, charge: true });
  return { service, rows, claims, failed, objects, targets };
}

describe("change the scene (ADR 0103)", () => {
  it("is for Pro only, and only from the member's own kept photo", async () => {
    const plus = await fixture({ allowed: false });
    expect(await plus.service.start(PHOTO, await image("#ffaa00"))).toEqual({ status: "not-allowed" });
    const pro = await fixture();
    expect(await pro.service.start("tryon_00000000-0000-4000-8000-0000000000ff", await image("#ffaa00"))).toEqual({ status: "no-photo" });
    expect(pro.claims).toEqual([]);
  });

  it("charges 6 points, sends the photo and the reference to nano-banana-pro, and keeps a new photo", async () => {
    const f = await fixture();
    const started = await f.service.start(PHOTO, await image("#ffaa00"));
    expect(started).toMatchObject({ status: "processing" });
    expect(f.claims[0].cost).toBe(6);
    expect(f.claims[0].key).toMatch(new RegExp(`^scene1\\|${PHOTO}\\|[0-9a-f]{32}$`));
    expect(f.targets[0]).toMatchObject({ model: SCENE_MODEL, input: { resolution: "2K", aspect_ratio: "match_input_image" } });
    expect((f.targets[0].input as { image_input: string[] }).image_input).toHaveLength(2);
    const done = await f.service.advance((started as { id: string }).id);
    expect(done).toMatchObject({ status: "ready" });
    expect([...f.objects.keys()].filter((key) => key.endsWith("/photo/result.jpg"))).toHaveLength(2);
  });

  it("gives the points back when the model fails, and never stores the reference", async () => {
    const f = await fixture({ outcome: "failed" });
    const started = await f.service.start(PHOTO, await image("#ffaa00")) as { id: string };
    expect(await f.service.advance(started.id)).toMatchObject({ status: "failed" });
    expect(f.failed).toEqual([started.id]);
    expect([...f.objects.keys()]).toEqual([`workspaces/owner/try-on/${PHOTO}/photo/result.jpg`]);
  });
});
