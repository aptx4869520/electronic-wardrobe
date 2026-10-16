import { createHash } from "node:crypto";
import sharp, { type Sharp } from "sharp";

// Display images match the demo cutouts: square, transparent around the garment, so the 3D card
// (a 1 × 1 plane, ADR 0010) and the Closet grid never stretch them.
export const DISPLAY_IMAGE_MAX_EDGE = 1280;
const MARGIN_RATIO = 0.06;
// Soft model edges: nearly opaque pixels become opaque, nearly clear pixels become clear.
const OPAQUE_FROM = 240;
const CLEAR_UNTIL = 12;
// Below this share of the frame the cutout is treated as empty (nothing recognized).
const MIN_FOREGROUND_RATIO = 0.01;
// A garment mask that would erase more than this share of the cutout is treated as a miss and
// ignored, so a wrong mask can never cost more than the hanger it was meant to remove.
const MAX_MASK_REMOVAL_RATIO = 0.5;
const SOURCE_FORMATS = new Set(["jpeg", "png", "webp"]);
const MAX_SOURCE_PIXELS = 40_000_000;

export interface ProcessedImage {
  readonly bytes: Uint8Array;
  readonly mimeType: "image/webp";
  readonly width: number;
  readonly height: number;
  readonly checksum: string;
}

export class ImageProcessingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ImageProcessingError";
  }
}

const sha256 = (bytes: Uint8Array) => `sha256:${createHash("sha256").update(bytes).digest("hex")}`;

// Confirms the uploaded bytes are a real JPEG, PNG, or WebP within the pixel limit.
export async function inspectSourceImage(bytes: Uint8Array): Promise<{ width: number; height: number }> {
  try {
    const metadata = await sharp(bytes, { limitInputPixels: MAX_SOURCE_PIXELS }).metadata();
    if (!metadata.format || !SOURCE_FORMATS.has(metadata.format) || !metadata.width || !metadata.height) {
      throw new ImageProcessingError("Unsupported image");
    }
    return { width: metadata.width, height: metadata.height };
  } catch (error) {
    if (error instanceof ImageProcessingError) throw error;
    throw new ImageProcessingError("The file is not a readable image");
  }
}

async function toSquareWebp(image: Sharp, width: number, height: number): Promise<ProcessedImage> {
  const side = Math.round(Math.max(width, height) * (1 + MARGIN_RATIO * 2));
  const padded = await image
    .extend({
      top: Math.floor((side - height) / 2),
      bottom: Math.ceil((side - height) / 2),
      left: Math.floor((side - width) / 2),
      right: Math.ceil((side - width) / 2),
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    })
    .png()
    .toBuffer();
  const edge = Math.min(side, DISPLAY_IMAGE_MAX_EDGE);
  const bytes = new Uint8Array(await sharp(padded)
    .resize(edge, edge)
    .webp({ quality: 86, alphaQuality: 90, effort: 4 })
    .toBuffer());
  return { bytes, mimeType: "image/webp", width: edge, height: edge, checksum: sha256(bytes) };
}

// A JPEG data URI under the provider's recommended 1 MB, for sources the provider cannot fetch.
export async function toRemovalDataUri(source: Uint8Array): Promise<string> {
  let edge = 2048;
  let bytes = await sharp(source).rotate().resize(edge, edge, { fit: "inside", withoutEnlargement: true }).jpeg({ quality: 86 }).toBuffer();
  while (bytes.byteLength > 900_000 && edge > 800) {
    edge = Math.round(edge * 0.8);
    bytes = await sharp(source).rotate().resize(edge, edge, { fit: "inside" }).jpeg({ quality: 82 }).toBuffer();
  }
  return `data:image/jpeg;base64,${bytes.toString("base64")}`;
}

