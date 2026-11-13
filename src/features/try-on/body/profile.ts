import { FACE_ARM, FACE_HEAD, type BodyModel } from "@/features/try-on/body/body-model";
import { drawMesh, outlineMask, partMask, type Drawn } from "@/features/try-on/body/draw";
import { roundHalfEven, squareFilter, type Mask } from "@/features/try-on/layering/raster";

// What the try-on reads off one body (ADR 0053, 0054): a port of electronic-wardrobe-assets'
// mannequin_profile.py `render_body` and `measure`, from the body's own drawing, as the Python
// reference measures the default one.

export const FRAME_WIDTH = 768;
export const FRAME_HEIGHT = 1024;
export const PX_PER_METRE = 450; // 4.5 px per cm, fits heights through 205 cm; whatever the body's height
export const SOLE_Y = 975;
export const SS = 2;
const TORSO_RATIO = 1.35;
const LEG_RATIO = 1.15;
// By the neck a collar stands up to 3 cm; out at the shoulder's end, 0.8 cm (mannequin_profile.py).
const COLLAR_ABOVE_CM: readonly [number, number] = [3.0, 0.8];
// The classic try-on's regions (mannequin_profile.py's region_masks).
const LOWER_WIDEN = 1.25;
const LOWER_HEM_LIFT = 45;

export interface MeasuredProfile {
  readonly width: number;
  readonly height: number;
  readonly pxPerCm: number;
  readonly crownY: number;
  readonly soleY: number;
  readonly midX: number;
  readonly crotchY: number;
  readonly shoulderY: number;
  readonly shoulderX: readonly [number, number];
  readonly neckTop: number;
  readonly neckHalf: number;
  readonly neckRow: number;
  readonly hemLimitY: number;
  readonly legStopY: number;
  readonly torsoRatio: number;
  readonly legRatio: number;
  readonly collar: readonly number[];
}

export interface MeasuredBody {
  readonly profile: MeasuredProfile;
  // At the final size, 1 where it is.
  readonly body: Mask;
  readonly arms: Mask;
  readonly neck: Mask;
  // The front drawing, twice the size, with its grey.
  readonly front: Drawn;
}

const mask = (data: Uint8Array): Mask => ({ width: FRAME_WIDTH, height: FRAME_HEIGHT, data });

// The lowest point of the body proper (not the egg): the floor.
export function floorOf(model: BodyModel, vertices: ArrayLike<number>): number {
  let floor = Infinity;
  for (let i = 0; i < model.eggStart; i += 1) floor = Math.min(floor, vertices[i * 3 + 2]);
  return floor;
}

// The mesh's faces only (the last two vertices are the shoulder joints, in no face).
export function drawBody(model: BodyModel, vertices: ArrayLike<number>, extra: { back?: boolean; backdrop?: number | null } = {}): Drawn {
  let v = vertices;
  if (extra.back) {
    // The egg is drawn a little nearer than it is, so it wins over the neck's cut end; from behind the
    // same holds only if it is moved the other way (depth only: the view is orthographic).
    const turned = Float64Array.from(vertices);
    for (let i = model.eggStart; i < model.jointsStart; i += 1) turned[i * 3 + 1] += 0.12;
    v = turned;
  }
  return drawMesh(v, model.faces, {
    width: FRAME_WIDTH, height: FRAME_HEIGHT, pxPerMetre: PX_PER_METRE, soleY: SOLE_Y,
    floorZ: floorOf(model, vertices), ss: SS, back: extra.back, backdrop: extra.backdrop,
  });
}

function rowsOf(m: Uint8Array): [number, number] {
  let first = -1;
  let last = -1;
  for (let y = 0; y < FRAME_HEIGHT; y += 1) {
    let any = false;
    for (let x = 0; x < FRAME_WIDTH && !any; x += 1) any = m[y * FRAME_WIDTH + x] === 1;
    if (any) {
      if (first < 0) first = y;
      last = y;
    }
  }
  return [first, last];
}

function rowExtent(m: Uint8Array, y: number): [number, number] | null {
  let lo = -1;
  let hi = -1;
  for (let x = 0; x < FRAME_WIDTH; x += 1) {
    if (!m[y * FRAME_WIDTH + x]) continue;
    if (lo < 0) lo = x;
    hi = x;
  }
  return lo < 0 ? null : [lo, hi];
}

