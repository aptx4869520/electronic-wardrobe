import { squareFilter, type Mask } from "@/features/try-on/layering/raster";

// The laid-on look's colours and flux-canny-dev's light and shade (ADR 0052, decision 4): a port of
// layers_experiment.py's flatten, compose and shading_from, and real_experiment.py's alignment. The
// model draws the look afresh from the composite's edges; only how much lighter or darker it made each
// spot is kept, so the cloth and its print stay the photo's.

// An RGB picture as floats (0–255), three per pixel.
export interface Picture {
  readonly width: number;
  readonly height: number;
  readonly rgb: Float32Array;
}

// One laid-on piece: its colours and where it covers (0–1).
export interface Layer {
  readonly rgb: Float32Array;
  readonly alpha: Float32Array;
}

// A box blur of radius r along rows or columns, the edge repeated outward.
function box(values: Float32Array, width: number, height: number, r: number, horizontal: boolean): Float32Array {
  const out = new Float32Array(values.length);
  const lines = horizontal ? height : width;
  const length = horizontal ? width : height;
  const at = (line: number, i: number) => {
    const clamped = Math.min(Math.max(i, 0), length - 1);
    return values[horizontal ? line * width + clamped : clamped * width + line];
  };
  for (let line = 0; line < lines; line += 1) {
    let sum = 0;
    for (let i = -r; i <= r; i += 1) sum += at(line, i);
    for (let i = 0; i < length; i += 1) {
      out[horizontal ? line * width + i : i * width + line] = sum / (2 * r + 1);
      sum += at(line, i + r + 1) - at(line, i - r);
    }
  }
  return out;
}

// About a Gaussian blur: three box passes each way.
export function smooth(values: Float32Array, width: number, height: number, r: number): Float32Array {
  let out = values;
  for (let pass = 0; pass < 3; pass += 1) out = box(box(out, width, height, r, false), width, height, r, true);
  return out;
}

// A blur over `weight` only, so the ground around a piece does not bleed into it.
function maskedSmooth(values: Float32Array, weight: Float32Array, width: number, height: number, r: number): Float32Array {
  const weighted = new Float32Array(values.length);
  for (let i = 0; i < values.length; i += 1) weighted[i] = values[i] * weight[i];
  const top = smooth(weighted, width, height, r);
  const bottom = smooth(weight, width, height, r);
  for (let i = 0; i < top.length; i += 1) top[i] /= Math.max(bottom[i], 1e-3);
  return top;
}

const luminance = (rgb: Float32Array) => {
  const out = new Float32Array(rgb.length / 3);
  for (let i = 0; i < out.length; i += 1) out[i] = (rgb[i * 3] + rgb[i * 3 + 1] + rgb[i * 3 + 2]) / 3;
  return out;
};

function median(values: number[]): number {
  if (!values.length) return 0;
  values.sort((a, b) => a - b);
  const middle = values.length / 2;
  return values.length % 2 ? values[Math.floor(middle)] : (values[middle - 1] + values[middle]) / 2;
}

// Evens out a photo's light: divides out its broad brightness (a lamp to one side, a shadow across a
// leg) and keeps everything smaller, the creases and weave included. `reference` is the piece's middle
// brightness.
export function flatten(rgb: Float32Array, alpha: Float32Array, width: number, height: number, reference: number, radius = 12): Float32Array {
  const broad = maskedSmooth(luminance(rgb), alpha, width, height, radius);
  const out = new Float32Array(rgb.length);
  for (let i = 0; i < broad.length; i += 1) {
    const gain = Math.min(Math.max(reference / Math.max(broad[i], 1), 0.6), 1.6);
    for (let c = 0; c < 3; c += 1) out[i * 3 + c] = Math.min(Math.max(rgb[i * 3 + c] * gain, 0), 255);
  }
  return out;
}

// The middle brightness of a piece's colours where it covers.
export function middleBrightness(rgb: Float32Array, alpha: Float32Array): number {
  const inside: number[] = [];
  for (let i = 0; i < alpha.length; i += 1) {
    if (alpha[i] > 0.5) inside.push((rgb[i * 3] + rgb[i * 3 + 1] + rgb[i * 3 + 2]) / 3);
  }
  return median(inside);
}

const soften = (alpha: Float32Array, width: number, height: number) =>
  smooth(alpha, width, height, 1).map((value) => Math.min(Math.max(value, 0), 1));

// The pieces over the bare mannequin, bottom to top, then the arms (and the neck) over them. With
// `shading`, each piece's colours are scaled by its gain first.
export function compose(base: Picture, layers: readonly Layer[], arms: Float32Array, shading?: readonly Float32Array[]): Picture {
  const { width, height } = base;
  const canvas = Float32Array.from(base.rgb);
  const over = (rgb: Float32Array, alpha: Float32Array, gain?: Float32Array) => {
    const a = soften(alpha, width, height);
    for (let i = 0; i < a.length; i += 1) {
      if (a[i] === 0) continue;
      for (let c = 0; c < 3; c += 1) {
        const texture = gain ? Math.min(Math.max(rgb[i * 3 + c] * gain[i], 0), 255) : rgb[i * 3 + c];
        canvas[i * 3 + c] = canvas[i * 3 + c] * (1 - a[i]) + texture * a[i];
      }
    }
  };
  layers.forEach((layer, i) => over(layer.rgb, layer.alpha, shading?.[i]));
  over(base.rgb, arms);
  return { width, height, rgb: canvas };
}

