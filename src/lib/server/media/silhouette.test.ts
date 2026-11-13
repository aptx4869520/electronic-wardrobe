import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { SILHOUETTE_MIN_AGREEMENT, silhouetteAgreement } from "@/lib/server/media/silhouette";

// A transparent PNG with opaque rectangles, standing in for a cutout.
async function cutout(width: number, height: number, boxes: readonly (readonly [number, number, number, number])[]) {
  const pixels = Buffer.alloc(width * height * 4);
  for (const [left, top, boxWidth, boxHeight] of boxes) {
    for (let y = top; y < top + boxHeight; y += 1) {
      for (let x = left; x < left + boxWidth; x += 1) pixels.writeUInt32BE(0x202020ff, (y * width + x) * 4);
    }
  }
  return new Uint8Array(await sharp(pixels, { raw: { width, height, channels: 4 } }).png().toBuffer());
}

describe("silhouette agreement", () => {
  it("ignores where the piece sits and how large it is", async () => {
    const small = await cutout(400, 400, [[50, 40, 100, 140]]);
    const large = await cutout(400, 400, [[150, 60, 200, 280]]);
    expect(await silhouetteAgreement(small, large)).toBeGreaterThan(0.95);
  });

  it("tolerates a little reshaping, such as straightened sleeves", async () => {
    const hung = await cutout(400, 400, [[100, 60, 160, 240], [70, 80, 30, 200], [260, 80, 30, 200]]);
    const flat = await cutout(400, 400, [[100, 60, 160, 240], [76, 80, 24, 210], [260, 80, 24, 210]]);
    expect(await silhouetteAgreement(hung, flat)).toBeGreaterThan(SILHOUETTE_MIN_AGREEMENT);
  });

  it("notices a long panel that went missing", async () => {
    // A jacket with a long panel hanging below one side, and the same jacket without it.
    const photographed = await cutout(500, 500, [[150, 40, 200, 220], [150, 260, 80, 200]]);
    const redrawn = await cutout(500, 500, [[150, 40, 200, 220]]);
    expect(await silhouetteAgreement(photographed, redrawn)).toBeLessThan(SILHOUETTE_MIN_AGREEMENT);
  });

  it("scores an empty cutout as no agreement", async () => {
    expect(await silhouetteAgreement(await cutout(50, 50, []), await cutout(50, 50, [[5, 5, 20, 20]]))).toBe(0);
  });
});
