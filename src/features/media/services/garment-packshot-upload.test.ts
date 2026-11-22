import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";
import type { CurrentMemberGarment } from "@/features/garments/repositories/current-member-garment-repository";
import type { AuthorizedPersonalWorkspaceContext } from "@/features/auth/services/bootstrap-personal-workspace";
import type { CurrentMemberGarmentMediaRepository } from "@/features/media/repositories/current-member-garment-media-repository";
import type { MediaObjectStore } from "@/lib/server/media/media-object-store";
import { alternateKeyOf, createGarmentImageService, originalSourceKeyOf } from "@/features/media/services/garment-image-upload";

describe("packshot upload finalization", () => {
  it("passes the server-recovered side, skips source masks and retains/deletes the private original with its asset", async () => {
    const id = `asset_${randomUUID()}`; const sourceKey = `workspaces/owner/garments/piece/back/${id}/source.jpg`;
    const source = new Uint8Array(await sharp({ create: { width: 200, height: 200, channels: 3, background: "white" } }).jpeg().toBuffer());
    const cutout = await sharp({ create: { width: 200, height: 200, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).composite([{ input: await sharp({ create: { width: 80, height: 100, channels: 4, background: "red" } }).png().toBuffer(), left: 60, top: 50 }]).png().toBuffer();
    const objects = new Map<string, Uint8Array>([[sourceKey, source]]);
    const complete = vi.fn(async () => ({ replaced: null }));
    const media: CurrentMemberGarmentMediaRepository = {
      beginUpload: vi.fn(), getPending: async () => ({ assetId: id, storageProvider: "memory", storageKey: sourceKey, mimeType: "image/jpeg", byteSize: source.length }),
      countUploadsSince: async () => 0, completeUpload: complete, markFailed: vi.fn(), listGarmentImages: async () => new Map(),
      listDeleting: async () => [{ assetId: id, storageProvider: "memory", storageKey: sourceKey.replace("source.jpg", "display.webp") }], forgetDeleted: vi.fn(),
    };
    const store: MediaObjectStore = {
      provider: "memory", createSignedUpload: vi.fn(), stat: async () => ({ byteSize: source.length, contentType: "image/jpeg" }), read: async key => objects.get(key)!,
      write: async (key, bytes) => { objects.set(key, bytes); }, remove: async keys => { keys.forEach(key => objects.delete(key)); },
      createSignedReadUrls: async keys => new Map(keys.map(key => [key, `https://private.test/${key}`])),
    };
    const removeBackground = vi.fn(async () => new Uint8Array(cutout)); const mask = vi.fn();
    const service = createGarmentImageService({ context: { workspaceId: "owner" } as AuthorizedPersonalWorkspaceContext, media, store, garments: { getById: async () => ({ id: "piece", category: "outerwear", color: "Black", material: "Wool" } as CurrentMemberGarment) },
      remover: { version: "packshot-test", reframesSubject: true, removeBackground }, masker: { version: "mask-test", maskGarment: mask, warmUp: async () => {} } });
    expect(await service.finalize({ assetId: id, note: "  Long panel\n below one side " })).toMatchObject({ role: "back", backgroundRemoved: true });
    // The note and the piece's colour and material go to the packshot (owner, 2026-11-16).
    expect(removeBackground).toHaveBeenCalledWith(expect.any(String), { role: "back", note: "Long panel below one side", piece: { color: "Black", material: "Wool" } }); expect(mask).not.toHaveBeenCalled();
    const display = sourceKey.replace("source.jpg", "display.webp"); const original = originalSourceKeyOf(display)!;
    expect(objects.get(original)).toEqual(source); expect(objects.has(sourceKey)).toBe(false);
    expect(complete).toHaveBeenCalledWith(expect.objectContaining({ role: "back", processorVersion: "packshot-test" }));
    await service.cleanUp(); expect(objects.has(original)).toBe(false); expect(objects.has(display)).toBe(false);
  });
});

// ADR 0074: the photo's own cutout is made beside the packshot and kept as the other version.
describe("packshot outline check and photo versions", () => {
  // A transparent PNG with opaque rectangles, standing in for a cutout.
  async function cutoutOf(boxes: readonly (readonly [number, number, number, number])[]) {
    const pixels = Buffer.alloc(300 * 300 * 4);
    for (const [left, top, width, height] of boxes) {
      for (let y = top; y < top + height; y += 1) for (let x = left; x < left + width; x += 1) pixels.writeUInt32BE(0x202020ff, (y * 300 + x) * 4);
    }
    return new Uint8Array(await sharp(pixels, { raw: { width: 300, height: 300, channels: 4 } }).png().toBuffer());
  }
  const JACKET: readonly (readonly [number, number, number, number])[] = [[90, 30, 120, 130]];
  const LONG_PANEL: readonly (readonly [number, number, number, number])[] = [[90, 30, 120, 130], [90, 160, 50, 120]];

  // `free`: the free upload of ADR 0099, a plain cutout with the original kept for a later packshot.
  async function setUp(packshot: Uint8Array, photo: Uint8Array, free = false) {
    const id = `asset_${randomUUID()}`;
    const sourceKey = `workspaces/owner/garments/garment_00000000-0000-4000-8000-000000000001/front/${id}/source.jpg`;
    const source = new Uint8Array(await sharp({ create: { width: 200, height: 200, channels: 3, background: "white" } }).jpeg().toBuffer());
    const objects = new Map<string, Uint8Array>([[sourceKey, source]]);
    let current: { assetId: string; storageProvider: string; storageKey: string } | null = null;
    const completed: string[] = [];
    const media: CurrentMemberGarmentMediaRepository = {
      beginUpload: vi.fn(async (input) => ({ assetId: input.assetId, storageProvider: "memory", storageKey: input.sourceKey, mimeType: input.mimeType, byteSize: input.byteSize })),
      getPending: async () => ({ assetId: id, storageProvider: "memory", storageKey: sourceKey, mimeType: "image/jpeg", byteSize: source.length }),
      countUploadsSince: async () => 0,
      completeUpload: vi.fn(async (input) => {
        const replaced = current;
        current = { assetId: input.assetId, storageProvider: "memory", storageKey: input.storageKey };
        completed.push(input.processorVersion);
        return { replaced };
      }),
      markFailed: vi.fn(),
      listGarmentImages: async (ids) => new Map(current ? [[ids[0], { front: current }]] : []),
      listDeleting: async () => [], forgetDeleted: vi.fn(),
    };
    const store: MediaObjectStore = {
      provider: "memory", createSignedUpload: vi.fn(),
      stat: async (key) => (objects.has(key) ? { byteSize: objects.get(key)!.length, contentType: key.endsWith("original-source") || key.endsWith(".jpg") ? "image/jpeg" : "image/webp" } : null),
      read: async (key) => objects.get(key)!,
      write: async (key, bytes) => { objects.set(key, bytes); },
      remove: async (keys) => { keys.forEach((key) => objects.delete(key)); },
      createSignedReadUrls: async (keys) => new Map(keys.filter((key) => objects.has(key)).map((key) => [key, `https://private.test/${key}`])),
    };
    const photoCut = vi.fn(async () => photo);
    const service = createGarmentImageService({
      context: { workspaceId: "owner" } as AuthorizedPersonalWorkspaceContext, media, store,
      garments: { getById: async () => ({ id: "piece", category: "outerwear" } as CurrentMemberGarment) },
      ...(free
        ? { remover: { version: "photo-test", removeBackground: photoCut }, photoRemover: null, keepOriginal: true }
        : { remover: { version: "packshot-test", reframesSubject: true, removeBackground: async () => packshot }, photoRemover: { version: "photo-test", removeBackground: photoCut } }),
    });
    const display = sourceKey.replace("source.jpg", "display.webp");
    return { service, objects, completed, photoCut, id, display, garmentId: "garment_00000000-0000-4000-8000-000000000001", current: () => current };
  }

  it("cuts a free upload out without a packshot, and keeps its original for a paid packshot later (ADR 0099)", async () => {
    const { service, objects, completed, id, display } = await setUp(await cutoutOf(JACKET), await cutoutOf(JACKET), true);
    await service.finalize({ assetId: id });
    expect(completed).toEqual(["photo-test"]);
    expect(objects.has(originalSourceKeyOf(display)!)).toBe(true);
    expect(objects.has(alternateKeyOf(display, "photo")!)).toBe(false);
  });

  it("keeps the packshot when its outline matches the photo, with the photo cutout beside it", async () => {
    const { service, objects, completed, id, display, garmentId } = await setUp(await cutoutOf(JACKET), await cutoutOf(JACKET));
    expect(await service.finalize({ assetId: id })).toMatchObject({ packshotSetAside: false });
    expect(completed).toEqual(["packshot-test"]);
    expect(objects.has(alternateKeyOf(display, "photo")!)).toBe(true);
    expect(objects.has(originalSourceKeyOf(display)!)).toBe(true);
    expect(await service.photoVersions(garmentId)).toEqual({ front: "photo" });
  });

  it("uses the photo cutout when the packshot lost a part, and switches back and forth for free", async () => {
    const { service, objects, completed, photoCut, id, display, garmentId, current } = await setUp(await cutoutOf(JACKET), await cutoutOf(LONG_PANEL));
    expect(await service.finalize({ assetId: id })).toMatchObject({ packshotSetAside: true });
    expect(completed).toEqual(["photo-test"]);
    expect(objects.has(alternateKeyOf(display, "packshot")!)).toBe(true);
    expect(await service.photoVersions(garmentId)).toEqual({ front: "packshot" });

    const toPackshot = await service.switchPhotoVersion({ garmentId, role: "front" });
    expect(toPackshot).toMatchObject({ version: "packshot" });
    const next = current()!.storageKey;
    expect(next).not.toBe(display);
    // The photo cutout and the private original moved with the image; the old asset's files are gone.
    expect(objects.has(alternateKeyOf(next, "photo")!)).toBe(true);
    expect(objects.has(originalSourceKeyOf(next)!)).toBe(true);
    expect(objects.has(display)).toBe(false);
    expect(objects.has(alternateKeyOf(display, "packshot")!)).toBe(false);
    expect(completed.at(-1)).toBe("packshot-test");

    expect(await service.switchPhotoVersion({ garmentId, role: "front" })).toMatchObject({ version: "photo" });
    expect(completed.at(-1)).toBe("photo-test");
    expect(photoCut).toHaveBeenCalledTimes(1);
  });

  it("cuts the photo out from the private original for a packshot kept without one", async () => {
    const { service, objects, photoCut, id, display, garmentId } = await setUp(await cutoutOf(JACKET), await cutoutOf(LONG_PANEL));
    await service.finalize({ assetId: id });
    // As uploaded before this change: the packshot and its original only.
    objects.delete(alternateKeyOf(display, "packshot")!);
    objects.set(display, await cutoutOf(JACKET));
    expect(await service.photoVersions(garmentId)).toEqual({ front: "photo" });
    expect(await service.switchPhotoVersion({ garmentId, role: "front" })).toMatchObject({ version: "photo" });
    expect(photoCut).toHaveBeenCalledTimes(2);
    expect(await service.photoVersions(garmentId)).toEqual({ front: "packshot" });
  });
});
