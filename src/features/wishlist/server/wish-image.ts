import { createHash } from "node:crypto";
import sharp from "sharp";

// A wish's picture (owner, 2026-11-23): kept in the private garment-images bucket under the member's
// workspace, served by /api/wish-image/<id> to that member only. The version in the address changes
// with the picture, so browsers can keep it. The key is also what the try-on reads.
export const WISH_IMAGE_EDGE = 1280;
export const MAX_WISH_UPLOAD_BYTES = 4_000_000;
const MAX_INPUT_PIXELS = 40_000_000;
const WISH_ID = /^wish_[0-9a-f-]{36}$/;

export const isWishId = (value: string) => WISH_ID.test(value);
export const wishImageKey = (workspaceId: string, wishId: string) => `workspaces/${workspaceId}/wishes/${wishId}.webp`;
// Kept beside it once it has been cut out (ADR 0114): the photo it came from, and the cutout.
export const wishPhotoKey = (workspaceId: string, wishId: string) => `workspaces/${workspaceId}/wishes/${wishId}-photo.webp`;
export const wishCutoutKey = (workspaceId: string, wishId: string) => `workspaces/${workspaceId}/wishes/${wishId}-cutout.webp`;
export const wishImageAddress = (wishId: string, bytes: Uint8Array) =>
  `/api/wish-image/${wishId}?v=${createHash("sha256").update(bytes).digest("hex").slice(0, 12)}`;

// Upright, inside 1280 px, on white where it was see-through, as WebP. Null when it is not a picture.
export async function normalizeWishImage(bytes: Uint8Array): Promise<Uint8Array | null> {
  try {
    return new Uint8Array(await sharp(bytes, { limitInputPixels: MAX_INPUT_PIXELS })
      .rotate()
      .resize(WISH_IMAGE_EDGE, WISH_IMAGE_EDGE, { fit: "inside", withoutEnlargement: true })
      .flatten({ background: "#ffffff" })
      .webp({ quality: 86 })
      .toBuffer());
  } catch {
    return null;
  }
}