// The armpits: the first row, going down, where the arms stand clear of the body on both sides.
function armpit(body: Uint8Array, torso: Uint8Array): number {
  const [first] = rowsOf(torso);
  for (let y = first + 40; y < FRAME_HEIGHT; y += 1) {
    const xs = rowExtent(torso, y);
    if (!xs) continue;
    const [lo, hi] = xs;
    const at = (x: number) => body[y * FRAME_WIDTH + x] === 1;
    let left = false;
    for (let x = 0; x < lo && !left; x += 1) left = at(x);
    let right = false;
    for (let x = hi + 1; x < FRAME_WIDTH && !right; x += 1) right = at(x);
    if (!at(lo - 2) && !at(hi + 2) && left && right) return y;
  }
  throw new Error("No armpit");
}

export function measureBody(model: BodyModel, vertices: ArrayLike<number>, front?: Drawn): MeasuredBody {
  const drawn = front ?? drawBody(model, vertices);
  const body = outlineMask(drawn, SS);
  const head = partMask(drawn, SS, (f) => model.labels[f] === FACE_HEAD);
  const armFaces = partMask(drawn, SS, (f) => model.labels[f] === FACE_ARM);
  // The arms: what the body shows past its own outline drawn without them, and, below the armpits, an
  // arm in front of it (a hand over a thigh).
  const keep: number[] = [];
  for (let f = 0; f < model.labels.length; f += 1) {
    if (model.labels[f] !== FACE_ARM) keep.push(model.faces[f * 3], model.faces[f * 3 + 1], model.faces[f * 3 + 2]);
  }
  const torsoOnly = outlineMask(drawMesh(vertices, keep, {
    width: FRAME_WIDTH, height: FRAME_HEIGHT, pxPerMetre: PX_PER_METRE, soleY: SOLE_Y,
    floorZ: floorOf(model, vertices), ss: SS, facesOnly: true,
  }), SS);
  const pit = armpit(body, torsoOnly);
  const rough = new Uint8Array(FRAME_WIDTH * FRAME_HEIGHT);
  for (let p = 0; p < rough.length; p += 1) {
    const y = Math.floor(p / FRAME_WIDTH);
    rough[p] = (body[p] && !torsoOnly[p]) || (armFaces[p] && y > pit) ? 1 : 0;
  }
  const arms = squareFilter(squareFilter(mask(rough), 3, "min"), 3, "max");

  // The landmarks, as mannequin_profile.py's measure().
  const torso = body.map((v, p) => (v && !head[p] ? 1 : 0));
  const at = (m: Uint8Array, x: number, y: number) => m[y * FRAME_WIDTH + x] === 1;
  const [crown, sole] = rowsOf(body);
  const pxPerCm = PX_PER_METRE / 100;
  const hip = Math.trunc(crown + 0.5 * (sole - crown));
  const hipXs = rowExtent(torso, hip)!;
  const mid = roundHalfEven((hipXs[0] + hipXs[1]) / 2);
  let crotch = hip;
  while (crotch < sole && (at(torso, mid - 1, crotch) || at(torso, mid, crotch) || at(torso, mid + 1, crotch))) crotch += 1;
  const topAt = (x: number) => {
    const column = roundHalfEven(x);
    for (let y = 0; y < FRAME_HEIGHT; y += 1) if (at(torso, column, y)) return y;
    return 0;
  };
  const joints = [model.jointsStart, model.jointsStart + 1]
    .map((j) => FRAME_WIDTH / 2 + vertices[j * 3] * PX_PER_METRE)
    .sort((a, b) => a - b);
  const shoulderY = roundHalfEven((topAt(joints[0]) + topAt(joints[1])) / 2);
  const shoulderX = rowExtent(torso, shoulderY + 8)!;
  const neckTop = rowsOf(head)[1] + 1;
  const neckXs = rowExtent(torso, neckTop + 5)!;
  const neckHalf = roundHalfEven((neckXs[1] - neckXs[0]) / 2) + 4;
  const neck = new Uint8Array(FRAME_WIDTH * FRAME_HEIGHT);
  for (let y = neckTop; y < FRAME_HEIGHT; y += 1) {
    const half = neckHalf + 8 * Math.min(Math.max((y - neckTop) / 45, 0), 1);
    for (let x = 0; x < FRAME_WIDTH; x += 1) {
      const base = shoulderY - 6 - 10 * ((x - mid) / neckHalf) ** 2;
      if (at(torso, x, y) && y < base && Math.abs(x - mid) < half) neck[y * FRAME_WIDTH + x] = 1;
    }
  }
  // Above this line, per column, a top is cut away.
  const collar = new Array<number>(FRAME_WIDTH).fill(0);
  const reach = Math.max(mid - shoulderX[0], shoulderX[1] - mid);
  for (let x = 0; x < FRAME_WIDTH; x += 1) {
    const off = Math.abs(x - mid);
    if (off < neckHalf) collar[x] = neckTop;
    else if (off <= reach) {
      const t = (off - neckHalf) / Math.max(reach - neckHalf, 1);
      const above = (COLLAR_ABOVE_CM[0] + (COLLAR_ABOVE_CM[1] - COLLAR_ABOVE_CM[0]) * t) * pxPerCm;
      collar[x] = Math.max(neckTop, roundHalfEven(topAt(x) - above));
    }
  }
  for (const sign of [-1, 1]) {
    const edge = mid + sign * reach;
    const slope = (collar[edge] - collar[edge - sign * 12]) / 12;
    for (let x = edge + sign; sign > 0 ? x < FRAME_WIDTH : x > -1; x += sign) {
      collar[x] = roundHalfEven(collar[edge] + Math.max(slope, 0) * Math.abs(x - edge));
    }
  }
  // The classic try-on's neck row: the narrowest row between the head's widest and the shoulders, below
  // the chin (a head tapering to its chin is narrower there than its neck).
  const widths = new Int32Array(FRAME_HEIGHT);
  for (let p = 0; p < body.length; p += 1) widths[Math.floor(p / FRAME_WIDTH)] += body[p];
  let headWidest = crown;
  for (let y = crown; y < crown + 120; y += 1) if (widths[y] > widths[headWidest]) headWidest = y;
  let neckRow = Math.max(headWidest, neckTop);
  let narrowest = Infinity;
  for (let y = neckRow; y < Math.min(headWidest + 160, FRAME_HEIGHT); y += 1) {
    const width = widths[y] > 0 ? widths[y] : 10 ** 6;
    if (width < narrowest) {
      narrowest = width;
      neckRow = y;
    }
  }
  return {
    profile: {
      width: FRAME_WIDTH, height: FRAME_HEIGHT, pxPerCm, crownY: crown, soleY: sole, midX: mid, crotchY: crotch,
      shoulderY, shoulderX, neckTop, neckHalf, neckRow, hemLimitY: sole - 10, legStopY: sole - 15,
      torsoRatio: TORSO_RATIO, legRatio: LEG_RATIO, collar,
    },
    body: mask(body),
    arms,
    neck: mask(neck),
    front: drawn,
  };
}