// Each piece's visible part: its own cover, less every piece and the arms above it.
function visible(layers: readonly Layer[], arms: Float32Array): Float32Array[] {
  return layers.map((layer, i) => {
    const out = Float32Array.from(layer.alpha);
    for (const above of layers.slice(i + 1)) for (let p = 0; p < out.length; p += 1) out[p] *= 1 - above.alpha[p];
    for (let p = 0; p < out.length; p += 1) out[p] *= 1 - arms[p];
    return out;
  });
}

// Per piece: how much lighter or darker the model made each visible spot than the composite it was
// given, normalised so the piece's middle brightness stays the photo's, softened by ^0.6.
export function shadingFrom(model: Picture, composite: Picture, layers: readonly Layer[], arms: Float32Array, r = 3): Float32Array[] {
  const { width, height } = composite;
  const lumModel = luminance(model.rgb);
  const lumComposite = luminance(composite.rgb);
  return visible(layers, arms).map((seen) => {
    const weight = seen.map((value) => (value > 0.5 ? 1 : 0));
    const count = weight.reduce((sum, value) => sum + value, 0);
    if (count < 50) return new Float32Array(weight.length).fill(1);
    const ratio = maskedSmooth(lumModel, weight, width, height, r);
    const reference = maskedSmooth(lumComposite, weight, width, height, r);
    for (let i = 0; i < ratio.length; i += 1) ratio[i] /= Math.max(reference[i], 1);
    const middle = median(Array.from(ratio).filter((_, i) => weight[i] > 0));
    return ratio.map((value) => Math.min(Math.max(value / middle, 0.5), 1.35) ** 0.6);
  });
}

// A separable Gaussian blur (σ 1.5, as PIL's GaussianBlur(1.5) near enough), the edge repeated.
function gaussian(values: Float32Array, width: number, height: number, sigma = 1.5): Float32Array {
  const r = Math.ceil(3 * sigma);
  const kernel = Array.from({ length: 2 * r + 1 }, (_, i) => Math.exp(-((i - r) ** 2) / (2 * sigma * sigma)));
  const total = kernel.reduce((sum, value) => sum + value, 0);
  const pass = (source: Float32Array, horizontal: boolean) => {
    const out = new Float32Array(source.length);
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        let sum = 0;
        for (let k = -r; k <= r; k += 1) {
          const sx = horizontal ? Math.min(Math.max(x + k, 0), width - 1) : x;
          const sy = horizontal ? y : Math.min(Math.max(y + k, 0), height - 1);
          sum += source[sy * width + sx] * kernel[k + r];
        }
        out[y * width + x] = sum / total;
      }
    }
    return out;
  };
  return pass(pass(values, true), false);
}

// Where a picture has an edge: its blurred grey changes by more than 18 across two pixels.
export function edges(picture: Picture): Mask {
  const { width, height, rgb } = picture;
  const grey = new Float32Array(width * height);
  for (let i = 0; i < grey.length; i += 1) {
    // PIL's "L": ITU-R 601-2 luma, from 8-bit values.
    const [r, g, b] = [rgb[i * 3], rgb[i * 3 + 1], rgb[i * 3 + 2]].map((value) => Math.trunc(Math.min(Math.max(value, 0), 255)));
    grey[i] = Math.round((r * 299 + g * 587 + b * 114) / 1000);
  }
  const blurred = gaussian(grey, width, height);
  const data = new Uint8Array(width * height);
  for (let y = 1; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const gx = blurred[y * width + x + 1] - blurred[y * width + x - 1];
      const gy = blurred[(y + 1) * width + x] - blurred[(y - 1) * width + x];
      if (Math.hypot(gx, gy) > 18) data[y * width + x] = 1;
    }
  }
  return { width, height, data };
}

// The share of the pieces' outline that has an edge in the model's picture within 4 px: under 0.6,
// the picture is redrawn with another seed (ADR 0052).
export function alignment(model: Picture, layers: readonly Layer[]): number {
  const { width, height } = model;
  const cloth: Mask = { width, height, data: new Uint8Array(width * height) };
  for (const layer of layers) for (let i = 0; i < cloth.data.length; i += 1) if (layer.alpha[i] > 0.5) cloth.data[i] = 1;
  const inner = squareFilter(cloth, 3, "min");
  const near = squareFilter(edges(model), 9, "max");
  let rim = 0;
  let met = 0;
  for (let i = 0; i < cloth.data.length; i += 1) {
    if (!cloth.data[i] || inner.data[i]) continue;
    rim += 1;
    if (near.data[i]) met += 1;
  }
  return met / Math.max(rim, 1);
}

export const SHADE_ALIGNED = 0.6;
