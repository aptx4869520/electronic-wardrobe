import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";
import type { PointsAccount } from "@/features/credits/credit-ledger";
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

async function setup(workspaceId = "ws_a", packshot = false, points: PointsAccount | null = null) {
  const objects = new Map<string, Uint8Array>([["workspaces/ws_a/front/display.webp", await cutoutPng()]]);
  const store: MediaObjectStore = {
    provider: "test",
    createSignedUpload: async () => ({ url: "" }),
    createSignedReadUrls: async (keys) => new Map(keys.filter((key) => objects.has(key)).map((key) => [key, `https://signed/${key}`])),
    stat: async (key) => (objects.has(key) ? { byteSize: objects.get(key)!.byteLength, contentType: key.endsWith("original-source") ? "image/jpeg" : "image/webp" } : null),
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
    packshot,
    points,
  });
  return { service, objects, started, adoptImage, predictions };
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

describe("packshot redo with a shape note (ADR 0075)", () => {
  it("redraws the packshot from the original with the note, checks its outline, and keeps the original and photo cutout", async () => {
    const { service, objects, started, adoptImage, predictions } = await setup("ws_a", true);
    objects.set("workspaces/ws_a/front/original-source", new Uint8Array([9]));
    objects.set("workspaces/ws_a/front/alternate-photo.webp", await cutoutPng());

    const first = await service.start({ garmentId: GARMENT, role: "front", note: "Long panel below one side" });
    expect(first).toMatchObject({ status: "working", step: 1, steps: 2 });
    expect(started).toEqual(["fashn/packshot"]);
    const input = predictions.start.mock.calls[0][0] as unknown as { input: { product_image: string; prompt: string } };
    expect(input.input.product_image).toBe("https://signed/workspaces/ws_a/front/original-source");
    expect(input.input.prompt).toContain("Shape note from the owner, which must be kept: Long panel below one side.");

    const second = await service.advance((first as { token: string }).token);
    expect(second).toMatchObject({ status: "working", step: 2 });
    expect(started).toEqual(["fashn/packshot", "fashn/background-remove"]);

    const ready = await service.advance((second as { token: string }).token);
    // The same outline as the photo cutout kept beside it.
    expect(ready).toMatchObject({ status: "ready", mode: "packshot", agreement: 1 });

    await service.keep((ready as { token: string }).token);
    const kept = adoptImage.mock.calls[0] as unknown as [{ processorVersion: string; sidecars: { keyOf: (key: string) => string | null }[] }];
    expect(kept[0].processorVersion).toMatch(/^fashn-packshot/);
    expect(kept[0].sidecars.map((sidecar) => sidecar.keyOf("x/display.webp"))).toEqual(["x/original-source", "x/alternate-photo.webp"]);
  });

  it("repairs as before when the piece has no original", async () => {
    const { service, started } = await setup("ws_a", true);
    expect(await service.start({ garmentId: GARMENT, role: "front", note: "ignored" })).toMatchObject({ status: "working", steps: 3 });
    expect(started).toEqual(["remover"]);
  });
});

// A member's points in memory: spends and refunds by reference, each once (ADR 0082).
function fakePoints(balance: number) {
  const spent = new Map<string, number>();
  const refunded = new Set<string>();
  const account: PointsAccount = {
    async spend(cost, reference) {
      if (balance < cost) return { ok: false, balance };
      balance -= cost;
      spent.set(reference, cost);
      return { ok: true, balance };
    },
    async refund(reference) {
      if (!spent.has(reference) || refunded.has(reference)) return;
      refunded.add(reference);
      balance += spent.get(reference) ?? 0;
    },
  };
  return { account, balance: () => balance, spent, refunded };
}

describe("touch-up points (ADR 0082)", () => {
  it("charges 3 for a packshot redo when it starts (ADR 0099), and keeps them once it finished, even if the result is discarded", async () => {
    const points = fakePoints(10);
    const { service, objects } = await setup("ws_a", true, points.account);
    objects.set("workspaces/ws_a/front/original-source", new Uint8Array([9]));
    const first = await service.start({ garmentId: GARMENT, role: "front", note: null });
    expect(first).toMatchObject({ status: "working" });
    expect(points.balance()).toBe(7);
    const second = await service.advance((first as { token: string }).token);
    const ready = await service.advance((second as { token: string }).token);
    expect(ready).toMatchObject({ status: "ready" });
    // Discarded, then the finished token asked about again: it is gone, but still paid for.
    await service.discard((ready as { token: string }).token);
    expect(await service.advance((ready as { token: string }).token)).toEqual({ status: "not-found" });
    expect(points.balance()).toBe(7);
  });

  it("charges 1 for a repair, and gives it back once when a model fails", async () => {
    const points = fakePoints(10);
    const { service, predictions } = await setup("ws_a", false, points.account);
    const first = await service.start({ garmentId: GARMENT, role: "front" });
    expect(first).toMatchObject({ status: "working" });
    expect(points.balance()).toBe(9);
    predictions.check.mockResolvedValue({ status: "failed" });
    expect(await service.advance((first as { token: string }).token)).toEqual({ status: "failed" });
    expect(await service.advance((first as { token: string }).token)).toEqual({ status: "failed" });
    expect(points.balance()).toBe(10);
    expect(points.refunded.size).toBe(1);
  });

  it("starts nothing when the points do not cover it", async () => {
    const points = fakePoints(1);
    const { service, objects, started } = await setup("ws_a", true, points.account);
    objects.set("workspaces/ws_a/front/original-source", new Uint8Array([9]));
    expect(await service.start({ garmentId: GARMENT, role: "front", note: null })).toEqual({ status: "points-short", cost: 3, balance: 1 });
    expect(started).toEqual([]);
    expect(points.balance()).toBe(1);
  });

  it("charges nothing without a points account (a member the owner lets try on freely)", async () => {
    const { service } = await setup("ws_a", false, null);
    expect(await service.start({ garmentId: GARMENT, role: "front" })).toMatchObject({ status: "working" });
  });
});
