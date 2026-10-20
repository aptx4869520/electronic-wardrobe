import { describe, expect, it } from "vitest";
import { bleedCutout, buildReliefMesh, distanceToOutline, keepMainParts, type Plane } from "@/features/presentation-3d/relief/relief-geometry";

// A 60 × 100 cutout: an opaque 40 × 80 block with a 10 px transparent margin.
function block(): Plane {
  const width = 60;
  const height = 100;
  const data = new Uint8Array(width * height);
  for (let y = 10; y < 90; y += 1) for (let x = 10; x < 50; x += 1) data[y * width + x] = 255;
  return { width, height, data };
}

const SHAPE = { thickness: 0.08, rounding: 0.1, fold: 0.05 };

describe("photo relief", () => {
  it("measures the distance to the outline from the outermost inside ring", () => {
    const mask = new Uint8Array([
      0, 0, 0, 0, 0,
      0, 1, 1, 1, 0,
      0, 1, 1, 1, 0,
      0, 1, 1, 1, 0,
      0, 0, 0, 0, 0,
    ]);
    const d = distanceToOutline(mask, 5, 5);
    expect(d[6]).toBe(0);
    expect(d[12]).toBe(1);
    expect(d[0]).toBe(0);
  });

  it("builds a closed two-shell relief one unit tall, front toward the viewer", () => {
    const mesh = buildReliefMesh({ alpha: block() }, null, SHAPE, 40);
    const ys: number[] = [];
    const zs: number[] = [];
    for (let i = 0; i < mesh.positions.length; i += 3) {
      ys.push(mesh.positions[i + 1]);
      zs.push(mesh.positions[i + 2]);
    }
    expect(Math.min(...ys)).toBeCloseTo(0, 1);
    expect(Math.max(...ys)).toBeCloseTo(1, 1);
    expect(mesh.aspect).toBeCloseTo(39 / 79, 2);
    // The middle bulges toward the viewer on the front and away on the back, about the shape's
    // thickness; the rim of both shells sits on the middle plane.
    expect(Math.max(...zs)).toBeGreaterThan(0.05);
    expect(Math.min(...zs)).toBeLessThan(-0.05);
    expect(Math.min(...zs.map(Math.abs))).toBe(0);
    expect(mesh.frontCount).toBeGreaterThan(0);
    expect(mesh.indices.length - mesh.frontCount).toBe(mesh.frontCount);
    // UVs stay inside the photo.
    for (const uv of mesh.uvs) {
      expect(uv).toBeGreaterThanOrEqual(0);
      expect(uv).toBeLessThanOrEqual(1);
    }
  });

  it("adds folds from a depth map without letting the shells cross", () => {
    const alpha = block();
    const depth = new Uint8Array(alpha.width * alpha.height);
    // A ridge down the middle of the garment.
    for (let y = 0; y < alpha.height; y += 1) for (let x = 25; x < 35; x += 1) depth[y * alpha.width + x] = 255;
    const flat = buildReliefMesh({ alpha }, null, SHAPE, 40);
    const folded = buildReliefMesh({ alpha, depth: { ...alpha, data: depth } }, null, SHAPE, 40);
    const front = (mesh: typeof flat) => {
      const zs: number[] = [];
      for (let i = 2; i < mesh.positions.length / 2; i += 3) zs.push(mesh.positions[i]);
      return zs;
    };
    expect(front(folded)).not.toEqual(front(flat));
    expect(Math.min(...front(folded))).toBeGreaterThanOrEqual(0);
  });

  it("rejects an empty cutout", () => {
    expect(() => buildReliefMesh({ alpha: { width: 4, height: 4, data: new Uint8Array(16) } }, null, SHAPE)).toThrow();
  });

  it("drops the cutout's fringe and spreads the fabric colour outward", () => {
    const width = 7;
    const height = 1;
    const rgba = new Uint8ClampedArray(width * 4);
    // Transparent, dark fringe, fabric, fabric, fabric, dark fringe, transparent.
    const colours = [0, 20, 200, 200, 200, 20, 0];
    colours.forEach((value, x) => {
      rgba.set([value, value, value, x === 0 || x === 6 ? 0 : 255], x * 4);
    });
    // A one-row image has no inside pixels to erode by; check the spread on its own.
    const out = bleedCutout(rgba, width, height, 0, 3);
    expect(out[0]).toBe(20);
    expect(out[3]).toBe(255);
  });

  it("clears grid islands far smaller than the piece, keeping two similar parts", () => {
    const rows = 20;
    const cols = 20;
    const mask = new Uint8Array(rows * cols);
    const fill = (r0: number, c0: number, h: number, w: number) => {
      for (let r = r0; r < r0 + h; r += 1) for (let c = c0; c < c0 + w; c += 1) mask[r * cols + c] = 1;
    };
    fill(5, 2, 10, 6); // one shoe
    fill(5, 11, 10, 6); // the other
    fill(1, 9, 1, 1); // a dot above them
    keepMainParts(mask, rows, cols);
    expect(mask[1 * cols + 9]).toBe(0);
    expect(mask[8 * cols + 4]).toBe(1);
    expect(mask[8 * cols + 13]).toBe(1);
  });
});
