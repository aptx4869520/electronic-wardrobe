import sharp from "sharp";

// How alike two cutouts' outlines are (ADR 0074): each piece is framed in a square around its own
// outline, keeping its proportions, and laid on a coarse grid; the score is the share of the two
// grids' filled cells they have in common (intersection over union, 0 to 1). A coarse grid ignores
// what a packshot is meant to change (straighter sleeves, smoother folds) but not a part that went
// missing, such as a long asymmetric panel.
const GRID = 48;
const SOLID_FROM = 128;
const MAX_PIXELS = 40_000_000;

// Measured on one asymmetric coat (2026-11-13): the packshot that dropped its long front panel
// scored 0.53, the faithful back packshot 0.85. Below this, the packshot is taken to have changed
// the piece's shape. A wrong call costs one click (the other version is kept beside it).
export const SILHOUETTE_MIN_AGREEMENT = 0.65;

async function silhouetteGrid(image: Uint8Array): Promise<Uint8Array | null> {
  const { data, info } = await sharp(image, { limitInputPixels: MAX_PIXELS })
    .ensureAlpha()
    .extractChannel(3)
    .raw()
    .toBuffer({ resolveWithObject: true });
  return gridOf(data, info.width, info.height);
}

// Exported for tests: a one-channel alpha image on a grid.
export function gridOf(alpha: Uint8Array, width: number, height: number): Uint8Array | null {
  let left = width;
  let right = -1;
  let top = height;
  let bottom = -1;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (alpha[y * width + x] < SOLID_FROM) continue;
      if (x < left) left = x;
      if (x > right) right = x;
      if (y < top) top = y;
      if (y > bottom) bottom = y;
    }
  }
  if (right < 0) return null;
  const boxWidth = right - left + 1;
  const boxHeight = bottom - top + 1;
  const side = Math.max(boxWidth, boxHeight);
  const originX = left + (boxWidth - side) / 2;
  const originY = top + (boxHeight - side) / 2;
  const grid = new Uint8Array(GRID * GRID);
  for (let gy = 0; gy < GRID; gy += 1) {
    for (let gx = 0; gx < GRID; gx += 1) {
      const x = Math.floor(originX + ((gx + 0.5) * side) / GRID);
      const y = Math.floor(originY + ((gy + 0.5) * side) / GRID);
      if (x >= 0 && y >= 0 && x < width && y < height && alpha[y * width + x] >= SOLID_FROM) grid[gy * GRID + gx] = 1;
    }
  }
  return grid;
}

export function gridAgreement(a: Uint8Array, b: Uint8Array): number {
  let both = 0;
  let either = 0;
  for (let index = 0; index < a.length; index += 1) {
    both += a[index] & b[index];
    either += a[index] | b[index];
  }
  return either === 0 ? 0 : both / either;
}

// 0 when either image has no outline at all.
export async function silhouetteAgreement(a: Uint8Array, b: Uint8Array): Promise<number> {
  const [first, second] = await Promise.all([silhouetteGrid(a), silhouetteGrid(b)]);
  return first && second ? gridAgreement(first, second) : 0;
}
