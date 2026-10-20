// Builds a garment as a photo relief from its cutout (ADR 0019, 0025): the front and back photos
// become two shells joined at the cutout's outline, so every surface the viewer can reach is the
// photo itself. Ported from the offline builder (electronic-wardrobe-assets/scripts/build_relief.py)
// so a member's garment gets its 3D shape in the browser, from files already stored for it.
//
// Each shell's height off the middle plane is
//   bulge(d) — a rounded thickness that grows from 0 at the outline to `thickness` within
//              `rounding`, d being the distance to the outline, so the edge closes like stuffed cloth;
//   detail   — the AI depth map (when there is one) with its overall tilt removed, faded in from the
//              outline, so folds, sleeves and pleats stand out.
// Both shells use the front photo's outline, so they meet exactly; the back photo is mirrored and
// fitted onto it by its bounding box.

// One channel of an image, row by row from the top-left, 0–255.
export interface Plane {
  readonly width: number;
  readonly height: number;
  readonly data: ArrayLike<number>;
}

export interface ReliefSide {
  // Cutout opacity: above half is garment.
  readonly alpha: Plane;
  // Relative depth (brighter is nearer), framed like the photo; any size.
  readonly depth?: Plane;
}

// Shares of the garment's height.
export interface ReliefShape {
  readonly thickness: number; // half thickness in the middle
  readonly rounding: number; // distance from the outline over which it reaches that thickness
  readonly fold: number; // how deep the depth map's folds are drawn
}

export interface ReliefMesh {
  // x right, y up from 0 at the hem to 1 at the top, z toward the viewer (front shell).
  readonly positions: Float32Array;
  // Front shell UVs read the front photo, back shell UVs the back photo (or the front one).
  readonly uvs: Float32Array;
  readonly indices: Uint32Array;
  // Indices [0, frontCount) are the front shell; the rest the back shell.
  readonly frontCount: number;
  // Width over height of the garment.
  readonly aspect: number;
}

export const RELIEF_ROWS = 150;
const KEEP = 0.3; // share of the rounded thickness a fold can never sink below
const FOLD_SOFTEN = 2; // rounds of neighbour averaging on the fold depth
const OUTLINE_SOFTEN = 8;
const RELAX_BAND = 4;
const RELAX_ROUNDS = 8;

interface Box {
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
}

// Clears islands of the grid mask much smaller than the largest part: a hook tip or a mark that
// survived the cutout would otherwise float above the piece as a dot. A pair of shoes keeps both.
const MIN_PART_SHARE = 0.05;
export function keepMainParts(mask: Uint8Array, rows: number, cols: number): void {
  const label = new Int32Array(mask.length);
  const sizes = [0];
  const stack: number[] = [];
  for (let start = 0; start < mask.length; start += 1) {
    if (!mask[start] || label[start]) continue;
    const id = sizes.length;
    let size = 0;
    label[start] = id;
    stack.push(start);
    while (stack.length > 0) {
      const i = stack.pop() as number;
      size += 1;
      const r = Math.floor(i / cols);
      const c = i - r * cols;
      for (const j of [c > 0 ? i - 1 : -1, c < cols - 1 ? i + 1 : -1, r > 0 ? i - cols : -1, r < rows - 1 ? i + cols : -1]) {
        if (j >= 0 && mask[j] && !label[j]) {
          label[j] = id;
          stack.push(j);
        }
      }
    }
    sizes.push(size);
  }
  const largest = Math.max(...sizes);
  for (let i = 0; i < mask.length; i += 1) {
    if (mask[i] && sizes[label[i]] < largest * MIN_PART_SHARE) mask[i] = 0;
  }
}

function opaqueBox(alpha: Plane): Box | null {
  let x0 = alpha.width;
  let y0 = alpha.height;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < alpha.height; y += 1) {
    for (let x = 0; x < alpha.width; x += 1) {
      if (alpha.data[y * alpha.width + x] <= 127) continue;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  }
  return x1 < 0 ? null : { x0, y0, x1, y1 };
}

