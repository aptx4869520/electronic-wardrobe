import { describe, expect, it } from "vitest";

import { MANNEQUIN, mannequinMasks } from "@/features/try-on/layering/mannequin";
import { extents, rowRange, type Mask } from "@/features/try-on/layering/raster";
import { placeSkirt, waistRow } from "@/features/try-on/layering/skirt";
import { warpedMask } from "@/features/try-on/layering/warp";

// A hung A-line skirt's cut-out, drawn: its band 260 px across at the top, flaring to 420 at the hem.
function aLineSkirt(): Mask {
  const width = 768;
  const height = 1024;
  const data = new Uint8Array(width * height);
  const [top, bottom] = [150, 850];
  for (let y = top; y <= bottom; y += 1) {
    const share = (y - top) / (bottom - top);
    const half = 130 + share * 80;
    for (let x = Math.round(384 - half); x <= Math.round(384 + half); x += 1) data[y * width + x] = 1;
  }
  return { width, height, data };
}

describe("a skirt laid on the mannequin", () => {
  it("sits at the mannequin's waist, hangs its length and covers the hips", async () => {
    const { body, arms } = await mannequinMasks(MANNEQUIN);
    const need: Mask = { ...body, data: body.data.map((v, i) => (v && !arms.data[i] ? 1 : 0)) };
    const waistY = waistRow(need, MANNEQUIN);
    // The natural waist is between the shoulders and the crotch.
    expect(waistY).toBeGreaterThan(MANNEQUIN.shoulderY);
    expect(waistY).toBeLessThan(MANNEQUIN.crotchY);

    const placed = warpedMask(await placeSkirt(aLineSkirt(), { waist: 68, total: 70 }));
    const [first, last] = rowRange(placed);
    expect(Math.abs(first - waistY)).toBeLessThanOrEqual(3);
    const expectedHem = Math.min(waistY + 70 * MANNEQUIN.pxPerCm, MANNEQUIN.hemLimitY);
    expect(Math.abs(last - expectedHem)).toBeLessThanOrEqual(6);
    // From a little below the waist to the crotch, no part of the body shows beside it.
    for (let y = waistY + 10; y < MANNEQUIN.crotchY; y += 5) {
      const skirt = extents(placed, y);
      const hips = extents(need, y);
      expect(skirt).not.toBeNull();
      if (hips && skirt) {
        expect(skirt[0]).toBeLessThanOrEqual(hips[0]);
        expect(skirt[1]).toBeGreaterThanOrEqual(hips[1]);
      }
    }
  });

  it("flares to the hem width it is given", async () => {
    const plain = warpedMask(await placeSkirt(aLineSkirt(), { waist: 68, total: 70 }));
    const flared = warpedMask(await placeSkirt(aLineSkirt(), { waist: 68, total: 70, hem: 70 }));
    const hemWidth = (mask: Mask) => {
      const [, last] = rowRange(mask);
      const row = extents(mask, last - 4)!;
      return row[1] - row[0];
    };
    expect(hemWidth(flared)).toBeGreaterThan(hemWidth(plain) * 1.15);
  });
});
