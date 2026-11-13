// ADR 0063: apply smooth circumference differences to the approved source proportions.
// The legacy v13 operation remains readable for retained assets.
// SciPy PchipInterpolator is the independent offline reference.
export interface SurfaceConfig {
  readonly mode?: "native";
  readonly roundTrunk?: boolean;
  readonly relative?: boolean;
  readonly offsetCurve?: boolean;
  readonly sourceCm?: readonly number[];
  readonly heights: readonly number[];
  readonly baseCm: Readonly<Record<"hips" | "waist" | "chest", number>>;
  readonly gainCm: Readonly<Record<"hips" | "waist" | "chest", number>>;
  readonly centerY: number;
  readonly pelvisBackShift: number;
  readonly unitRadiusX: number;
  readonly poseGap: number;
  readonly referenceClearance?: number;
}
// Binary names retained for compatibility. Native mode stores source circumference/centre
// in unit, rounded-trunk directions in lowerAlpha, and per-leg scaling axes in lowerBeta.
export interface SurfaceArrays {
  readonly unit: Float32Array;
  readonly blend: Float32Array;
  readonly arm: Float32Array;
  readonly pose: Float32Array;
  readonly lowerAlpha: Float32Array;
  readonly lowerBeta: Float32Array;
}

// Shape-preserving cubic slopes: no extra maxima between measurement anchors.
export function sectionCurve(xs: readonly number[], ys: readonly number[]): (x: number) => number {
  const n = xs.length;
  const h = xs.slice(1).map((v, i) => v - xs[i]);
  const delta = h.map((v, i) => (ys[i + 1] - ys[i]) / v);
  const slopes = new Array<number>(n).fill(0);
  for (let i = 1; i < n - 1; i += 1) {
    if (delta[i - 1] === 0 || delta[i] === 0 || Math.sign(delta[i - 1]) !== Math.sign(delta[i])) continue;
    const w1 = 2 * h[i] + h[i - 1];
    const w2 = h[i] + 2 * h[i - 1];
    slopes[i] = (w1 + w2) / (w1 / delta[i - 1] + w2 / delta[i]);
  }
  const end = (h0: number, h1: number, m0: number, m1: number) => {
    const d = ((2 * h0 + h1) * m0 - h0 * m1) / (h0 + h1);
    if (Math.sign(d) !== Math.sign(m0)) return 0;
    return Math.sign(m0) !== Math.sign(m1) && Math.abs(d) > Math.abs(3 * m0) ? 3 * m0 : d;
  };
  slopes[0] = end(h[0], h[1], delta[0], delta[1]);
  slopes[n - 1] = end(h[n - 2], h[n - 3], delta[n - 2], delta[n - 3]);
  return (x: number) => {
    const v = Math.min(Math.max(x, xs[0]), xs[n - 1]);
    let i = 0;
    while (i < n - 2 && xs[i + 1] < v) i += 1;
    const t = (v - xs[i]) / h[i];
    return (2 * t ** 3 - 3 * t ** 2 + 1) * ys[i] + (t ** 3 - 2 * t ** 2 + t) * h[i] * slopes[i]
      + (-2 * t ** 3 + 3 * t ** 2) * ys[i + 1] + (t ** 3 - t ** 2) * h[i] * slopes[i + 1];
  };
}

export function surfaceCircumferences(config: SurfaceConfig, parameters: Readonly<Record<"hips" | "waist" | "chest", number>>): number[] {
  const c = (name: "hips" | "waist" | "chest") => config.baseCm[name] + config.gainCm[name] * parameters[name];
  if (config.offsetCurve && config.sourceCm) {
    const dh = c("hips") - config.baseCm.hips;
    const dw = c("waist") - config.baseCm.waist;
    const dc = c("chest") - config.baseCm.chest;
    const changes = [0, .20 * dh, .55 * dh, dh, dw, dc, .35 * dc, 0];
    return config.sourceCm.map((v, i) => v + changes[i]);
  }
  if (config.relative) {
    const hip = c("hips") / config.baseCm.hips;
    const waist = c("waist") / config.baseCm.waist;
    const chest = c("chest") / config.baseCm.chest;
    return [1, 1 + .20 * (hip - 1), 1 + .55 * (hip - 1), hip, waist, chest, 1 + .35 * (chest - 1), 1];
  }
  if (config.mode === "native" && config.sourceCm) {
    const ref = config.sourceCm;
    return [ref[0], ref[1] + .30 * (c("hips") - ref[2]), c("hips"), c("hips"), c("waist"), c("chest"), c("chest") * .94, ref[ref.length - 1]];
  }
  return [c("hips"), c("hips"), c("hips"), c("waist"), c("chest"), c("chest") * .90, 36];
}