// Bilinear lookup in pixel coordinates, clamped to the image.
function sample(plane: Plane, x: number, y: number): number {
  const cx = Math.min(Math.max(x, 0), plane.width - 1.001);
  const cy = Math.min(Math.max(y, 0), plane.height - 1.001);
  const x0 = Math.floor(cx);
  const y0 = Math.floor(cy);
  const fx = cx - x0;
  const fy = cy - y0;
  const at = (px: number, py: number) => plane.data[py * plane.width + px];
  return at(x0, y0) * (1 - fx) * (1 - fy) + at(x0 + 1, y0) * fx * (1 - fy)
    + at(x0, y0 + 1) * (1 - fx) * fy + at(x0 + 1, y0 + 1) * fx * fy;
}

// Chamfer distance (in cells) from each inside cell to the nearest outside cell, minus one, so
// the outermost ring of cells is 0 and both shells meet there.
export function distanceToOutline(mask: Uint8Array, rows: number, cols: number): Float64Array {
  const d = new Float64Array(rows * cols);
  for (let i = 0; i < d.length; i += 1) d[i] = mask[i] ? 1e9 : 0;
  const diag = Math.SQRT2;
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const i = r * cols + c;
      if (d[i] === 0) continue;
      let best = d[i];
      if (r > 0) best = Math.min(best, d[i - cols] + 1);
      if (c > 0) best = Math.min(best, d[i - 1] + 1);
      if (r > 0 && c > 0) best = Math.min(best, d[i - cols - 1] + diag);
      if (r > 0 && c < cols - 1) best = Math.min(best, d[i - cols + 1] + diag);
      d[i] = best;
    }
  }
  for (let r = rows - 1; r >= 0; r -= 1) {
    for (let c = cols - 1; c >= 0; c -= 1) {
      const i = r * cols + c;
      if (d[i] === 0) continue;
      let best = d[i];
      if (r < rows - 1) best = Math.min(best, d[i + cols] + 1);
      if (c < cols - 1) best = Math.min(best, d[i + 1] + 1);
      if (r < rows - 1 && c < cols - 1) best = Math.min(best, d[i + cols + 1] + diag);
      if (r < rows - 1 && c > 0) best = Math.min(best, d[i + cols - 1] + diag);
      d[i] = best;
    }
  }
  for (let i = 0; i < d.length; i += 1) d[i] = mask[i] ? d[i] - 1 : 0;
  return d;
}

// Mean of the 8 neighbours whose weight is set; `has` reports whether a cell had any.
function neighbourMean(field: Float64Array, weight: Uint8Array, rows: number, cols: number) {
  const mean = new Float64Array(field);
  const has = new Uint8Array(field.length);
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      let total = 0;
      let count = 0;
      for (let dr = -1; dr <= 1; dr += 1) {
        for (let dc = -1; dc <= 1; dc += 1) {
          if (!dr && !dc) continue;
          const rr = r + dr;
          const cc = c + dc;
          if (rr < 0 || cc < 0 || rr >= rows || cc >= cols) continue;
          const j = rr * cols + cc;
          if (!weight[j]) continue;
          total += field[j];
          count += 1;
        }
      }
      if (count > 0) {
        mean[r * cols + c] = total / count;
        has[r * cols + c] = 1;
      }
    }
  }
  return { mean, has };
}

// Average each inside cell with its 3 × 3 block (outline cells stay at 0), so the rounded edge
// rises smoothly instead of in the grid's steps.
function soften(field: Float64Array, mask: Uint8Array, rows: number, cols: number, rounds: number) {
  let f = new Float64Array(field);
  for (let round = 0; round < rounds; round += 1) {
    const next = new Float64Array(f);
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        const i = r * cols + c;
        if (!mask[i] || field[i] <= 0) continue;
        let total = 0;
        for (let dr = -1; dr <= 1; dr += 1) {
          for (let dc = -1; dc <= 1; dc += 1) {
            const rr = r + dr;
            const cc = c + dc;
            if (rr >= 0 && cc >= 0 && rr < rows && cc < cols) total += f[rr * cols + cc];
          }
        }
        next[i] = total / 9;
      }
    }
    f = next;
  }
  return f;
}

