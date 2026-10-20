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
// Hanger hooks and stray specks (ADR 0036). A hook is the run of thin rows at the very top of a
// hung piece: narrower than this share of the piece's widest row, and its parts this close together
// (two straps far apart are kept). At most this share of the piece's height is trimmed. A real
// hook's curled top measured about 9 % of a blazer's width over 9 % of its height (2026-10-20).
const HOOK_MAX_WIDTH = 0.12;
const HOOK_MAX_SPAN = 0.14;
const HOOK_MAX_DEPTH = 0.15;
// Separate blobs smaller than this share of the largest one (wall marks, dust, a hook's tip) are
// dropped; a pair of shoes, each a blob of similar size, keeps both.
const MIN_PART_RATIO = 0.08;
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
  options: { readonly trimHook?: boolean } = {},
): Promise<ProcessedImage & { readonly maskApplied: boolean }> {
  const { data, info } = await sharp(png, { limitInputPixels: MAX_SOURCE_PIXELS })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const { width, height } = info;
  const maskApplied = garmentMask ? await applyGarmentMask(data, width, height, garmentMask) : false;

  for (let index = 3; index < data.length; index += 4) {
    if (data[index] >= OPAQUE_FROM) data[index] = 255;
    else if (data[index] <= CLEAR_UNTIL) data[index] = 0;
  }
  // Without these the crop below would reach out to a hook or a wall mark, and the piece would sit
  // smaller and off-centre, differently on its front and back photos.
  if (options.trimHook) trimHangerHook(data, width, height);
  dropSpecks(data, width, height);

  let left = width;
  let right = -1;
  let top = height;
  let bottom = -1;
  let foreground = 0;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (data[(y * width + x) * 4 + 3] > 0) {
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

// Clears the thin rows at the top of a hung piece: the hanger's hook (or a clip hanger's hook).
export function trimHangerHook(rgba: Uint8Array, width: number, height: number): number {
  const rows: { left: number; right: number; filled: number }[] = [];
  let widest = 0;
  let first = -1;
  let last = -1;
  for (let y = 0; y < height; y += 1) {
    let left = -1;
    let right = -1;
    let filled = 0;
    for (let x = 0; x < width; x += 1) {
      if (rgba[(y * width + x) * 4 + 3] === 0) continue;
      filled += 1;
      if (left < 0) left = x;
      right = x;
    }
    rows.push({ left, right, filled });
    if (filled > 0) {
      if (first < 0) first = y;
      last = y;
      widest = Math.max(widest, filled);
    }
  }
  if (first < 0) return 0;

  const limit = first + Math.floor((last - first + 1) * HOOK_MAX_DEPTH);
  let end = first;
  while (end < limit) {
    const row = rows[end];
    const thin = row.filled < widest * HOOK_MAX_WIDTH && row.right - row.left < widest * HOOK_MAX_SPAN;
    if (row.filled > 0 && !thin) break;
    end += 1;
  }
  // A piece that is thin all the way down (a scarf, a belt) is not a hook on top of something.
  if (end >= limit) return 0;
  for (let y = first; y < end; y += 1) {
    for (let x = 0; x < width; x += 1) rgba[(y * width + x) * 4 + 3] = 0;
  }
  return end - first;
}

// Keeps the piece's main blobs and clears small separate ones. Blobs are found among solid pixels
// (half opaque or more): a faint fringe must not tie a speck to the piece, since the 3D relief
// sees only solid pixels and would show the speck on its own. A cleared blob's fringe goes too.
const SOLID_FROM = 128;
export function dropSpecks(rgba: Uint8Array, width: number, height: number): number {
  const labels = new Int32Array(width * height);
  const sizes: number[] = [0];
  const stack: number[] = [];
  for (let start = 0; start < width * height; start += 1) {
    if (labels[start] !== 0 || rgba[start * 4 + 3] < SOLID_FROM) continue;
    const label = sizes.length;
    let size = 0;
    labels[start] = label;
    stack.push(start);
    while (stack.length > 0) {
      const index = stack.pop() as number;
      size += 1;
      const x = index % width;
      const y = (index - x) / width;
      for (let dy = -1; dy <= 1; dy += 1) {
        const ny = y + dy;
        if (ny < 0 || ny >= height) continue;
        for (let dx = -1; dx <= 1; dx += 1) {
          const nx = x + dx;
          if (nx < 0 || nx >= width) continue;
          const next = ny * width + nx;
          if (labels[next] === 0 && rgba[next * 4 + 3] >= SOLID_FROM) {
            labels[next] = label;
            stack.push(next);
          }
        }
      }
    }
    sizes.push(size);
  }
  const largest = Math.max(0, ...sizes);
  const dropped = new Uint8Array(width * height);
  let cleared = 0;
  for (let index = 0; index < width * height; index += 1) {
    const label = labels[index];
    if (label !== 0 && sizes[label] < largest * MIN_PART_RATIO) {
      rgba[index * 4 + 3] = 0;
      dropped[index] = 1;
      cleared += 1;
    }
  }
  // Faint pixels touching a cleared blob are its fringe.
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const index = y * width + x;
      const alpha = rgba[index * 4 + 3];
      if (alpha === 0 || alpha >= SOLID_FROM) continue;
      const touches = (x > 0 && dropped[index - 1]) || (x < width - 1 && dropped[index + 1])
        || (y > 0 && dropped[index - width]) || (y < height - 1 && dropped[index + width]);
      if (touches) {
        rgba[index * 4 + 3] = 0;
        cleared += 1;
      }
    }
  }
  return cleared;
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

// A cutout on a plain white square, as an image model expects a product photo.
export async function onWhiteJpeg(display: Uint8Array, edge = 1024): Promise<Uint8Array> {
  const fitted = await sharp(display, { limitInputPixels: MAX_SOURCE_PIXELS })
    .resize(edge, edge, { fit: "contain", background: { r: 255, g: 255, b: 255, alpha: 0 } })
    .png()
    .toBuffer();
  return new Uint8Array(await sharp({ create: { width: edge, height: edge, channels: 3, background: "#ffffff" } })
    .composite([{ input: fitted }])
    .jpeg({ quality: 92 })
    .toBuffer());
}