// Cleans the provider's PNG cutout and frames the garment on a square transparent canvas. With a
// garment mask (white = garment), anything outside it, such as a hanger or clip, is erased too.
export async function processCutout(
  png: Uint8Array,
  garmentMask?: Uint8Array,
): Promise<ProcessedImage & { readonly maskApplied: boolean }> {
  const { data, info } = await sharp(png, { limitInputPixels: MAX_SOURCE_PIXELS })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const { width, height } = info;
  const maskApplied = garmentMask ? await applyGarmentMask(data, width, height, garmentMask) : false;
  let left = width;
  let right = -1;
  let top = height;
  let bottom = -1;
  let foreground = 0;

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const alphaIndex = (y * width + x) * 4 + 3;
      const alpha = data[alphaIndex];
      if (alpha >= OPAQUE_FROM) data[alphaIndex] = 255;
      else if (alpha <= CLEAR_UNTIL) data[alphaIndex] = 0;
      if (data[alphaIndex] > 0) {
        foreground += 1;
        if (x < left) left = x;
        if (x > right) right = x;
        if (y < top) top = y;
        if (y > bottom) bottom = y;
      }
    }
  }

  if (foreground < width * height * MIN_FOREGROUND_RATIO) {
    throw new ImageProcessingError("No garment was found in the photo");
  }
  const cropWidth = right - left + 1;
  const cropHeight = bottom - top + 1;
  const cropped = sharp(data, { raw: { width, height, channels: 4 } })
    .extract({ left, top, width: cropWidth, height: cropHeight });
  return { ...(await toSquareWebp(cropped, cropWidth, cropHeight)), maskApplied };
}

// Zeroes alpha outside the garment mask in place. Returns false (and changes nothing) when the
// mask is unreadable or would erase too much of the cutout.
async function applyGarmentMask(rgba: Buffer, width: number, height: number, mask: Uint8Array): Promise<boolean> {
  let maskPixels: Buffer;
  try {
    maskPixels = await sharp(mask).greyscale().resize(width, height, { fit: "fill" }).raw().toBuffer();
  } catch {
    return false;
  }
  let foreground = 0;
  let erased = 0;
  for (let index = 0; index < width * height; index += 1) {
    if (rgba[index * 4 + 3] === 0) continue;
    foreground += 1;
    if (maskPixels[index] < 128) erased += 1;
  }
  if (foreground === 0 || erased / foreground > MAX_MASK_REMOVAL_RATIO) return false;
  for (let index = 0; index < width * height; index += 1) {
    if (maskPixels[index] < 128) rgba[index * 4 + 3] = 0;
  }
  return true;
}

// The fallback when background removal is unavailable: the photo itself, upright and framed
// on the same square canvas.
export async function processPhoto(source: Uint8Array): Promise<ProcessedImage> {
  const upright = await sharp(source, { limitInputPixels: MAX_SOURCE_PIXELS })
    .rotate()
    .resize(DISPLAY_IMAGE_MAX_EDGE, DISPLAY_IMAGE_MAX_EDGE, { fit: "inside", withoutEnlargement: true })
    .ensureAlpha()
    .png()
    .toBuffer({ resolveWithObject: true });
  return toSquareWebp(sharp(upright.data), upright.info.width, upright.info.height);
}

// Depth maps (ADR 0025) are stored square like the display image they describe, small enough to
// load beside it: the browser reads them on a 150-row grid.
export const DEPTH_MAP_EDGE = 512;

// The model reads a cutout on a flat mid-grey backdrop more steadily than on transparency.
export async function toDepthInput(display: Uint8Array): Promise<string> {
  const bytes = await sharp(display)
    .resize(768, 768, { fit: "inside" })
    .flatten({ background: "#808080" })
    .jpeg({ quality: 88 })
    .toBuffer();
  return `data:image/jpeg;base64,${bytes.toString("base64")}`;
}

export async function processDepthMap(png: Uint8Array): Promise<Uint8Array> {
  return new Uint8Array(await sharp(png, { limitInputPixels: MAX_SOURCE_PIXELS })
    .greyscale()
    .resize(DEPTH_MAP_EDGE, DEPTH_MAP_EDGE, { fit: "fill" })
    .png({ compressionLevel: 9 })
    .toBuffer());
}
