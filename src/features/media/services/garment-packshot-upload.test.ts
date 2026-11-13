import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";
import type { CurrentMemberGarment } from "@/features/garments/repositories/current-member-garment-repository";
import type { AuthorizedPersonalWorkspaceContext } from "@/features/auth/services/bootstrap-personal-workspace";
import type { CurrentMemberGarmentMediaRepository } from "@/features/media/repositories/current-member-garment-media-repository";
import type { MediaObjectStore } from "@/lib/server/media/media-object-store";
import { createGarmentImageService, originalSourceKeyOf } from "@/features/media/services/garment-image-upload";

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
    const service = createGarmentImageService({ context: { workspaceId: "owner" } as AuthorizedPersonalWorkspaceContext, media, store, garments: { getById: async () => ({ id: "piece", category: "outerwear" } as CurrentMemberGarment) },
      remover: { version: "packshot-test", reframesSubject: true, removeBackground }, masker: { version: "mask-test", maskGarment: mask, warmUp: async () => {} } });
    expect(await service.finalize({ assetId: id })).toMatchObject({ role: "back", backgroundRemoved: true });
    expect(removeBackground).toHaveBeenCalledWith(expect.any(String), { role: "back" }); expect(mask).not.toHaveBeenCalled();
    const display = sourceKey.replace("source.jpg", "display.webp"); const original = originalSourceKeyOf(display)!;
    expect(objects.get(original)).toEqual(source); expect(objects.has(sourceKey)).toBe(false);
    expect(complete).toHaveBeenCalledWith(expect.objectContaining({ role: "back", processorVersion: "packshot-test" }));
    await service.cleanUp(); expect(objects.has(original)).toBe(false); expect(objects.has(display)).toBe(false);
  });
});