// Removes the best-fitting plane (the photo's overall slope is the camera, not the garment) and
// scales to unit spread, clipped to ±2.
function withoutTilt(values: Float64Array, xs: Float64Array, ys: Float64Array, mask: Uint8Array): Float64Array {
  // Normal equations for v ≈ a·x + b·y + c over the inside cells.
  let sxx = 0, sxy = 0, sx = 0, syy = 0, sy = 0, n = 0, sxv = 0, syv = 0, sv = 0;
  for (let i = 0; i < values.length; i += 1) {
    if (!mask[i]) continue;
    const x = xs[i];
    const y = ys[i];
    const v = values[i];
    sxx += x * x; sxy += x * y; sx += x; syy += y * y; sy += y; n += 1;
    sxv += x * v; syv += y * v; sv += v;
  }
  const flat = new Float64Array(values.length);
  if (n < 3) return flat;
  const m = [[sxx, sxy, sx], [sxy, syy, sy], [sx, sy, n]];
  const rhs = [sxv, syv, sv];
  const det = (a: number[][]) => a[0][0] * (a[1][1] * a[2][2] - a[1][2] * a[2][1])
    - a[0][1] * (a[1][0] * a[2][2] - a[1][2] * a[2][0])
    + a[0][2] * (a[1][0] * a[2][1] - a[1][1] * a[2][0]);
  const base = det(m);
  const coef = [0, 0, sv / n];
  if (Math.abs(base) > 1e-9) {
    for (let k = 0; k < 3; k += 1) {
      const swapped = m.map((row, r) => row.map((value, col) => (col === k ? rhs[r] : value)));
      coef[k] = det(swapped) / base;
    }
  }
  let sum = 0;
  let sumSq = 0;
  for (let i = 0; i < values.length; i += 1) {
    if (!mask[i]) continue;
    const residual = values[i] - (coef[0] * xs[i] + coef[1] * ys[i] + coef[2]);
    flat[i] = residual;
    sum += residual;
    sumSq += residual * residual;
  }
  const spread = Math.sqrt(Math.max(sumSq / n - (sum / n) ** 2, 0)) || 1;
  for (let i = 0; i < flat.length; i += 1) {
    flat[i] = mask[i] ? Math.min(2, Math.max(-2, flat[i] / spread)) : 0;
  }
  return flat;
}

