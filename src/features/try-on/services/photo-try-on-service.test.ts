import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";
import type { CurrentMemberGarment } from "@/features/garments/repositories/current-member-garment-repository";
import type { TryOnRecord, TryOnRepository } from "@/features/try-on/repositories/postgres-try-on-repository";
import type { MediaObjectStore } from "@/lib/server/media/media-object-store";
import type { PredictionTarget, ReplicatePredictions } from "@/lib/server/media/replicate-predictions";
import { createPhotoTryOnService, normalizeTryOnPhoto } from "@/features/try-on/services/photo-try-on-service";

const photo = async (color = "#bca987") => new Uint8Array(await sharp({ create: { width: 256, height: 384, channels: 3, background: color } }).jpeg().toBuffer());
async function fixture(limits = { daily: 3 as number | null, site: 40 as number | null }, hd = false) {
  const costs: (number | undefined)[] = [];
  const rows = new Map<string, TryOnRecord>(); const objects = new Map<string, Uint8Array>();
  const targets: PredictionTarget[] = []; const garments = new Map<string, CurrentMemberGarment>();
  let failure = false; let startGate: Promise<void> | null = null;
  const output = await photo("#667788");
  const tryOns: TryOnRepository = {
    findByKey: async key => [...rows.values()].find(r => r.lookKey === key) ?? null,
    getById: vi.fn(async (id: string) => rows.get(id) ?? null),
    findReadyByKeys: async keys => [...rows.values()].filter(r => r.status === "ready" && keys.includes(r.lookKey)),
    countSince: async () => [...rows.values()].filter(r => r.status !== "failed").length,
    countAllSince: async () => [...rows.values()].filter(r => r.status !== "failed").length,
    claim: async (key, limit, _since, garmentIds = null) => {
      costs.push(limit.cost);
      const existing = [...rows.values()].find(r => r.lookKey === key);
      if (existing && existing.status !== "failed") return { kind: "existing", record: existing };
      const count = [...rows.values()].filter(r => r.status !== "failed").length;
      if (count >= limit.member) return { kind: "quota-exceeded" };
      if (count >= limit.site) return { kind: "site-closed" };
      const r: TryOnRecord = { id: existing?.id ?? `tryon_${randomUUID()}`, lookKey: key, status: "processing", step: 0, predictionId: null, storageKey: null, updatedAt: new Date(), garmentIds };
      rows.set(r.id, r); return { kind: "claimed", record: r };
    },
    advance: async (id, from, next) => {
      const r = rows.get(id);
      if (!r || r.status !== "processing" || r.predictionId !== from || (next.expectedStep !== undefined && r.step !== next.expectedStep)) return false;
      rows.set(id, { ...r, ...next, status: next.status ?? "processing", updatedAt: new Date() }); return true;
    },
    fail: async id => { const r = rows.get(id); if (r) rows.set(id, { ...r, status: "failed" }); },
    retire: async key => { const r = [...rows.values()].find(x => x.lookKey === key && x.status !== "processing"); if (!r) return null;
      rows.set(r.id, { ...r, lookKey: `retired:${r.id}|${key}` }); return r.storageKey; },
    listReadyByPrefix: async (prefixes, limit) => [...rows.values()].filter(r => r.status === "ready" && prefixes.some(p => r.lookKey.startsWith(p))).slice(0, limit),
    listReadyExcept: async (prefixes, limit) => [...rows.values()].filter(r => r.status === "ready" && !prefixes.some(p => r.lookKey.startsWith(p))).slice(0, limit),
  };
  const store: MediaObjectStore = {
    provider: "memory", createSignedUpload: async () => ({ url: "unused" }),
    stat: async key => objects.has(key) ? { byteSize: objects.get(key)!.length, contentType: "image/jpeg" } : null,
    createSignedReadUrls: async keys => new Map(keys.filter(k => objects.has(k)).map(k => [k, `https://private.test/${encodeURIComponent(k)}`])),
    read: vi.fn(async key => { const value = objects.get(key); if (!value) throw new Error("missing"); return value; }),
    // Like the garment-images bucket, which accepts images only (a JSON manifest was refused, 2026-11-13).
    write: async (key, bytes, contentType) => { if (!/^image\/(jpeg|png|webp)$/.test(contentType)) throw new Error("invalid_mime_type"); objects.set(key, bytes); }, remove: async keys => { keys.forEach(k => objects.delete(k)); },
  };
  const predictions: ReplicatePredictions = {
    start: async t => { targets.push(t); if (startGate) await startGate; return `prediction-${targets.length}`; },
    check: async () => failure ? { status: "failed" } : { status: "succeeded", output: "https://provider.test/result" },
    download: async () => output,
  };
  const images = new Map<string, { front: { assetId: string; storageProvider: string; storageKey: string } }>();
  const service = createPhotoTryOnService({ workspaceId: "owner", tryOns, store, predictions,
    garments: { getById: async id => garments.get(id) ?? null }, media: { listGarmentImages: async () => images },
    dailyLimit: limits.daily, siteDailyLimit: limits.site, hd,
    points: { balance: async () => ({ total: 100 }) },
  });
  async function add(id: string, category = "tops", key = `workspaces/owner/garments/${id}.jpg`) {
    garments.set(id, { id, category } as CurrentMemberGarment);
    images.set(id, { front: { assetId: id, storageProvider: "memory", storageKey: key } }); objects.set(key, await photo(category === "tops" ? "#ff0000" : "#0000ff"));
  }
  return { service, rows, objects, targets, store, tryOns, add, output, costs,
    failProvider: () => { failure = true; }, gateStart: (p: Promise<void>) => { startGate = p; } };
}

