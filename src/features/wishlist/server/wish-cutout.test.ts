import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";
import { createWishPictures } from "@/features/wishlist/server/wish-cutout";
import { wishCutoutKey, wishImageKey, wishPhotoKey } from "@/features/wishlist/server/wish-image";
import type { Wish } from "@/features/wishlist/repositories/postgres-wish-repository";
import { BackgroundRemovalUnavailableError } from "@/lib/server/media/background-remover";

const WORKSPACE = "wsp_1";
const ID = "wish_00000000-0000-4000-8000-000000000000";
const [SHOWN, PHOTO, CUTOUT] = [wishImageKey, wishPhotoKey, wishCutoutKey].map((key) => key(WORKSPACE, ID));
const ADDRESS = `/api/wish-image/${ID}?v=000000000000`;

async function setup() {
  const photo = new Uint8Array(await sharp({ create: { width: 200, height: 200, channels: 3, background: "#fff" } }).webp().toBuffer());
  // What the remover answers: a black square in the middle of nothing.
  const png = new Uint8Array(await sharp({ create: { width: 200, height: 200, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: { create: { width: 100, height: 100, channels: 4, background: "#000" } }, left: 50, top: 50 }]).png().toBuffer());
  const files = new Map<string, Uint8Array>([[SHOWN, photo]]);
  const wish = { id: ID, name: "Shirt", category: "tops", imageUrl: ADDRESS } as unknown as { -readonly [K in keyof Wish]: Wish[K] };
  const removeBackground = vi.fn(async () => png);
  const pictures = createWishPictures({
    workspaceId: WORKSPACE,
    wishes: {
      get: async (id) => (id === ID ? { ...wish } : null),
      setImageUrl: async (_id, imageUrl) => { wish.imageUrl = imageUrl; return true; },
    },
    store: {
      read: async (key: string) => { const bytes = files.get(key); if (!bytes) throw new Error("missing"); return bytes; },
      write: async (key: string, bytes: Uint8Array) => { files.set(key, bytes); },
      stat: async (key: string) => { const bytes = files.get(key); return bytes ? { byteSize: bytes.byteLength, contentType: "image/webp" } : null; },
    } as unknown as Parameters<typeof createWishPictures>[0]["store"],
    remover: { version: "test", removeBackground },
  });
  return { files, photo, pictures, removeBackground, wish };
}

describe("wish cutouts", () => {
  it("shows the cutout, see-through, and keeps the photo", async () => {
    const { files, photo, pictures, wish } = await setup();
    const result = await pictures.show(ID, "cutout");
    expect(result).toEqual({ ok: true, imageUrl: wish.imageUrl });
    expect(wish.imageUrl).toMatch(/\?v=[0-9a-f]{12}&cut=1$/);
    expect(files.get(PHOTO)).toEqual(photo);
    expect(files.get(SHOWN)).toEqual(files.get(CUTOUT));
    expect((await sharp(files.get(SHOWN)).metadata()).hasAlpha).toBe(true);
  });

  it("goes back to the photo and to the cutout again without cutting twice", async () => {
    const { files, photo, pictures, removeBackground, wish } = await setup();
    await pictures.show(ID, "cutout");
    await pictures.show(ID, "photo");
    expect(files.get(SHOWN)).toEqual(photo);
    expect(wish.imageUrl).toMatch(/&cut=0$/);
    await pictures.show(ID, "cutout");
    expect(files.get(SHOWN)).toEqual(files.get(CUTOUT));
    expect(removeBackground).toHaveBeenCalledTimes(1);
  });

  it("leaves the photo alone when it cannot be cut out", async () => {
    const { files, photo, pictures, removeBackground, wish } = await setup();
    removeBackground.mockRejectedValueOnce(new BackgroundRemovalUnavailableError("busy"));
    expect(await pictures.show(ID, "cutout")).toEqual({ ok: false, reason: "unavailable" });
    expect(wish.imageUrl).toBe(ADDRESS);
    expect([...files]).toEqual([[SHOWN, photo]]);
  });

  it("drops a cutout whose picture was replaced meanwhile", async () => {
    const { files, pictures, removeBackground, wish } = await setup();
    const answer = await removeBackground();
    removeBackground.mockImplementationOnce(async () => { wish.imageUrl = `${ADDRESS}1`; return answer; });
    expect(await pictures.show(ID, "cutout")).toEqual({ ok: false, reason: "changed" });
    expect(files.has(CUTOUT)).toBe(false);
  });

  it("does not know another member's wish", async () => {
    const { pictures } = await setup();
    expect(await pictures.show("wish_other", "cutout")).toEqual({ ok: false, reason: "not-found" });
  });
});
