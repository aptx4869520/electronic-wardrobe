import { createHash } from "node:crypto";
import sharp from "sharp";

// A picture the member chose for their profile (2026-10-23). It lives in the private garment-images
// bucket, and app_users.avatar_url points at /api/avatar/<id>, which serves it to signed-in members
// (friends' lists read avatar_url as it is, so nothing else changes). The version in the address
// changes with the picture, so browsers can keep it.
export const AVATAR_EDGE = 384;
// The browser shrinks a photo before sending it; this only stops what did not come from that.
export const MAX_AVATAR_UPLOAD_BYTES = 900_000;
const MAX_INPUT_PIXELS = 40_000_000;
const USER_ID = /^usr_[0-9a-f-]{36}$/;

export const isAppUserId = (value: string) => USER_ID.test(value);
export const avatarObjectKey = (appUserId: string) => `avatars/${appUserId}.webp`;
export const avatarAddress = (appUserId: string, bytes: Uint8Array) =>
  `/api/avatar/${appUserId}?v=${createHash("sha256").update(bytes).digest("hex").slice(0, 12)}`;

// A square crop from the middle, turned upright, as WebP. Anything sharp cannot read is not a picture.
export async function normalizeAvatar(bytes: Uint8Array): Promise<Uint8Array | null> {
  try {
    return new Uint8Array(await sharp(bytes, { limitInputPixels: MAX_INPUT_PIXELS })
      .rotate()
      .resize(AVATAR_EDGE, AVATAR_EDGE, { fit: "cover" })
      .webp({ quality: 85 })
      .toBuffer());
  } catch {
    return null;
  }
}
