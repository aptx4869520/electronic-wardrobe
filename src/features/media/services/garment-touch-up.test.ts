import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";
import { createGarmentTouchUpService, type TouchUpJob } from "@/features/media/services/garment-touch-up";
import type { MediaObjectStore } from "@/lib/server/media/media-object-store";
import type { PredictionState } from "@/lib/server/media/replicate-predictions";

vi.mock("@/features/media/server/garment-touch-up-for", () => ({}));

const GARMENT = "garment_00000000-0000-4000-8000-000000000001";

async function cutoutPng() {
  const piece = await sharp({ create: { width: 200, height: 300, channels: 4, background: { r: 30, g: 30, b: 30, alpha: 1 } } }).png().toBuffer();
  return new Uint8Array(await sharp({ create: { width: 400, height: 400, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: piece, left: 100, top: 50 }]).png().toBuffer());
}

// A signer that only checks its own prefix, enough to tell signed tokens from altered ones.
const signer = {
  sign: (job: TouchUpJob) => `signed:${Buffer.from(JSON.stringify(job)).toString("base64url")}`,
  verify: (token: string) => (token.startsWith("signed:")
    ? JSON.parse(Buffer.from(token.slice(7), "base64url").toString()) as TouchUpJob
    : null),
};

async function setup(workspaceId = "ws_a") {
  const objects = new Map<string, Uint8Array>([["workspaces/ws_a/front/display.webp", await cutoutPng()]]);
  const store: MediaObjectStore = {
    provider: "test",
    createSignedUpload: async () => ({ url: "" }),
    createSignedReadUrls: async (keys) => new Map(keys.filter((key) => objects.has(key)).map((key) => [key, `https://signed/${key}`])),
    stat: async () => null,
    read: async (key) => objects.get(key) ?? new Uint8Array(),
    write: async (key, bytes) => void objects.set(key, bytes),
    remove: async (keys) => keys.forEach((key) => objects.delete(key)),
  } as MediaObjectStore;
  const started: string[] = [];
  const predictions = {
    start: vi.fn(async (target: { model?: string; version?: string }) => {
      started.push(target.model ?? "remover");
      return `p${started.length}`;
    }),
    check: vi.fn(async (): Promise<PredictionState> => ({ status: "succeeded", output: "https://out" })),
    download: vi.fn(async () => cutoutPng()),
  };
  const adoptImage = vi.fn(async () => {
    objects.set("workspaces/ws_a/kept.webp", new Uint8Array([1]));
    return { displayKey: "workspaces/ws_a/kept.webp" };
  });
  const service = createGarmentTouchUpService({
    workspaceId,
    garments: { getById: async (id: string) => (id === GARMENT ? { id, category: "bottoms" } : null) } as never,
    media: {
      listGarmentImages: async () => new Map([[GARMENT, { front: { storageKey: "workspaces/ws_a/front/display.webp" } }]]),
      countUploadsSince: async () => 0,
    } as never,
    store,
    predictions,
    images: { adoptImage },
    signer,
  });
  return { service, objects, started, adoptImage };
}

describe("AI touch-up (ADR 0040)", () => {
  it("paints, cuts out again, offers before and after, and keeps only when asked", async () => {
    const { service, objects, started, adoptImage } = await setup();

    // Trousers hang: the garment masker runs first, then the paint, then the cutout.
    const first = await service.start({ garmentId: GARMENT, role: "front" });
    expect(first).toMatchObject({ status: "working", step: 1, steps: 3 });

    const second = await service.advance((first as { token: string }).token);
    expect(second).toMatchObject({ status: "working", step: 2 });
    expect(started).toEqual(["remover", "google/nano-banana"]);

    const third = await service.advance((second as { token: string }).token);
    expect(third).toMatchObject({ status: "working", step: 3 });
    expect(started).toEqual(["remover", "google/nano-banana", "remover"]);

    const ready = await service.advance((third as { token: string }).token);
    expect(ready).toMatchObject({ status: "ready", beforeUrl: "https://signed/workspaces/ws_a/front/display.webp" });
    expect(adoptImage).not.toHaveBeenCalled();
    const candidates = [...objects.keys()].filter((key) => key.includes("/touch-up/"));
    expect(candidates).toHaveLength(1);

    expect(await service.keep((ready as { token: string }).token)).toEqual({ imageUrl: "https://signed/workspaces/ws_a/kept.webp" });
    expect(adoptImage).toHaveBeenCalledWith(expect.objectContaining({ garmentId: GARMENT, role: "front" }));
    expect([...objects.keys()].some((key) => key.includes("/touch-up/"))).toBe(false);
  });

  it("refuses altered tokens and tokens from another workspace", async () => {
    const { service } = await setup();
    const started = await service.start({ garmentId: GARMENT, role: "front" }) as { token: string };
    expect(await service.advance(`x${started.token}`)).toEqual({ status: "not-found" });

    const other = await setup("ws_b");
    expect(await other.service.advance(started.token)).toEqual({ status: "not-found" });
    expect(await other.service.keep(started.token)).toBeNull();
  });

  it("reports a piece without a photo on that side", async () => {
    const { service } = await setup();
    expect(await service.start({ garmentId: GARMENT, role: "back" })).toEqual({ status: "not-found" });
  });
});
