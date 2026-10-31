// The body sliders' model (ADR 0054, 0055): the mannequin's mesh as a base plus, for shoulders, waist and hips, a
// piecewise-linear displacement, exported by electronic-wardrobe-assets/scripts/body_basis.py (which
// this mirrors; its `check` writes the reference bodies the tests compare against). Height is a uniform
// scale of the 175 cm body. Runs in the browser (the live preview) and on the server alike.

export const BODY_SLIDERS = ["shoulders", "waist", "hips"] as const;
export type GirthSlider = (typeof BODY_SLIDERS)[number];

// A body in centimetres.
export interface BodySpec {
  readonly height: number;
  readonly shoulders: number;
  readonly waist: number;
  readonly hips: number;
}

interface ParamModel {
  readonly knots: readonly number[];
  // Per knot: the basis vectors' weights, and what is measured there (shoulders, waist, hips).
  readonly coeffs: readonly (readonly number[])[];
  readonly girths: readonly (readonly number[])[];
  readonly scale: number;
}

export interface BodyModel {
  readonly id: string;
  readonly heightCm: number;
  // Vertices from eggStart are the egg head's; the last two, from jointsStart, the shoulder joints.
  readonly eggStart: number;
  readonly jointsStart: number;
  readonly girths: readonly number[];
  // A shoulder width is the joints apart plus this (body_basis.py's SHOULDER_TAPE_CM); where along the
  // height the waist and hips are looked for.
  readonly shoulderTapeCm: number;
  readonly bands: Readonly<Record<"waist" | "hips", readonly [number, number]>>;
  readonly ranges: Readonly<Record<"height" | GirthSlider, readonly [number, number]>>;
  readonly params: Readonly<Record<GirthSlider, ParamModel>>;
  readonly base: Float32Array;
  readonly faces: Uint16Array;
  // Per face: 0 body, 1 arm, 2 the egg head.
  readonly labels: Uint8Array;
  readonly basis: Readonly<Record<GirthSlider, Int16Array>>;
}

export const FACE_BODY = 0;
export const FACE_ARM = 1;
export const FACE_HEAD = 2;

export function parseBodyModel(buffer: ArrayBuffer): BodyModel {
  const size = new DataView(buffer).getUint32(0, true);
  const header = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, size))) as Omit<BodyModel, "base" | "faces" | "labels" | "basis"> & {
    readonly arrays: Readonly<Record<string, { readonly type: string; readonly offset: number; readonly length: number }>>;
  };
  const start = 4 + size;
  const view = (name: string) => {
    const { type, offset, length } = header.arrays[name];
    const at = start + offset;
    if (type === "float32") return new Float32Array(buffer, at, length);
    if (type === "uint16") return new Uint16Array(buffer, at, length);
    if (type === "int16") return new Int16Array(buffer, at, length);
    if (type === "uint8") return new Uint8Array(buffer, at, length);
    throw new Error(`Unknown array type ${type}`);
  };
  return {
    ...header,
    base: view("base") as Float32Array,
    faces: view("faces") as Uint16Array,
    labels: view("labels") as Uint8Array,
    basis: {
      shoulders: view("basis-shoulders") as Int16Array,
      waist: view("basis-waist") as Int16Array,
      hips: view("basis-hips") as Int16Array,
    },
  };
}

// Piecewise-linear over the knots, held at the ends: the weight of each knot.
function bracket(knots: readonly number[], s: number): [number, number, number] {
  const x = Math.min(Math.max(s, knots[0]), knots[knots.length - 1]);
  let i = 0;
  while (i < knots.length - 2 && knots[i + 1] <= x) i += 1;
  return [i, i + 1, (x - knots[i]) / (knots[i + 1] - knots[i])];
}

function interpolate(knots: readonly number[], values: readonly (readonly number[])[], s: number): number[] {
  const [i, j, t] = bracket(knots, s);
  return values[i].map((value, k) => value * (1 - t) + values[j][k] * t);
}

// np.interp: x along the increasing `xs`, held at the ends.
function interpolateInverse(want: number, xs: readonly number[], ys: readonly number[]): number {
  if (want <= xs[0]) return ys[0];
  if (want >= xs[xs.length - 1]) return ys[ys.length - 1];
  let i = 0;
  while (xs[i + 1] < want) i += 1;
  return ys[i] + ((want - xs[i]) / (xs[i + 1] - xs[i])) * (ys[i + 1] - ys[i]);
}

export type AnnyParams = Record<GirthSlider, number>;

// The table's guess at Anny's parameters for a body: each slider's own girth at the body's height, less
// what the others add to it, turned back through its table; a few rounds, as they barely interact.
// Quick: what a slider being dragged shows (shapeBody corrects it once let go).
export function bodyParams(model: BodyModel, body: BodySpec): AnnyParams {
  return guess(model, body);
}

function guess(model: BodyModel, body: BodySpec): AnnyParams {
  const scale = body.height / model.heightCm;
  const s: AnnyParams = { shoulders: 0, waist: 0, hips: 0 };
  for (let round = 0; round < 6; round += 1) {
    BODY_SLIDERS.forEach((name, k) => {
      let others = 0;
      for (const other of BODY_SLIDERS) {
        if (other === name) continue;
        const p = model.params[other];
        others += interpolate(p.knots, p.girths, s[other])[k] - model.girths[k];
      }
      const p = model.params[name];
      s[name] = interpolateInverse(body[name] / scale - others, p.girths.map((g) => g[k]), p.knots);
    });
  }
  return s;
}

