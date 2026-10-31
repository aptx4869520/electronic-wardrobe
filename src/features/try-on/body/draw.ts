// The mannequin drawn from its mesh (ADR 0054): a port of electronic-wardrobe-assets'
// anny_mannequin.py `draw` (orthographic, front or back, satin finish, soft ambient occlusion, the light
// grey studio floor), so the server and the browser draw what the Python reference draws. Returns the
// picture `ss` times the final size; making it smaller is the caller's (sharp's Lanczos on the server,
// as PIL's; a plain average in the browser's live preview).

export interface DrawOptions {
  // The final frame, and px per metre in it; the floor (floorZ, metres) is drawn at soleY.
  readonly width: number;
  readonly height: number;
  readonly pxPerMetre: number;
  readonly soleY: number;
  readonly floorZ: number;
  readonly ss: number;
  // Turned round about the vertical axis: x and depth flip.
  readonly back?: boolean;
  // A plain grey instead of the studio floor (the classic try-on's).
  readonly backdrop?: number | null;
  // Only which face shows where (no light): for outlines.
  readonly facesOnly?: boolean;
}

export interface Drawn {
  readonly width: number;
  readonly height: number;
  // Grey, 0-255 (whole numbers, as the reference's uint8), or null when only faces were asked for.
  readonly grey: Uint8Array | null;
  // Which face shows at each pixel, -1 for none.
  readonly face: Int32Array;
}

const KEY = normalise([-0.3, -0.8, 0.52]);
const FILL = normalise([0.55, -0.75, 0.15]);
const HALF = normalise([KEY[0], KEY[1] - 1, KEY[2]]);

function normalise(v: readonly number[]): [number, number, number] {
  const n = Math.hypot(v[0], v[1], v[2]);
  return [v[0] / n, v[1] / n, v[2] / n];
}

