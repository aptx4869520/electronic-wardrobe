// Row-by-row reading of a cut-out's mask (ADR 0052). A port of the helpers in
// electronic-wardrobe-assets/scripts/real_experiment.py and warp_experiment.py; the names follow them.

// One byte per pixel, row by row: 1 inside the piece, 0 outside.
export interface Mask {
  readonly width: number;
  readonly height: number;
  readonly data: Uint8Array;
}

export function emptyMask(width: number, height: number): Mask {
  return { width, height, data: new Uint8Array(width * height) };
}

export const at = (mask: Mask, x: number, y: number) => mask.data[y * mask.width + x] === 1;

// The first and last pixel of the piece in a row, or null when the row is empty. `y` is cut to a
// whole row, as Python's int() does.
export function extents(mask: Mask, y: number): [number, number] | null {
  return span(mask, y, 0, mask.width);
}

// As extents, within columns lo (included) to hi (excluded).
export function span(mask: Mask, y: number, lo: number, hi: number): [number, number] | null {
  const row = Math.trunc(y);
  if (row < 0 || row >= mask.height) return null;
  const offset = row * mask.width;
  const from = Math.max(lo, 0);
  const to = Math.min(hi, mask.width);
  let first = -1;
  let last = -1;
  for (let x = from; x < to; x += 1) {
    if (mask.data[offset + x]) {
      if (first < 0) first = x;
      last = x;
    }
  }
  return first < 0 ? null : [first, last];
}

// How many pixels of the piece each row holds.
export function rowWidths(mask: Mask): Int32Array {
  const widths = new Int32Array(mask.height);
  for (let y = 0; y < mask.height; y += 1) {
    let count = 0;
    const offset = y * mask.width;
    for (let x = 0; x < mask.width; x += 1) count += mask.data[offset + x];
    widths[y] = count;
  }
  return widths;
}

// The piece's first and last rows.
export function rowRange(mask: Mask): [number, number] {
  const widths = rowWidths(mask);
  let top = -1;
  let bottom = -1;
  for (let y = 0; y < mask.height; y += 1) {
    if (widths[y] > 0) {
      if (top < 0) top = y;
      bottom = y;
    }
  }
  if (top < 0) throw new Error("The cut-out is empty");
  return [top, bottom];
}

// The middle of a run of ground with cloth on both sides, near `mid`; null if there is none.
export function innerGap(mask: Mask, y: number, mid: number, reach = 60): number | null {
  const from = Math.max(mid - reach, 0);
  const to = Math.min(mid + reach, mask.width);
  const offset = Math.trunc(y) * mask.width;
  let clothMin = -1;
  let clothMax = -1;
  for (let x = from; x < to; x += 1) {
    if (mask.data[offset + x]) {
      if (clothMin < 0) clothMin = x;
      clothMax = x;
    }
  }
  if (clothMin < 0) return null;
  const inside: number[] = [];
  for (let x = clothMin + 1; x < clothMax; x += 1) if (!mask.data[offset + x]) inside.push(x);
  if (inside.length < 2) return null;
  const middle = inside.length / 2;
  const median = inside.length % 2 ? inside[Math.floor(middle)] : (inside[middle - 1] + inside[middle]) / 2;
  return Math.trunc(median);
}

// A square min (erode) or max (dilate) filter of the given odd size, as PIL's MinFilter / MaxFilter;
// the edge repeats outward.
export function squareFilter(mask: Mask, size: number, kind: "min" | "max"): Mask {
  const r = (size - 1) / 2;
  const { width, height } = mask;
  const keep = kind === "min" ? 1 : 0;
  const pass = (source: Uint8Array, horizontal: boolean) => {
    const out = new Uint8Array(width * height);
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        let value = keep;
        for (let d = -r; d <= r; d += 1) {
          const sx = horizontal ? Math.min(Math.max(x + d, 0), width - 1) : x;
          const sy = horizontal ? y : Math.min(Math.max(y + d, 0), height - 1);
          const v = source[sy * width + sx];
          if (v !== keep) {
            value = v;
            break;
          }
        }
        out[y * width + x] = value;
      }
    }
    return out;
  };
  return { width, height, data: pass(pass(mask.data, true), false) };
}

// Round half to even, as numpy's round().
export function roundHalfEven(value: number): number {
  const floor = Math.floor(value);
  const diff = value - floor;
  if (diff > 0.5) return floor + 1;
  if (diff < 0.5) return floor;
  return floor % 2 === 0 ? floor : floor + 1;
}