describe("private personal-photo try-on", () => {
  it("validates image bytes and dimensions, strips metadata and retains the photo aspect ratio", async () => {
    await expect(normalizeTryOnPhoto(new TextEncoder().encode('<svg width="500" height="500"/>'))).rejects.toThrow();
    await expect(normalizeTryOnPhoto(new Uint8Array(2 * 1024 * 1024 + 1))).rejects.toThrow();
    const tiny = await sharp({ create: { width: 10, height: 10, channels: 3, background: "red" } }).jpeg().toBuffer();
    await expect(normalizeTryOnPhoto(tiny)).rejects.toThrow();
    const source = await sharp(await photo()).withMetadata().jpeg().toBuffer();
    const meta = await sharp(await normalizeTryOnPhoto(source)).metadata();
    expect([meta.width, meta.height]).toEqual([256, 384]); expect(meta.exif).toBeUndefined();
  });

  it("makes 2k pictures only for Pro, kept apart from the 1k picture of the same photos (ADR 0103)", async () => {
    const person = await photo(); const product = await photo("#aa1122");
    const plain = await fixture();
    expect(await plain.service.start({ person, product, hd: true })).toMatchObject({ status: "invalid-input" });
    expect(await plain.service.allowance()).toMatchObject({ hdPieceCost: null });

    const pro = await fixture({ daily: null, site: null }, true);
    expect(await pro.service.allowance()).toMatchObject({ pieceCost: 2, hdPieceCost: 5 });
    const sharp2k = await pro.service.start({ person, product, hd: true });
    const standard = await pro.service.start({ person, product });
    expect(sharp2k.status).toBe("processing"); expect(standard.status).toBe("processing");
    const keys = [...pro.rows.values()].map(r => r.lookKey);
    expect(keys.filter(k => k.endsWith("|hd2"))).toHaveLength(1);
    expect(new Set(keys).size).toBe(2);
    expect(pro.targets.map(t => (t.input as { resolution?: string }).resolution).sort()).toEqual(["1k", "2k"]);
  });

  it("charges a new photo's first step 5 points (10 at 2k) and each piece after it 2 (5 at 2k)", async () => {
    const f = await fixture({ daily: null, site: null }, true);
    expect(await f.service.allowance()).toMatchObject({ portraitCost: 5, hdPortraitCost: 10 });
    await f.add("garment_top"); await f.add("garment_bottom", "bottoms");
    await f.service.start({ person: await photo(), garmentIds: ["garment_top", "garment_bottom"] });
    await f.service.start({ person: await photo("#123456"), garmentIds: ["garment_top", "garment_bottom"], hd: true });
    expect(f.costs).toEqual([5 + 2, 10 + 5]);
  });

  it("puts a new photo on a chosen studio for Pro only, keyed apart from the white studio (ADR 0103)", async () => {
    const person = await photo(); const product = await photo("#aa1122");
    expect(await (await fixture()).service.start({ person, product, studio: "black" })).toMatchObject({ status: "invalid-input" });
    const pro = await fixture({ daily: null, site: null }, true);
    await pro.service.start({ person, product });
    await pro.service.start({ person, product, studio: "window-light" });
    const keys = [...pro.rows.values()].map(r => r.lookKey);
    expect(keys.filter(k => k.includes("|bg-window-light"))).toHaveLength(1);
    expect(keys.filter(k => !k.includes("|bg-"))).toHaveLength(1);
    const [white, studio] = pro.targets.map(t => t.input as { prompt: string; background_reference: string });
    // The default is the bright studio (owner, 2026-11-23).
    expect(white.prompt).toContain("bright high-key pure white seamless studio");
    expect(studio.prompt).toContain("natural daylight");
    expect(studio.background_reference).not.toBe(white.background_reference);
  });

  it("makes a new photo in the member's own setting photo for Pro, and does not keep that photo (ADR 0103)", async () => {
    const person = await photo(); const product = await photo("#aa1122"); const setting = await photo("#335577");
    expect(await (await fixture()).service.start({ person, product, reference: setting })).toMatchObject({ status: "invalid-input" });
    const pro = await fixture({ daily: null, site: null }, true);
    const started = await pro.service.start({ person, product, reference: setting });
    expect(started.status).toBe("processing");
    const [record] = [...pro.rows.values()];
    expect(record.lookKey).toMatch(/\|ref-[0-9a-f]{16}$/);
    const input = pro.targets[0].input as { prompt: string; background_reference: string };
    expect(input.prompt).toContain("light direction, colour temperature, shadows and mood");
    expect([...pro.objects.keys()].some(key => key.endsWith("/scene-ref.jpg"))).toBe(true);
    if (started.status !== "processing") throw new Error("expected job");
    expect((await pro.service.advance(started.id)).status).toBe("ready");
    expect([...pro.objects.keys()].some(key => key.endsWith("/scene-ref.jpg"))).toBe(false);
  });

  it("draws every studio background as a 3:4 picture", async () => {
    const { STUDIO_IDS, studioReference } = await import("@/features/try-on/services/studio-backgrounds");
    // "soft-white" is the original white studio, drawn by white-studio-reference.ts.
    for (const id of ["bright" as const, ...STUDIO_IDS.filter((studio) => studio !== "soft-white")]) {
      const meta = await sharp(Buffer.from(await studioReference(id))).metadata();
      expect([meta.width, meta.height]).toEqual([768, 1024]);
    }
  });

  it("starts only FASHN with the normalized person and product, then cleans private inputs", async () => {
    const f = await fixture(); const person = await photo(); const product = await photo("#aa1122");
    const r = await f.service.start({ person, product }); expect(r.status).toBe("processing");
    expect(f.targets).toHaveLength(1); expect(f.targets[0].model).toBe("fashn/product-to-model");
    expect(f.targets[0].input.face_reference).toBe(`data:image/jpeg;base64,${Buffer.from(await normalizeTryOnPhoto(person)).toString("base64")}`);
    expect(f.targets[0].input.model_image).toBeUndefined();
    expect(f.targets[0].input).toMatchObject({ aspect_ratio: "3:4", face_reference_mode: "match_reference", generation_mode: "balanced", resolution: "1k" });
    const backdrop = Buffer.from(String(f.targets[0].input.background_reference).split(",")[1], "base64");
    const backdropMeta = await sharp(backdrop).metadata(); expect([backdropMeta.width, backdropMeta.height]).toEqual([768, 1024]);
    // The bright default (owner, 2026-11-23): near white, its edges only a little shaded.
    const { channels } = await sharp(backdrop).stats(); expect(channels.every(c => c.mean >= 235 && c.min >= 200)).toBe(true);
    expect(f.targets[0].input.prompt).toContain("white seamless studio");
    expect(f.targets[0].input.prompt).toContain("person"); expect(f.targets[0].input.prompt).not.toContain("mannequin");
    if (r.status !== "processing") throw new Error("expected job");
    const ready = await f.service.advance(r.id); expect(ready.status).toBe("ready");
    expect([...f.objects.keys()].filter(k => k.includes("/try-on/"))).toEqual([`workspaces/owner/try-on/${r.id}/photo/result.jpg`]);
    const meta = await sharp(f.objects.get(`workspaces/owner/try-on/${r.id}/photo/result.jpg`)!).metadata();
    expect([meta.width, meta.height]).toEqual([256, 384]);
  });

  it("reuses only equal content and distinguishes another person/product from mannequin keys", async () => {
    const f = await fixture(); const person = await photo(); const product = await photo("red");
    const first = await f.service.start({ person, product });
    if (first.status !== "processing") throw new Error("expected job");
    await f.service.advance(first.id);
    expect((await f.service.start({ person, product })).status).toBe("ready"); expect(f.targets).toHaveLength(1);
    await f.service.start({ person: await photo("green"), product });
    await f.service.start({ person, product: await photo("blue") });
    expect(f.targets).toHaveLength(3); expect(new Set([...f.rows.values()].map(r => r.lookKey)).size).toBe(3);
    expect([...f.rows.values()].every(r => /^photo2-white-studio\|[a-f0-9]{64}\|p$/.test(r.lookKey))).toBe(true);
  });

  it("resumes legacy photo jobs with their original try-on model and keeps their results separate", async () => {
    const f = await fixture(); const id = `tryon_${randomUUID()}`;
    const root = `workspaces/owner/try-on/${id}/photo`;
    f.rows.set(id, { id, lookKey: "photo1|legacy", status: "processing", step: 0, predictionId: null, storageKey: null, updatedAt: new Date() });
    f.objects.set(`${root}/person.jpg`, await photo()); f.objects.set(`${root}/product-0.jpg`, await photo("red"));
    f.objects.set(`${root}/manifest.json`, Buffer.from(JSON.stringify({ prompts: ["Preserve the original pose and background."] })));
    await f.service.advance(id);
    expect(f.targets[0].model).toBe("fashn/tryon-max"); expect(f.targets[0].input.face_reference).toBeUndefined();
    expect(f.targets[0].input.background_reference).toBeUndefined(); expect(f.targets[0].input.prompt).toBe("Preserve the original pose and background.");
    expect((await f.service.advance(id)).status).toBe("ready");
    const fresh = await f.service.start({ person: await photo(), product: await photo("red") });
    expect(fresh).toMatchObject({ status: "processing" }); expect(f.targets[1].model).toBe("fashn/product-to-model");
    expect(f.rows.get(id)?.lookKey).toBe("photo1|legacy");
  });

  it("rejects foreign garment IDs and foreign storage keys before generation", async () => {
    const f = await fixture(); const person = await photo();
    expect((await f.service.start({ person, garmentIds: ["foreign"] })).status).toBe("invalid-input");
    await f.add("garment-a", "tops", "workspaces/someone-else/garment.jpg");
    expect((await f.service.start({ person, garmentIds: ["garment-a"] })).status).toBe("invalid-input");
    expect(f.targets).toHaveLength(0); expect(f.rows.size).toBe(0);
  });

  it("uses the same atomic member/site claim before writing inputs or starting a provider", async () => {
    for (const limits of [{ daily: 0, site: 40 }, { daily: 3, site: 0 }]) {
      const f = await fixture(limits); const r = await f.service.start({ person: await photo(), product: await photo("red") });
      expect(r.status).toBe(limits.daily === 0 ? "quota-exceeded" : "site-closed");
      expect(f.targets).toHaveLength(0); expect(f.objects.size).toBe(0);
    }
  });

  it("sequences owned pieces bottom/top/outer and reuses each output as the next model image", async () => {
    const f = await fixture(); await f.add("top", "tops"); await f.add("bottom", "bottoms"); await f.add("outer", "outerwear");
    const r = await f.service.start({ person: await photo(), garmentIds: ["outer", "top", "bottom"] });
    if (r.status !== "processing") throw new Error("expected job");
    expect(r.steps).toBe(3);
    await f.service.advance(r.id); await f.service.advance(r.id);
    expect(f.targets).toHaveLength(2);
    expect(f.targets[1].model).toBe("fashn/tryon-max");
    expect(f.targets[1].input.face_reference).toBeUndefined();
    expect(f.targets[1].input.prompt).toContain("background and framing");
    expect(f.targets[1].input.model_image).toBe(`data:image/jpeg;base64,${Buffer.from(await normalizeTryOnPhoto(f.output)).toString("base64")}`);
    await f.service.advance(r.id); await f.service.advance(r.id);
    expect(f.targets[2].input.prompt).toContain("outer layer");
    expect((await f.service.advance(r.id)).status).toBe("ready");
  });

  it("reserves each paid start against concurrent polling", async () => {
    const f = await fixture(); let release!: () => void;
    f.gateStart(new Promise<void>(resolve => { release = resolve; }));
    const starting = f.service.start({ person: await photo(), product: await photo("red") });
    await vi.waitFor(() => expect(f.targets).toHaveLength(1));
    const record = [...f.rows.values()][0];
    await Promise.all([f.service.advance(record.id), f.service.advance(record.id)]);
    expect(f.targets).toHaveLength(1); release(); await starting;
  });

  it("does not restart an old step when a delayed poll sees a later null prediction", async () => {
    const f = await fixture(); await f.add("top", "tops"); await f.add("bottom", "bottoms"); await f.add("outer", "outerwear");
    const r = await f.service.start({ person: await photo(), garmentIds: ["top", "bottom", "outer"] });
    if (r.status !== "processing") throw new Error("expected job");
    await f.service.advance(r.id); // step 1, no prediction yet
    let release!: () => void;
    const gate = new Promise<void>(resolve => { release = resolve; });
    const snapshot = f.rows.get(r.id);
    vi.mocked(f.tryOns.getById).mockImplementationOnce(async () => { await gate; return snapshot ?? null; });
    const stale = f.service.advance(r.id); // reads a step-1 snapshot that is stale by the time it arrives
    await f.service.advance(r.id); await f.service.advance(r.id); // finish step 1, advance to step 2
    expect([...f.rows.values()][0].step).toBe(2);
    release(); await stale;
    expect([...f.rows.values()][0].step).toBe(2); expect(f.targets).toHaveLength(2);
    await f.service.advance(r.id); expect(f.targets).toHaveLength(3);
  });

  it("fails a refused prediction, cleans temporary inputs and leaves retryable quota", async () => {
    const f = await fixture(); const r = await f.service.start({ person: await photo(), product: await photo("red") });
    if (r.status !== "processing") throw new Error("expected job");
    f.failProvider(); expect((await f.service.advance(r.id)).status).toBe("failed");
    expect(f.objects.size).toBe(0); expect(await f.service.allowance()).toMatchObject({ remaining: 3 });
  });

  it("does not read or mutate another workspace's job or a mannequin job", async () => {
    const f = await fixture();
    expect(await f.service.advance("foreign-id")).toEqual({ status: "unavailable" });
    const id = `tryon_${randomUUID()}`;
    f.rows.set(id, { id, lookKey: "classic2|mannequin", status: "processing", step: 0, predictionId: null, storageKey: null, updatedAt: new Date() });
    expect(await f.service.advance(id)).toEqual({ status: "unavailable" }); expect(f.store.read).not.toHaveBeenCalled();
  });
  it("keeps finished photos, starts the next try-on from one without remaking the portrait, and deletes them", async () => {
    const f = await fixture({ daily: null, site: null }); await f.add("top", "tops"); await f.add("outer", "outerwear");
    const first = await f.service.start({ person: await photo(), garmentIds: ["top"] });
    if (first.status !== "processing") throw new Error("expected job");
    expect((await f.service.advance(first.id)).status).toBe("ready");
    const saved = await f.service.list();
    expect(saved.map(p => p.id)).toEqual([first.id]);
    expect(saved[0].garmentIds).toEqual(["top"]);

    const next = await f.service.start({ savedId: first.id, garmentIds: ["outer"] });
    if (next.status !== "processing") throw new Error("expected job");
    expect(f.targets[1].model).toBe("fashn/tryon-max");
    expect(f.targets[1].input.background_reference).toBeUndefined();
    expect(String(f.targets[1].input.prompt)).toContain("outer layer");
    expect(f.rows.get(next.id)?.lookKey).toMatch(/^photo3-saved\|[a-f0-9]{64}\|o$/);
    expect((await f.service.advance(next.id)).status).toBe("ready");
    expect((await f.service.list()).map(p => p.id).sort()).toEqual([first.id, next.id].sort());

    const key = f.rows.get(first.id)?.storageKey as string;
    expect(await f.service.remove(first.id)).toBe(true);
    expect(f.objects.has(key)).toBe(false);
    expect((await f.service.list()).map(p => p.id)).toEqual([next.id]);
    expect((await f.service.start({ savedId: first.id, garmentIds: ["top"] })).status).toBe("invalid-input");
  });

  it("refuses saved photos that are not this member's finished photo try-ons", async () => {
    const f = await fixture(); await f.add("top", "tops");
    const id = `tryon_${randomUUID()}`;
    f.rows.set(id, { id, lookKey: "classic2|mannequin", status: "ready", step: 3, predictionId: null, storageKey: "workspaces/owner/try-on/x.png", updatedAt: new Date() });
    expect((await f.service.start({ savedId: id, garmentIds: ["top"] })).status).toBe("invalid-input");
    expect((await f.service.start({ savedId: "missing", garmentIds: ["top"] })).status).toBe("invalid-input");
    expect(await f.service.remove(id)).toBe(false);
    expect(await f.service.list()).toEqual([]);
  });
});
