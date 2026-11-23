import { describe, expect, it, vi } from "vitest";
import type { TryOnRecord, TryOnRepository } from "@/features/try-on/repositories/postgres-try-on-repository";
import { createLookVideoService, type VideoSize } from "@/features/try-on/services/look-video-service";
import type { MediaObjectStore } from "@/lib/server/media/media-object-store";
import type { PredictionTarget, ReplicatePredictions } from "@/lib/server/media/replicate-predictions";

const PHOTO = "tryon_00000000-0000-4000-8000-000000000001";

function fixture(options: { allowed?: readonly VideoSize[]; outcome?: "succeeded" | "failed" | "running" } = {}) {
  const rows = new Map<string, TryOnRecord>([[PHOTO, {
    id: PHOTO, lookKey: "photo2-white-studio|abc|p", status: "ready", step: 1, predictionId: null,
    storageKey: `workspaces/owner/try-on/${PHOTO}/photo/result.jpg`, updatedAt: new Date(), garmentIds: [],
  }]]);
  const claims: { key: string; cost?: number }[] = [];
  const failed: string[] = [];
  let next = 2;
  const tryOns = {
    findByKey: async (key: string) => [...rows.values()].find((r) => r.lookKey === key) ?? null,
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
  const written = new Map<string, { bytes: Uint8Array; type: string }>();
  const store = (): MediaObjectStore => ({
    provider: "memory", createSignedUpload: async () => ({ url: "" }), stat: async () => null, remove: async () => undefined,
    read: async () => new Uint8Array([1, 2, 3]),
    write: async (key, bytes, type) => { written.set(key, { bytes, type }); },
    createSignedReadUrls: async (keys) => new Map(keys.map((key) => [key, `https://signed.test/${key}`])),
  });
  const targets: PredictionTarget[] = [];
  const predictions: ReplicatePredictions = {
    start: vi.fn(async (target: PredictionTarget) => { targets.push(target); return "fashn:video-1"; }),
    check: async () => options.outcome === "failed" ? { status: "failed" } : options.outcome === "running" ? { status: "running" } : { status: "succeeded", output: "https://fashn.test/out.mp4" },
    download: async () => new Uint8Array([9, 9, 9]),
  };
  const service = createLookVideoService({
    workspaceId: "owner", tryOns, photos: store(), videos: store(), predictions,
    allowed: options.allowed ?? ["5s-720p", "5s-1080p", "10s-1080p"], charge: true,
  });
  return { service, rows, claims, failed, written, targets };
}

describe("look videos (ADR 0103)", () => {
  it("makes only the sizes the member's pass allows, and only from their own photo try-on", async () => {
    const plus = fixture({ allowed: ["5s-720p"] });
    expect(await plus.service.start(PHOTO, "5s-1080p")).toEqual({ status: "not-allowed" });
    expect(await plus.service.start("tryon_00000000-0000-4000-8000-0000000000ff", "5s-720p")).toEqual({ status: "no-photo" });
    expect(plus.claims).toEqual([]);
  });

  it("charges the size's points, sends the photo to image-to-video and keeps the MP4", async () => {
    const f = fixture();
    const started = await f.service.start(PHOTO, "5s-1080p");
    expect(started).toMatchObject({ status: "processing", size: "5s-1080p" });
    expect(f.claims).toEqual([{ key: `video1|${PHOTO}|5s-1080p`, cost: 12 }]);
    expect(f.targets[0]).toMatchObject({ model: "fashn/image-to-video", input: { duration: 5, resolution: "1080p" } });
    const done = await f.service.advance((started as { id: string }).id);
    expect(done).toMatchObject({ status: "ready", size: "5s-1080p" });
    const [key, file] = [...f.written.entries()][0];
    expect(key).toMatch(/^workspaces\/owner\/videos\/tryon_.+\.mp4$/);
    expect(file.type).toBe("video/mp4");
  });

  it("marks a video FASHN could not make as failed, so its points come back", async () => {
    const f = fixture({ outcome: "failed" });
    const started = await f.service.start(PHOTO, "5s-720p") as { id: string };
    expect(await f.service.advance(started.id)).toMatchObject({ status: "failed" });
    expect(f.failed).toEqual([started.id]);
  });

  it("does not make the same video twice, and lists the photo's videos", async () => {
    const f = fixture({ outcome: "running" });
    const first = await f.service.start(PHOTO, "5s-720p") as { id: string };
    const again = await f.service.start(PHOTO, "5s-720p") as { id: string };
    expect(again.id).toBe(first.id);
    expect(f.targets).toHaveLength(1);
    expect(await f.service.forPhoto(PHOTO)).toEqual([{ status: "processing", id: first.id, size: "5s-720p" }]);
  });
});