// `vertices`: metres, x across, y depth (smaller nearer the camera), z up; `faces`: index triples.
export function drawMesh(vertices: ArrayLike<number>, faces: ArrayLike<number>, options: DrawOptions): Drawn {
  const { ss } = options;
  const w = options.width * ss;
  const h = options.height * ss;
  const s = options.pxPerMetre * ss;
  const n = Math.floor(vertices.length / 3);
  const flip = options.back ? -1 : 1;
  const xs = new Float64Array(n);
  const ys = new Float64Array(n);
  const depth = new Float64Array(n);
  for (let i = 0; i < n; i += 1) {
    xs[i] = w / 2 + flip * vertices[i * 3] * s;
    ys[i] = options.soleY * ss - (vertices[i * 3 + 2] - options.floorZ) * s;
    depth[i] = flip * vertices[i * 3 + 1];
  }
  // Vertex normals, area-weighted (turned with the body when seen from behind).
  const vn = new Float64Array(n * 3);
  const faceCount = Math.floor(faces.length / 3);
  if (!options.facesOnly) {
    for (let f = 0; f < faceCount; f += 1) {
      const [i, j, k] = [faces[f * 3], faces[f * 3 + 1], faces[f * 3 + 2]];
      const p = (v: number, c: number) => (c === 2 ? vertices[v * 3 + 2] : flip * vertices[v * 3 + c]);
      const ab = [p(j, 0) - p(i, 0), p(j, 1) - p(i, 1), p(j, 2) - p(i, 2)];
      const ac = [p(k, 0) - p(i, 0), p(k, 1) - p(i, 1), p(k, 2) - p(i, 2)];
      const cx = ab[1] * ac[2] - ab[2] * ac[1];
      const cy = ab[2] * ac[0] - ab[0] * ac[2];
      const cz = ab[0] * ac[1] - ab[1] * ac[0];
      for (const v of [i, j, k]) {
        vn[v * 3] += cx;
        vn[v * 3 + 1] += cy;
        vn[v * 3 + 2] += cz;
      }
    }
    for (let v = 0; v < n; v += 1) {
      const len = Math.max(Math.hypot(vn[v * 3], vn[v * 3 + 1], vn[v * 3 + 2]), 1e-12);
      vn[v * 3] /= len;
      vn[v * 3 + 1] /= len;
      vn[v * 3 + 2] /= len;
    }
  }

  const zbuf = new Float64Array(w * h).fill(Infinity);
  const face = new Int32Array(w * h).fill(-1);
  const nbuf = options.facesOnly ? null : new Float32Array(w * h * 3);
  for (let f = 0; f < faceCount; f += 1) {
    const [i, j, k] = [faces[f * 3], faces[f * 3 + 1], faces[f * 3 + 2]];
    const [x0, y0, x1, y1, x2, y2] = [xs[i], ys[i], xs[j], ys[j], xs[k], ys[k]];
    const minx = Math.max(Math.floor(Math.min(x0, x1, x2)), 0);
    const maxx = Math.min(Math.ceil(Math.max(x0, x1, x2)), w - 1);
    const miny = Math.max(Math.floor(Math.min(y0, y1, y2)), 0);
    const maxy = Math.min(Math.ceil(Math.max(y0, y1, y2)), h - 1);
    if (minx > maxx || miny > maxy) continue;
    const det = (y1 - y2) * (x0 - x2) + (x2 - x1) * (y0 - y2);
    if (Math.abs(det) < 1e-12) continue;
    for (let y = miny; y <= maxy; y += 1) {
      const py = y + 0.5;
      for (let x = minx; x <= maxx; x += 1) {
        const px = x + 0.5;
        const l0 = ((y1 - y2) * (px - x2) + (x2 - x1) * (py - y2)) / det;
        const l1 = ((y2 - y0) * (px - x2) + (x0 - x2) * (py - y2)) / det;
        const l2 = 1 - l0 - l1;
        if (l0 < 0 || l1 < 0 || l2 < 0) continue;
        const d = l0 * depth[i] + l1 * depth[j] + l2 * depth[k];
        const p = y * w + x;
        if (!(d < zbuf[p])) continue;
        zbuf[p] = d;
        face[p] = f;
        if (nbuf) {
          for (let c = 0; c < 3; c += 1) nbuf[p * 3 + c] = l0 * vn[i * 3 + c] + l1 * vn[j * 3 + c] + l2 * vn[k * 3 + c];
        }
      }
    }
  }
  if (!nbuf) return { width: w, height: h, grey: null, face };

  // Ambient occlusion from the depth buffer: a spot set back from what is around it is darker (between
  // the arm and the body, under the chin, between the legs). Off the frame counts as nothing there.
  const occl = new Float32Array(w * h);
  const shifts: [number, number][] = [[0, 1], [1, 0], [0, -1], [-1, 0], [1, 1], [-1, 1], [1, -1], [-1, -1]];
  const passes = [4 * ss, 9 * ss].flatMap((r) => shifts.map(([dy, dx]) => [dy * r, dx * r] as const));
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const p = y * w + x;
      const z = zbuf[p];
      if (z === Infinity) continue;
      let sum = 0;
      for (const [dy, dx] of passes) {
        const sy = y - dy;
        const sx = x - dx;
        if (sy < 0 || sy >= h || sx < 0 || sx >= w) continue;
        const other = zbuf[sy * w + sx];
        if (other === Infinity) continue;
        sum += Math.min(Math.max((z - other) / 0.03, 0), 1);
      }
      occl[p] = sum / passes.length;
    }
  }

  // The ground: light grey, a little lighter in the middle, a soft contact shadow under the feet.
  const sole = Math.trunc(options.soleY * ss);
  let fx0 = Infinity;
  let fx1 = -Infinity;
  for (let y = Math.max(sole - 10 * ss, 0); y < Math.min(sole, h); y += 1) {
    for (let x = 0; x < w; x += 1) {
      if (zbuf[y * w + x] === Infinity) continue;
      fx0 = Math.min(fx0, x);
      fx1 = Math.max(fx1, x);
    }
  }
  const feet = fx1 >= fx0;
  const cx = (fx0 + fx1) / 2;
  const halfFeet = (fx1 - fx0) / 2 + 30 * ss;
  const grey = new Uint8Array(w * h);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const p = y * w + x;
      let value: number;
      if (zbuf[p] !== Infinity) {
        let nx = nbuf[p * 3];
        let ny = nbuf[p * 3 + 1];
        let nz = nbuf[p * 3 + 2];
        const len = Math.max(Math.hypot(nx, ny, nz), 1e-12);
        nx /= len;
        ny /= len;
        nz /= len;
        const sky = Math.min(Math.max(0.5 + 0.5 * nz, 0), 1);
        const dot = (l: readonly number[]) => Math.min(Math.max(nx * l[0] + ny * l[1] + nz * l[2], 0), 1);
        const lam = 0.55 * dot(KEY) + 0.18 * dot(FILL) + 0.27 * sky;
        const spec = dot(HALF) ** 28;
        value = (186 + 62 * lam + 16 * spec) * (1 - 0.2 * occl[p]);
        value = Math.min(Math.max(value, 0), 248);
      } else if (options.backdrop !== undefined && options.backdrop !== null) {
        value = options.backdrop;
      } else {
        const r = Math.hypot((x - w / 2) / (w / 2), (y - h * 0.45) / (h / 2));
        value = 221 - 10 * Math.min(r, 1.4) ** 2;
        if (feet) value -= 22 * Math.exp(-(((x - cx) / halfFeet) ** 2) * 2 - ((y - options.soleY * ss) / (14 * ss)) ** 2);
      }
      grey[p] = Math.trunc(value);
    }
  }
  return { width: w, height: h, grey, face };
}

