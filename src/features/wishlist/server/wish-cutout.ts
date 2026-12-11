import type { GarmentCategory } from "@/features/garments/types";
import { wishPictureKind, type WishPictureKind } from "@/features/wishlist/wish-picture";
import type { WishRepository } from "@/features/wishlist/repositories/postgres-wish-repository";
import { wishCutoutKey, wishImageAddress, wishImageKey, wishPhotoKey } from "@/features/wishlist/server/wish-image";
import type { BackgroundRemover } from "@/lib/server/media/background-remover";
import { processCutout, toRemovalDataUri } from "@/lib/server/media/garment-image-processing";
import type { MediaObjectStore } from "@/lib/server/media/media-object-store";

// Shows a wish's picture cut out, or its photo again (ADR 0114). The cutout is made once per photo and
// both are kept, so switching back costs nothing. The shown one is copied to the wish's own key, which
// is what the page and the try-on read.

const HUNG: ReadonlySet<GarmentCategory> = new Set(["tops", "outerwear", "dresses", "bottoms"]);

export type ShowWishPictureResult =
  | { readonly ok: true; readonly imageUrl: string }
  // "changed": another picture was chosen while this one was being cut.
  | { readonly ok: false; readonly reason: "not-found" | "unavailable" | "changed" };

export function createWishPictures({ workspaceId, wishes, store, remover }: {
  readonly workspaceId: string;
  readonly wishes: Pick<WishRepository, "get" | "setImageUrl">;
  readonly store: Pick<MediaObjectStore, "read" | "write" | "stat">;
  readonly remover: BackgroundRemover | null;
}) {
  return {
    async show(id: string, kind: WishPictureKind): Promise<ShowWishPictureResult> {
      const wish = await wishes.get(id);
      if (!wish?.imageUrl) return { ok: false, reason: "not-found" };
      if (wishPictureKind(wish.imageUrl) === kind) return { ok: true, imageUrl: wish.imageUrl };

      const shownKey = wishImageKey(workspaceId, id);
      const photoKey = wishPhotoKey(workspaceId, id);
      const cutoutKey = wishCutoutKey(workspaceId, id);
      let bytes: Uint8Array;
      if (kind === "photo") {
        bytes = await store.read(photoKey);
      } else if (await store.stat(cutoutKey)) {
        bytes = await store.read(cutoutKey);
      } else {
        if (!remover) return { ok: false, reason: "unavailable" };
        // Pictures from before cutouts were made have only the shown file: it is the photo.
        const photo = await store.read(shownKey);
        try {
          const png = await remover.removeBackground(await toRemovalDataUri(photo));
          bytes = (await processCutout(png, undefined, { trimHook: wish.category !== null && HUNG.has(wish.category) })).bytes;
        } catch (error) {
          console.warn("Wish picture kept as a photo:", (error as Error)?.name, (error as Error)?.message);
          return { ok: false, reason: "unavailable" };
        }
        if ((await wishes.get(id))?.imageUrl !== wish.imageUrl) return { ok: false, reason: "changed" };
        await store.write(photoKey, photo, "image/webp");
        await store.write(cutoutKey, bytes, "image/webp");
      }
      await store.write(shownKey, bytes, "image/webp");
      const imageUrl = `${wishImageAddress(id, bytes)}&cut=${kind === "cutout" ? 1 : 0}`;
      await wishes.setImageUrl(id, imageUrl);
      return { ok: true, imageUrl };
    },
  };
}
