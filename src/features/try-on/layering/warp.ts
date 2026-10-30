import { roundHalfEven, type Mask } from "@/features/try-on/layering/raster";

export type Point = readonly [number, number];
export type Triangle = readonly [number, number, number];

// Where each pixel of a warped layer reads from: the source pixel's index (y * width + x), or -1
// where the layer is empty.
export interface Warped {
  readonly width: number;
  readonly height: number;
  readonly from: Int32Array;
}

// Piecewise-affine: each target pixel is placed in its nearest triangle (barycentric, so a little
// outside the mesh extrapolates) and reads the source there; the outline is the source's, carried.
// A port of real_experiment.py's warp_mesh.
export function warpMesh(source: Mask, src: readonly Point[], dst: readonly Point[], tris: readonly Triangle[], reach = 0.6): Warped {
  const { width, height } = source;
  const from = new Int32Array(width * height).fill(-1);
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const [x, y] of dst) {
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
  }
  const x0 = Math.trunc(Math.max(minX - 60, 0));
  const y0 = Math.trunc(Math.max(minY - 60, 0));
  const x1 = Math.trunc(Math.min(maxX + 60, width - 1));
  const y1 = Math.trunc(Math.min(maxY + 60, height - 1));
  // Each triangle's inverse, once.
  const inverses = tris.map(([a, b, c]) => {
    const t00 = dst[b][0] - dst[a][0];
    const t01 = dst[c][0] - dst[a][0];
    const t10 = dst[b][1] - dst[a][1];
    const t11 = dst[c][1] - dst[a][1];
    const det = t00 * t11 - t01 * t10;
    if (Math.abs(det) < 1e-6) return null;
    return [t11 / det, -t01 / det, -t10 / det, t00 / det] as const;
  });
  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      let best = -Infinity;
      let mx = 0;
      let my = 0;
      tris.forEach(([a, b, c], k) => {
        const inv = inverses[k];
        if (!inv) return;
        const px = x - dst[a][0];
        const py = y - dst[a][1];
        const l1 = inv[0] * px + inv[1] * py;
        const l2 = inv[2] * px + inv[3] * py;
        const l0 = 1 - l1 - l2;
        const score = Math.min(l0, l1, l2);
        if (score > best) {
          best = score;
          mx = l0 * src[a][0] + l1 * src[b][0] + l2 * src[c][0];
          my = l0 * src[a][1] + l1 * src[b][1] + l2 * src[c][1];
        }
      });
      if (best <= -reach) continue;
      const sx = Math.min(Math.max(roundHalfEven(mx), 0), width - 1);
      const sy = Math.min(Math.max(roundHalfEven(my), 0), height - 1);
      if (source.data[sy * width + sx]) from[y * width + x] = sy * width + sx;
    }
  }
  return { width, height, from };
}

// The warped layer's outline.
export function warpedMask(warped: Warped): Mask {
  const data = new Uint8Array(warped.from.length);
  for (let i = 0; i < data.length; i += 1) data[i] = warped.from[i] >= 0 ? 1 : 0;
  return { width: warped.width, height: warped.height, data };
}

// Several warped pieces of one layer, later ones over earlier ones.
export function stackWarped(parts: readonly Warped[]): Warped {
  const [first] = parts;
  const from = new Int32Array(first.from.length).fill(-1);
  for (const part of parts) {
    for (let i = 0; i < from.length; i += 1) if (part.from[i] >= 0) from[i] = part.from[i];
  }
  return { width: first.width, height: first.height, from };
}
