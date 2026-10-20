import { describe, expect, it } from "vitest";
import { blendRepair, regionSize, touchUpRegion } from "@/lib/server/media/touch-up-region";

const W = 200;
const H = 200;

function rgba(boxes: readonly [number, number, number, number][]) {
  const out = new Uint8Array(W * H * 4);
  for (const [left, top, w, h] of boxes) {
    for (let y = top; y < top + h; y += 1) for (let x = left; x < left + w; x += 1) out[(y * W + x) * 4 + 3] = 255;
  }
  return out;
}

const at = (region: Uint8Array, x: number, y: number) => region[y * W + x];

describe("touch-up region (ADR 0040)", () => {
  it("finds clip notches at the top of a piece, not the gap between trouser legs", () => {
    // Waistband with two notches where clips held it, then two legs with a gap between them.
    const piece = rgba([[40, 20, 20, 20], [66, 20, 68, 20], [140, 20, 20, 20], [40, 26, 120, 34], [40, 60, 50, 120], [110, 60, 50, 120]]);
    const region = touchUpRegion(piece, null, W, H);
    expect(at(region, 63, 22)).toBe(1);
    expect(at(region, 137, 22)).toBe(1);
    expect(at(region, 100, 150)).toBe(0);
  });

  it("finds a hanger as what the garment mask leaves out", () => {
    const piece = rgba([[90, 10, 20, 30], [40, 40, 120, 140]]);
    const mask = new Uint8Array(W * H);
    for (let y = 40; y < 180; y += 1) for (let x = 40; x < 160; x += 1) mask[y * W + x] = 255;
    const region = touchUpRegion(piece, mask, W, H);
    expect(at(region, 100, 20)).toBe(1);
    expect(at(region, 100, 120)).toBe(0);
  });

  it("finds nothing on a clean piece", () => {
    const piece = rgba([[40, 40, 120, 140]]);
    const mask = new Uint8Array(W * H);
    for (let y = 40; y < 180; y += 1) for (let x = 40; x < 160; x += 1) mask[y * W + x] = 255;
    expect(regionSize(touchUpRegion(piece, mask, W, H))).toBe(0);
  });

  it("takes the repaint only inside the region", () => {
    const original = rgba([[40, 40, 120, 140]]);
    const repainted = new Uint8Array(original.length).fill(200);
    const region = new Uint8Array(W * H);
    for (let y = 40; y < 60; y += 1) for (let x = 90; x < 110; x += 1) region[y * W + x] = 1;
    const out = blendRepair(original, repainted, region, W, H);
    expect(out[(50 * W + 100) * 4]).toBe(200);
    expect(out[(150 * W + 100) * 4]).toBe(0);
    expect(out[(150 * W + 100) * 4 + 3]).toBe(255);
  });
});