// The 175 cm body (metres, x across, y depth, z up) at Anny's parameters.
export function buildBody(model: BodyModel, s: AnnyParams): Float64Array {
  const x = Float64Array.from(model.base);
  for (const name of BODY_SLIDERS) {
    const p = model.params[name];
    const weights = interpolate(p.knots, p.coeffs, s[name]);
    const basis = model.basis[name];
    const n = x.length;
    weights.forEach((w, r) => {
      if (w === 0) return;
      const factor = w * p.scale;
      for (let i = 0; i < n; i += 1) x[i] += basis[r * n + i] * factor;
    });
  }
  return x;
}

// --- girths, as a tape finds them --------------------------------------------------------------------

// The perimeter of the convex hull of points (Andrew's monotone chain).
function hullPerimeter(points: [number, number][]): number {
  if (points.length < 3) return 0;
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o: [number, number], a: [number, number], b: [number, number]) =>
    (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (list: [number, number][]) => {
    const out: [number, number][] = [];
    for (const p of list) {
      while (out.length >= 2 && cross(out[out.length - 2], out[out.length - 1], p) <= 0) out.pop();
      out.push(p);
    }
    out.pop();
    return out;
  };
  const hull = [...half(sorted), ...half([...sorted].reverse())];
  let perimeter = 0;
  for (let i = 0; i < hull.length; i += 1) {
    const [a, b] = [hull[i], hull[(i + 1) % hull.length]];
    perimeter += Math.hypot(b[0] - a[0], b[1] - a[1]);
  }
  return perimeter;
}

// Where the plane z cuts the torso's faces: the tape's outline, its hull's perimeter (cm).
function section(v: Float64Array, torso: Uint32Array, z: number): number {
  const points: [number, number][] = [];
  for (let f = 0; f < torso.length; f += 3) {
    for (const [i, j] of [[0, 1], [1, 2], [2, 0]] as const) {
      const a = torso[f + i] * 3;
      const c = torso[f + j] * 3;
      const za = v[a + 2] - z;
      const zc = v[c + 2] - z;
      if (za * zc >= 0) continue;
      const t = za / (za - zc);
      points.push([v[a] + t * (v[c] - v[a]), v[a + 1] + t * (v[c + 1] - v[a + 1])]);
    }
  }
  return points.length > 5 ? hullPerimeter(points) * 100 : 0;
}

const linspace = (lo: number, hi: number, n: number) => Array.from({ length: n }, (_, i) => lo + ((hi - lo) * i) / (n - 1));

// Shoulders, waist and hips (cm) of a 175 cm body: the shoulder joints apart, plus a tape's run across
// the back; the narrowest tape at the waist; the widest at the hips (body_basis.py's girths).
export function measureGirths(model: BodyModel, v: Float64Array): [number, number, number] {
  const torso = torsoFaces(model);
  let floor = Infinity;
  let top = -Infinity;
  for (let i = 0; i < model.eggStart; i += 1) {
    floor = Math.min(floor, v[i * 3 + 2]);
    top = Math.max(top, v[i * 3 + 2]);
  }
  const height = top - floor;
  const at = ([lo, hi]: readonly [number, number]) => linspace(floor + height * lo, floor + height * hi, 30).map((z) => section(v, torso, z));
  const j = model.jointsStart * 3;
  const shoulders = Math.abs(v[j] - v[j + 3]) * 100 + model.shoulderTapeCm;
  return [shoulders, Math.min(...at(model.bands.waist)), Math.max(...at(model.bands.hips))];
}

const torsoCache = new WeakMap<BodyModel, Uint32Array>();
function torsoFaces(model: BodyModel): Uint32Array {
  let faces = torsoCache.get(model);
  if (!faces) {
    const list: number[] = [];
    for (let f = 0; f < model.labels.length; f += 1) {
      if (model.labels[f] === FACE_BODY) list.push(model.faces[f * 3], model.faces[f * 3 + 1], model.faces[f * 3 + 2]);
    }
    faces = Uint32Array.from(list);
    torsoCache.set(model, faces);
  }
  return faces;
}

const REFINE_ROUNDS = 3;

export interface ShapedBody {
  // Metres, scaled to the body's height; the last two points are the shoulder joints.
  readonly vertices: Float64Array;
  readonly params: AnnyParams;
  // What the body measures (cm, at its height): a girth asked for out of reach is the nearest it gets.
  readonly measured: BodySpec;
}

// The vertices of a body. The table's guess is measured as a tape would and corrected: a girth is the
// widest (or narrowest) cross-section, which a large waist moves up the chest, so they do not quite add.
// `refine: false` keeps the guess (a slider being dragged: quick, within a centimetre or two).
export function shapeBody(model: BodyModel, body: BodySpec, options: { readonly refine?: boolean } = {}): ShapedBody {
  const scale = body.height / model.heightCm;
  const s = guess(model, body);
  let v = buildBody(model, s);
  if (options.refine === false) {
    for (let i = 0; i < v.length; i += 1) v[i] *= scale;
    return { vertices: v, params: s, measured: body };
  }
  for (let round = 0; round < REFINE_ROUNDS; round += 1) {
    const got = measureGirths(model, v);
    BODY_SLIDERS.forEach((name, k) => {
      const p = model.params[name];
      const own = p.girths.map((g) => g[k]);
      let i = 0;
      while (i < p.knots.length - 2 && p.knots[i + 1] <= s[name]) i += 1;
      const slope = (own[i + 1] - own[i]) / (p.knots[i + 1] - p.knots[i]);
      s[name] = Math.min(Math.max(s[name] + (body[name] / scale - got[k]) / slope, p.knots[0]), p.knots[p.knots.length - 1]);
    });
    v = buildBody(model, s);
  }
  const [shoulders, waist, hips] = measureGirths(model, v);
  for (let i = 0; i < v.length; i += 1) v[i] *= scale;
  return { vertices: v, params: s, measured: { height: body.height, shoulders: shoulders * scale, waist: waist * scale, hips: hips * scale } };
}