// Where a part shows at the final size: in more than half of each pixel's samples.
export function partMask(drawn: Drawn, ss: number, shows: (face: number) => boolean): Uint8Array {
  const width = drawn.width / ss;
  const height = drawn.height / ss;
  const out = new Uint8Array(width * height);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      let count = 0;
      for (let dy = 0; dy < ss; dy += 1) {
        for (let dx = 0; dx < ss; dx += 1) {
          const f = drawn.face[(y * ss + dy) * drawn.width + x * ss + dx];
          if (f >= 0 && shows(f)) count += 1;
        }
      }
      if (count / (ss * ss) > 0.5) out[y * width + x] = 1;
    }
  }
  return out;
}

// The body's outline at the final size, as the reference makes it from twice the size (PIL's bilinear
// reduction, weights 1 3 3 1 across each pair, then over half).
export function outlineMask(drawn: Drawn, ss: number): Uint8Array {
  if (ss !== 2) return partMask(drawn, ss, () => true);
  const width = drawn.width / 2;
  const height = drawn.height / 2;
  const cover = (x: number, y: number) =>
    x >= 0 && y >= 0 && x < drawn.width && y < drawn.height && drawn.face[y * drawn.width + x] >= 0 ? 1 : 0;
  const weights = [1, 3, 3, 1];
  const out = new Uint8Array(width * height);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      let sum = 0;
      let total = 0;
      for (let j = 0; j < 4; j += 1) {
        const sy = 2 * y - 1 + j;
        if (sy < 0 || sy >= drawn.height) continue;
        for (let i = 0; i < 4; i += 1) {
          const sx = 2 * x - 1 + i;
          if (sx < 0 || sx >= drawn.width) continue;
          sum += weights[j] * weights[i] * cover(sx, sy);
          total += weights[j] * weights[i];
        }
      }
      if (Math.round((sum / total) * 255) > 127) out[y * width + x] = 1;
    }
  }
  return out;
}

// A plain average of each ss x ss block: the browser's live preview.
export function averageDown(drawn: Drawn, ss: number): Uint8ClampedArray {
  const width = drawn.width / ss;
  const height = drawn.height / ss;
  const out = new Uint8ClampedArray(width * height);
  const grey = drawn.grey ?? new Uint8Array(drawn.width * drawn.height);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      let sum = 0;
      for (let dy = 0; dy < ss; dy += 1) for (let dx = 0; dx < ss; dx += 1) sum += grey[(y * ss + dy) * drawn.width + x * ss + dx];
      out[y * width + x] = sum / (ss * ss);
    }
  }
  return out;
}