export function applyBodySurface(vertices: Float64Array, parameters: Readonly<Record<"hips" | "waist" | "chest", number>>, config: SurfaceConfig, arrays: SurfaceArrays): void {
  const curve = sectionCurve(config.heights, surfaceCircumferences(config, parameters));
  const n = arrays.blend.length;
  if (config.mode === "native") {
    const sourceCurve = config.offsetCurve && config.sourceCm ? sectionCurve(config.heights, config.sourceCm) : null;
    for (let i = 0; i < n; i += 1) {
      const h = vertices[i * 3 + 2] / 1.75;
      const cm = sourceCurve ? arrays.unit[i * 2] + curve(h) - sourceCurve(h) : curve(h);
      const scale = 1 + arrays.blend[i] * (cm / arrays.unit[i * 2] - 1);
      for (let axis = 0; axis < 2; axis += 1) {
        const center = arrays.lowerBeta[i * 2 + axis];
        vertices[i * 3 + axis] = center + (vertices[i * 3 + axis] - center) * scale;
      }
    }
    if (config.roundTrunk) {
      const smooth = (a: number, b: number, h: number) => {
        const t = Math.min(Math.max((h - a) / (b - a), 0), 1);
        return t * t * t * (10 + t * (-15 + 6 * t));
      };
      for (let i = 0; i < n; i += 1) {
        const h = vertices[i * 3 + 2] / 1.75;
        const weight = smooth(.56, .63, h) * (1 - smooth(.75, .85, h)) * (1 - arrays.arm[i]);
        const cm = curve(h);
        for (let axis = 0; axis < 2; axis += 1) {
          const scale = 1 + arrays.blend[i] * (cm / arrays.unit[i * 2] - 1);
          const center = -.015 + (arrays.unit[i * 2 + 1] + .015) * scale;
          const target = arrays.lowerAlpha[i * 2 + axis] * cm + (axis === 1 ? center : 0);
          vertices[i * 3 + axis] += weight * (target - vertices[i * 3 + axis]);
        }
      }
    }
    let clearance = 0;
    for (let lo = .54; lo < .75; lo += .02) {
      let trunk = -Infinity;
      let arm = Infinity;
      for (let i = 0; i < n; i += 1) {
        const h = vertices[i * 3 + 2] / 1.75;
        if (h < lo || h >= lo + .02) continue;
        const x = Math.abs(vertices[i * 3]);
        if (arrays.arm[i] < .01) trunk = Math.max(trunk, x);
        if (arrays.arm[i] > .99) arm = Math.min(arm, x);
      }
      if (Number.isFinite(trunk) && Number.isFinite(arm)) clearance = Math.max(clearance, trunk + config.poseGap - arm);
    }
    clearance = Math.max(0, clearance - (config.referenceClearance ?? 0));
    for (let i = 0; i < n; i += 1) vertices[i * 3] += Math.sign(vertices[i * 3]) * arrays.arm[i] * clearance;
    return;
  }
  let clearance = 0;
  const hipCm = config.baseCm.hips + config.gainCm.hips * parameters.hips;
  for (let i = 0; i < n; i += 1) {
    const h = vertices[i * 3 + 2] / 1.75;
    const cm = curve(h);
    vertices[i * 3] += arrays.lowerAlpha[i * 2] * hipCm + arrays.lowerBeta[i * 2];
    vertices[i * 3 + 1] += arrays.lowerAlpha[i * 2 + 1] * hipCm + arrays.lowerBeta[i * 2 + 1];
    const weight = arrays.blend[i];
    vertices[i * 3] += weight * (arrays.unit[i * 2] * cm - vertices[i * 3]);
    const t = Math.min(Math.max((h - .575) / (.645 - .575), 0), 1);
    const transition = t * t * t * (10 + t * (-15 + 6 * t));
    const centerY = config.centerY + config.pelvisBackShift * (1 - transition);
    vertices[i * 3 + 1] += weight * (centerY + arrays.unit[i * 2 + 1] * cm - vertices[i * 3 + 1]);
    if (arrays.arm[i] > .99 && h >= .53 && h <= .74) {
      clearance = Math.max(clearance, cm * config.unitRadiusX + config.poseGap - Math.abs(vertices[i * 3]));
    }
  }
  for (let i = 0; i < n; i += 1) {
    vertices[i * 3] += Math.sign(vertices[i * 3]) * arrays.arm[i] * arrays.pose[i] * clearance;
  }
}