export function buildReliefMesh(
  front: ReliefSide,
  back: ReliefSide | null,
  shape: ReliefShape,
  gridRows = RELIEF_ROWS,
): ReliefMesh {
  const box = opaqueBox(front.alpha);
  if (!box || box.y1 - box.y0 < 2 || box.x1 - box.x0 < 2) throw new Error("The cutout is empty");
  const backBox = back ? opaqueBox(back.alpha) : null;

  // Grid over the front cutout, with one outside ring so the outline is measured at its edge.
  const step = (box.y1 - box.y0) / (gridRows - 1);
  const innerCols = Math.floor((box.x1 - box.x0) / step) + 1;
  const rows = gridRows + 2;
  const cols = innerCols + 2;
  const count = rows * cols;
  const gx = new Float64Array(count);
  const gy = new Float64Array(count);
  const mask = new Uint8Array(count);
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const i = r * cols + c;
      const ir = Math.min(Math.max(r - 1, 0), gridRows - 1);
      const ic = Math.min(Math.max(c - 1, 0), innerCols - 1);
      gx[i] = box.x0 + ic * step;
      gy[i] = box.y0 + ir * step;
      const inner = r > 0 && c > 0 && r < rows - 1 && c < cols - 1;
      mask[i] = inner && sample(front.alpha, gx[i], gy[i]) > 127.5 ? 1 : 0;
    }
  }

  keepMainParts(mask, rows, cols);

  const height = gridRows; // garment height in cells: shape values are shares of it
  const dist = distanceToOutline(mask, rows, cols);
  const softened = soften(dist, mask, rows, cols, OUTLINE_SOFTEN);
  const bulge = new Float64Array(count);
  const fade = new Float64Array(count);
  for (let i = 0; i < count; i += 1) {
    const t = Math.min(1, Math.max(0, softened[i] / (shape.rounding * height)));
    bulge[i] = shape.thickness * height * Math.sqrt(1 - (1 - t) ** 2);
    fade[i] = t * t * (3 - 2 * t);
  }

  // Relax the grid where it meets the outline in steps: outline cells along the outline, cells
  // within the band among all their neighbours. Both shells share these positions.
  let px = new Float64Array(count);
  let pz = new Float64Array(count);
  for (let i = 0; i < count; i += 1) {
    px[i] = (gx[i] - box.x0) / step;
    pz[i] = (box.y1 - gy[i]) / step;
  }
  const rim = new Uint8Array(count);
  const near = new Uint8Array(count);
  for (let i = 0; i < count; i += 1) {
    rim[i] = mask[i] && dist[i] === 0 ? 1 : 0;
    near[i] = mask[i] && dist[i] > 0 && dist[i] <= RELAX_BAND ? 1 : 0;
  }
  for (let round = 0; round < RELAX_ROUNDS; round += 1) {
    const rx = neighbourMean(px, rim, rows, cols);
    const rz = neighbourMean(pz, rim, rows, cols);
    const ax = neighbourMean(px, mask, rows, cols);
    const az = neighbourMean(pz, mask, rows, cols);
    const nx = new Float64Array(px);
    const nz = new Float64Array(pz);
    for (let i = 0; i < count; i += 1) {
      if (rim[i] && rx.has[i]) {
        nx[i] = (px[i] + rx.mean[i]) / 2;
        nz[i] = (pz[i] + rz.mean[i]) / 2;
      } else if (near[i]) {
        nx[i] = (px[i] + ax.mean[i]) / 2;
        nz[i] = (pz[i] + az.mean[i]) / 2;
      }
    }
    px = nx;
    pz = nz;
  }
  // Where the vertices really are, in front-photo pixels.
  for (let i = 0; i < count; i += 1) {
    gx[i] = box.x0 + px[i] * step;
    gy[i] = box.y1 - pz[i] * step;
  }

  // The back photo is seen from behind: mirror it and fit its box onto the front's.
  const bx = new Float64Array(count);
  const by = new Float64Array(count);
  for (let i = 0; i < count; i += 1) {
    if (backBox) {
      const across = 1 - (gx[i] - box.x0) / Math.max(box.x1 - box.x0, 1);
      const down = (gy[i] - box.y0) / Math.max(box.y1 - box.y0, 1);
      bx[i] = backBox.x0 + across * (backBox.x1 - backBox.x0);
      by[i] = backBox.y0 + down * (backBox.y1 - backBox.y0);
    } else {
      bx[i] = gx[i];
      by[i] = gy[i];
    }
  }

  function folds(side: ReliefSide, xs: Float64Array, ys: Float64Array, photo: Plane): Float64Array {
    if (!side.depth) return new Float64Array(count);
    const depth = side.depth;
    const sx = depth.width / photo.width;
    const sy = depth.height / photo.height;
    const raw = new Float64Array(count);
    for (let i = 0; i < count; i += 1) if (mask[i]) raw[i] = sample(depth, xs[i] * sx, ys[i] * sy);
    let values = withoutTilt(raw, xs, ys, mask);
    // Soften cliffs in the depth map (a sleeve lying over the body) so they slope, not step.
    for (let round = 0; round < FOLD_SOFTEN; round += 1) {
      const { mean } = neighbourMean(values, mask, rows, cols);
      const next = new Float64Array(count);
      for (let i = 0; i < count; i += 1) next[i] = (values[i] + mean[i]) / 2;
      values = next;
    }
    return values;
  }

  // Folds may sink into the thickness but never through it, so the shells never cross.
  const frontFolds = folds(front, gx, gy, front.alpha);
  const backFolds = back && backBox ? folds(back, bx, by, back.alpha) : frontFolds;
  const offset = (detail: Float64Array, i: number) =>
    Math.max(bulge[i] + shape.fold * height * detail[i] * fade[i], KEEP * bulge[i]);

  const backPhoto = back && backBox ? back.alpha : front.alpha;
  const scale = 1 / (gridRows - 1);
  const centre = (box.x1 - box.x0) / step / 2;
  const vertexOf = new Int32Array(count).fill(-1);
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  let frontCount = 0;

  for (const side of ["front", "back"] as const) {
    vertexOf.fill(-1);
    const detail = side === "front" ? frontFolds : backFolds;
    const sign = side === "front" ? 1 : -1;
    const photo = side === "front" ? front.alpha : backPhoto;
    const ux = side === "front" ? gx : bx;
    const uy = side === "front" ? gy : by;
    for (let i = 0; i < count; i += 1) {
      if (!mask[i]) continue;
      vertexOf[i] = positions.length / 3;
      positions.push((px[i] - centre) * scale, pz[i] * scale, sign * offset(detail, i) * scale);
      uvs.push(ux[i] / photo.width, 1 - uy[i] / photo.height);
    }
    for (let r = 0; r < rows - 1; r += 1) {
      for (let c = 0; c < cols - 1; c += 1) {
        // Counter-clockwise seen from the front: down, right, up.
        const quad = [r * cols + c, (r + 1) * cols + c, (r + 1) * cols + c + 1, r * cols + c + 1]
          .map((i) => vertexOf[i])
          .filter((v) => v >= 0);
        // A cell with three corners inside is where the outline runs diagonally: fill it with a
        // triangle, or the edge is left with a notch.
        if (quad.length < 3) continue;
        if (side === "back") quad.reverse();
        indices.push(quad[0], quad[1], quad[2]);
        if (quad.length === 4) indices.push(quad[0], quad[2], quad[3]);
      }
    }
    if (side === "front") frontCount = indices.length;
  }

  return {
    positions: new Float32Array(positions),
    uvs: new Float32Array(uvs),
    indices: new Uint32Array(indices),
    frontCount,
    aspect: (box.x1 - box.x0) / Math.max(box.y1 - box.y0, 1),
  };
}