// The classic try-on's regions (mannequin_profile.py's region_masks): the lower body from the waist
// widening towards the floor, never over the hands; the upper body from the neck's base to 8 cm below
// the waist, without the hands, let out for a loose cut.
export function classicRegions(measured: MeasuredBody): { readonly upper: Mask; readonly lower: Mask } {
  const { profile, body, arms, neck } = measured;
  const W = FRAME_WIDTH;
  const cm = profile.pxPerCm;
  const waist = Math.trunc(profile.crotchY - 20 * cm);
  const bottom = profile.soleY - LOWER_HEM_LIFT;
  const torso = body.data.map((v, p) => (v && !arms.data[p] ? 1 : 0));
  const xs = rowExtent(torso, waist)!;
  const centre = (xs[0] + xs[1]) / 2;
  const half = (xs[1] - xs[0]) / 2;
  const hands = squareFilter(arms, 7, "max");
  const lower = new Uint8Array(W * FRAME_HEIGHT);
  for (let y = waist; y <= bottom + 12; y += 1) {
    const t = (y - waist) / (bottom + 12 - waist);
    const reach = half * (1 + (LOWER_WIDEN - 1) * t);
    for (let x = 0; x < W; x += 1) {
      const p = y * W + x;
      const inside = Math.abs(x - centre) <= reach || (torso[p] === 1 && y <= bottom);
      if (inside && !hands.data[p]) lower[p] = 1;
    }
  }
  let lastArm = 0;
  for (let p = 0; p < arms.data.length; p += 1) if (arms.data[p]) lastArm = Math.floor(p / W);
  const wrist = Math.trunc(lastArm - 18 * cm);
  const stop = Math.trunc(waist + 8 * cm);
  const upper = new Uint8Array(W * FRAME_HEIGHT);
  for (let y = profile.neckTop; y < stop; y += 1) {
    for (let x = 0; x < W; x += 1) {
      const p = y * W + x;
      if (!body.data[p] || (y < profile.neckTop + 12 && neck.data[p]) || (y >= wrist && arms.data[p])) continue;
      upper[p] = 1;
    }
  }
  const loose = squareFilter(mask(upper), 21, "max");
  loose.data.fill(0, 0, (profile.neckTop + 4) * W);
  return { upper: loose, lower: mask(lower) };
}
