import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";
import {
  DISPLAY_IMAGE_MAX_EDGE,
  ImageProcessingError,
  inspectSourceImage,
  dropSpecks,
  processCutout,
  toRemovalDataUri,
  trimHangerHook,
  processPhoto,
} from "@/lib/server/media/garment-image-processing";

// Heavy image and body work: past 5 s when the machine is busy running every file at once.
vi.setConfig({ testTimeout: 20_000 });

// A transparent canvas with one opaque-ish rectangle, like a provider cutout.
async function cutout(options: { width: number; height: number; box?: { left: number; top: number; width: number; height: number }; alpha?: number }) {
  const base = sharp({
    create: { width: options.width, height: options.height, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
  });
  if (!options.box) return new Uint8Array(await base.png().toBuffer());
  const box = await sharp({
    create: {
      width: options.box.width,
      height: options.box.height,
      channels: 4,
      background: { r: 40, g: 40, b: 40, alpha: (options.alpha ?? 250) / 255 },
    },
  }).png().toBuffer();
  return new Uint8Array(await base.composite([{ input: box, left: options.box.left, top: options.box.top }]).png().toBuffer());
}

async function alphaAt(bytes: Uint8Array, x: number, y: number) {
  const { data, info } = await sharp(bytes).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return data[(y * info.width + x) * 4 + 3];
}

describe("garment image processing", () => {
  it("trims a cutout to the garment and centres it on a square transparent canvas", async () => {
    const png = await cutout({ width: 1536, height: 2048, box: { left: 300, top: 200, width: 600, height: 1400 } });
    const result = await processCutout(png);

    expect(result.mimeType).toBe("image/webp");
    expect(result.width).toBe(result.height);
    expect(result.width).toBeLessThanOrEqual(DISPLAY_IMAGE_MAX_EDGE);
    expect(result.checksum).toMatch(/^sha256:[0-9a-f]{64}$/);
    const metadata = await sharp(result.bytes).metadata();
    expect(metadata).toMatchObject({ format: "webp", width: result.width, height: result.height, hasAlpha: true });
    // Corners stay transparent; the centre is the (now fully opaque) garment.
    expect(await alphaAt(result.bytes, 2, 2)).toBe(0);
    expect(await alphaAt(result.bytes, result.width / 2, result.height / 2)).toBe(255);
  });

  it("rejects a cutout with no garment so the caller can fall back to the photo", async () => {
    await expect(processCutout(await cutout({ width: 400, height: 400 }))).rejects.toBeInstanceOf(ImageProcessingError);
  });

  it("frames the photo fallback on the same square canvas without enlarging small photos", async () => {
    const photo = new Uint8Array(await sharp({
      create: { width: 600, height: 800, channels: 3, background: { r: 230, g: 230, b: 225 } },
    }).jpeg().toBuffer());
    const result = await processPhoto(photo);

    expect(result.width).toBe(result.height);
    expect(result.width).toBe(Math.round(800 * 1.12));
    expect(await alphaAt(result.bytes, 2, result.height / 2)).toBe(0);
  });

  it("accepts real JPEG, PNG, and WebP sources and rejects anything else", async () => {
    const jpeg = new Uint8Array(await sharp({ create: { width: 10, height: 20, channels: 3, background: "#fff" } }).jpeg().toBuffer());
    expect(await inspectSourceImage(jpeg)).toEqual({ width: 10, height: 20 });

    const gif = new Uint8Array(await sharp({ create: { width: 4, height: 4, channels: 3, background: "#000" } }).gif().toBuffer());
    await expect(inspectSourceImage(gif)).rejects.toBeInstanceOf(ImageProcessingError);
    await expect(inspectSourceImage(new TextEncoder().encode("<svg/>"))).rejects.toBeInstanceOf(ImageProcessingError);
  });

  it("encodes a removal source as a JPEG data URI under 1 MB", async () => {
    const noisy = new Uint8Array(await sharp(Buffer.from(Array.from({ length: 2400 * 3000 * 3 }, () => Math.floor(Math.random() * 256))), {
      raw: { width: 2400, height: 3000, channels: 3 },
    }).png().toBuffer());
    const uri = await toRemovalDataUri(noisy);
    expect(uri.startsWith("data:image/jpeg;base64,")).toBe(true);
    expect(Buffer.from(uri.split(",")[1] as string, "base64").byteLength).toBeLessThanOrEqual(900_000);
  });

  it("erases what the garment mask excludes, such as a hanger above the garment", async () => {
    // Garment box plus a thin "hanger" bar touching its top, both opaque in the cutout (a bar on its
    // own would already be dropped as a separate speck).
    const garment = await sharp({ create: { width: 400, height: 500, channels: 4, background: { r: 30, g: 30, b: 30, alpha: 1 } } }).png().toBuffer();
    const hanger = await sharp({ create: { width: 500, height: 30, channels: 4, background: { r: 90, g: 90, b: 90, alpha: 1 } } }).png().toBuffer();
    const png = new Uint8Array(await sharp({ create: { width: 800, height: 900, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
      .composite([{ input: hanger, left: 150, top: 175 }, { input: garment, left: 200, top: 200 }]).png().toBuffer());
    const whiteBox = await sharp({ create: { width: 400, height: 500, channels: 3, background: "#fff" } }).png().toBuffer();
    const mask = new Uint8Array(await sharp({ create: { width: 800, height: 900, channels: 3, background: "#000" } })
      .composite([{ input: whiteBox, left: 200, top: 200 }]).jpeg().toBuffer());

    const withMask = await processCutout(png, mask);
    const withoutMask = await processCutout(png);
    expect(withMask.maskApplied).toBe(true);
    // Without the hanger the framed subject is taller than wide, so the canvas is smaller.
    expect(withMask.width).toBeLessThan(withoutMask.width);
  });

  it("ignores a garment mask that would erase most of the cutout", async () => {
    const png = await cutout({ width: 600, height: 800, box: { left: 100, top: 100, width: 400, height: 600 } });
    const almostEmpty = new Uint8Array(await sharp({ create: { width: 600, height: 800, channels: 3, background: "#000" } }).jpeg().toBuffer());
    const result = await processCutout(png, almostEmpty);
    expect(result.maskApplied).toBe(false);
    expect(await alphaAt(result.bytes, result.width / 2, result.height / 2)).toBe(255);
  });

  describe("hooks and specks (ADR 0036)", () => {
    // An alpha-only RGBA buffer with filled rectangles.
    function canvas(width: number, height: number, boxes: readonly [number, number, number, number][]) {
      const rgba = new Uint8Array(width * height * 4);
      for (const [left, top, w, h] of boxes) {
        for (let y = top; y < top + h; y += 1) for (let x = left; x < left + w; x += 1) rgba[(y * width + x) * 4 + 3] = 255;
      }
      return rgba;
    }
    const opaque = (rgba: Uint8Array, width: number, x: number, y: number) => rgba[(y * width + x) * 4 + 3] > 0;

    it("clears a thin hook above a hung piece and keeps the piece", () => {
      // A 4 px hook, 30 rows tall, on top of a 100 px wide coat.
      const rgba = canvas(200, 300, [[98, 20, 4, 30], [50, 50, 100, 200]]);
      expect(trimHangerHook(rgba, 200, 300)).toBe(30);
      expect(opaque(rgba, 200, 99, 30)).toBe(false);
      expect(opaque(rgba, 200, 99, 60)).toBe(true);
    });

    it("clears a curled hook whose loop is wider than its stem", () => {
      // Stem 4 px wide, then a 10 px tall loop 30 px wide, on a 300 px wide jacket.
      const rgba = canvas(400, 600, [[180, 20, 30, 10], [193, 30, 4, 40], [50, 70, 300, 500]]);
      expect(trimHangerHook(rgba, 400, 600)).toBe(50);
      expect(opaque(rgba, 400, 190, 25)).toBe(false);
      expect(opaque(rgba, 400, 200, 80)).toBe(true);
    });

    it("keeps two straps that stand far apart", () => {
      const rgba = canvas(200, 300, [[60, 20, 3, 30], [137, 20, 3, 30], [50, 50, 100, 200]]);
      expect(trimHangerHook(rgba, 200, 300)).toBe(0);
      expect(opaque(rgba, 200, 61, 30)).toBe(true);
    });

    it("leaves a piece that is thin all the way down", () => {
      const rgba = canvas(200, 300, [[98, 20, 4, 260]]);
      expect(trimHangerHook(rgba, 200, 300)).toBe(0);
    });

    it("drops a speck tied to the piece only by a faint fringe", () => {
      const rgba = canvas(200, 300, [[50, 50, 100, 200], [98, 20, 4, 4]]);
      // A faint (alpha 40) bridge from the speck down to the piece.
      for (let y = 24; y < 50; y += 1) rgba[(y * 200 + 99) * 4 + 3] = 40;
      dropSpecks(rgba, 200, 300);
      expect(opaque(rgba, 200, 99, 21)).toBe(false);
      expect(opaque(rgba, 200, 99, 24)).toBe(false);
      expect(opaque(rgba, 200, 99, 100)).toBe(true);
    });

    it("drops a small separate mark but keeps both shoes of a pair", () => {
      const rgba = canvas(300, 200, [[20, 50, 100, 80], [170, 50, 100, 80], [5, 180, 6, 6]]);
      expect(dropSpecks(rgba, 300, 200)).toBe(36);
      expect(opaque(rgba, 300, 7, 182)).toBe(false);
      expect(opaque(rgba, 300, 60, 90)).toBe(true);
      expect(opaque(rgba, 300, 220, 90)).toBe(true);
    });
  });
});