// Spreads a cutout's edge colours into its transparent margin, so faces at the outline pick up
// fabric instead of background. The outermost `inset` pixels (the cutout's dark fringe) are dropped
// first and refilled from the fabric inside. Returns opaque RGBA.
export function bleedCutout(rgba: Uint8ClampedArray, width: number, height: number, inset: number, rounds: number) {
  const n = width * height;
  let filled = new Uint8Array(n);
  for (let i = 0; i < n; i += 1) filled[i] = rgba[i * 4 + 3] > 127 ? 1 : 0;
  for (let k = 0; k < inset; k += 1) {
    const next = new Uint8Array(n);
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const i = y * width + x;
        next[i] = filled[i] && x > 0 && y > 0 && x < width - 1 && y < height - 1
          && filled[i - 1] && filled[i + 1] && filled[i - width] && filled[i + width] ? 1 : 0;
      }
    }
    filled = next;
  }
  const out = new Uint8ClampedArray(rgba);
  for (let k = 0; k < rounds; k += 1) {
    const grow: number[] = [];
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const i = y * width + x;
        if (filled[i]) continue;
        let r = 0, g = 0, b = 0, c = 0;
        for (const j of [x > 0 ? i - 1 : -1, x < width - 1 ? i + 1 : -1, y > 0 ? i - width : -1, y < height - 1 ? i + width : -1]) {
          if (j < 0 || !filled[j]) continue;
          r += out[j * 4]; g += out[j * 4 + 1]; b += out[j * 4 + 2]; c += 1;
        }
        if (c === 0) continue;
        out[i * 4] = r / c; out[i * 4 + 1] = g / c; out[i * 4 + 2] = b / c;
        grow.push(i);
      }
    }
    if (grow.length === 0) break;
    for (const i of grow) filled[i] = 1;
  }
  for (let i = 0; i < n; i += 1) out[i * 4 + 3] = 255;
  return out;
}
