// Where an AI touch-up may change a cutout (ADR 0040 addendum): only where a hanger or clip was.
// Everything else keeps the original pixels, so the model cannot redesign the piece.
//
// - Hanger: solid in the cutout but outside the garment mask (the masker segments the garment
//   without hangers, clips and hooks).
// - Clip notches: gaps that closing the outline would fill, in the top quarter of the piece, where
//   clips hold a waistband or a hem.

const SOLID = 128;
// Closing radius for clip notches, as a share of the piece's width.
const NOTCH_RADIUS = 0.03;
const NOTCH_DEPTH = 0.25;
// The region is widened a little so the repaint blends into the fabric around it.
const MARGIN = 6;

type Binary = Uint8Array;

// Square-kernel dilation or erosion of a 0/1 grid, with running sums (linear in the image size).
function morph(src: Binary, width: number, height: number, radius: number, dilate: boolean): Binary {
  if (radius <= 0) return src.slice();
  const pass = (input: Binary, horizontal: boolean): Binary => {
    const out = new Uint8Array(input.length);
    const lines = horizontal ? height : width;
    const length = horizontal ? width : height;
    const at = (line: number, i: number) => (horizontal ? line * width + i : i * width + line);
    for (let line = 0; line < lines; line += 1) {
      let sum = 0;
      for (let i = -radius; i < length; i += 1) {
        const enter = i + radius;
        const leave = i - radius - 1;
        if (enter < length) sum += input[at(line, enter)];
        if (leave >= 0) sum -= input[at(line, leave)];
        if (i < 0) continue;
        const span = Math.min(length - 1, i + radius) - Math.max(0, i - radius) + 1;
        out[at(line, i)] = dilate ? (sum > 0 ? 1 : 0) : (sum === span ? 1 : 0);
      }
    }
    return out;
  };
  return pass(pass(src, true), false);
}

function bounds(solid: Binary, width: number, height: number) {
  let top = height;
  let bottom = -1;
  let left = width;
  let right = -1;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (!solid[y * width + x]) continue;
      if (y < top) top = y;
      if (y > bottom) bottom = y;
      if (x < left) left = x;
      if (x > right) right = x;
    }
  }
  return bottom < 0 ? null : { top, bottom, left, right };
}

// 1 where the touch-up may repaint. `garmentMask` is one byte per pixel (white = garment), at the
// cutout's size, or null when there is none (the piece did not hang).
export function touchUpRegion(rgba: Uint8Array, garmentMask: Uint8Array | null, width: number, height: number): Binary {
  const solid = new Uint8Array(width * height);
  for (let i = 0; i < solid.length; i += 1) solid[i] = rgba[i * 4 + 3] >= SOLID ? 1 : 0;
  const box = bounds(solid, width, height);
  const region = new Uint8Array(width * height);
  if (!box) return region;

  if (garmentMask) {
    let hanger: Binary = new Uint8Array(width * height);
    for (let i = 0; i < hanger.length; i += 1) hanger[i] = solid[i] && garmentMask[i] < 128 ? 1 : 0;
    // The mask's outline never matches the cutout's exactly; opening drops that thin rim.
    hanger = morph(morph(hanger, width, height, 3, false), width, height, 3, true);
    for (let i = 0; i < region.length; i += 1) region[i] |= hanger[i];
  }

  const radius = Math.max(2, Math.round((box.right - box.left + 1) * NOTCH_RADIUS));
  const closed = morph(morph(solid, width, height, radius, true), width, height, radius, false);
  const notchBottom = box.top + Math.round((box.bottom - box.top + 1) * NOTCH_DEPTH);
  for (let y = box.top; y <= notchBottom; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const i = y * width + x;
      if (closed[i] && !solid[i]) region[i] = 1;
    }
  }
  return morph(region, width, height, MARGIN, true);
}

export function regionSize(region: Binary): number {
  let size = 0;
  for (const value of region) size += value;
  return size;
}

// The original cutout with the repainted cutout let in only inside `region`, feathered at its edge
// so the seam does not show. Both are RGBA at the same size.
export function blendRepair(original: Uint8Array, repainted: Uint8Array, region: Binary, width: number, height: number): Uint8Array {
  // A soft weight: the region box-blurred twice (about a 9 px feather).
  const blur = (input: Float32Array): Float32Array => {
    const r = 4;
    const tmp = new Float32Array(input.length);
    const out = new Float32Array(input.length);
    for (let y = 0; y < height; y += 1) {
      let sum = 0;
      for (let x = -r; x < width; x += 1) {
        if (x + r < width) sum += input[y * width + x + r];
        if (x - r - 1 >= 0) sum -= input[y * width + x - r - 1];
        if (x >= 0) tmp[y * width + x] = sum / (2 * r + 1);
      }
    }
    for (let x = 0; x < width; x += 1) {
      let sum = 0;
      for (let y = -r; y < height; y += 1) {
        if (y + r < height) sum += tmp[(y + r) * width + x];
        if (y - r - 1 >= 0) sum -= tmp[(y - r - 1) * width + x];
        if (y >= 0) out[y * width + x] = sum / (2 * r + 1);
      }
    }
    return out;
  };
  const weight = blur(blur(Float32Array.from(region)));
  const out = new Uint8Array(original.length);
  for (let i = 0; i < weight.length; i += 1) {
    // Inside the region the weight is 1 (the region was widened before blurring).
    const w = region[i] ? 1 : weight[i];
    for (let c = 0; c < 4; c += 1) {
      out[i * 4 + c] = Math.round(original[i * 4 + c] * (1 - w) + repainted[i * 4 + c] * w);
    }
  }
  return out;
}
