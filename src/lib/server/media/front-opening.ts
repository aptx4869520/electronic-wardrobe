import sharp from "sharp";

// Where a garment's front is open at the neck (ADR 0053 addendum): between the lapels, or the two front
// edges, a hung photo shows the inside of the garment's back, which laid on the mannequin read as a
// panel across the chest. Server only. Best effort: a piece without one is laid on whole.

export type OpeningPoint = readonly [x: number, y: number];

export interface FrontOpening {
  // In pixels of the image it was found on: the top end of each front edge, where it meets the collar
  // (left as seen), and the lowest point, where the two edges meet or cross.
  readonly left: OpeningPoint;
  readonly right: OpeningPoint;
  readonly bottom: OpeningPoint;
}

// Kept beside the garment's display image as masks, and removed with it, like its depth map (no row
// of its own; the bucket takes only pictures): the opening as first marked on the whole piece, then as
// marked again on a close-up of its neck, which is the one used once it is there.
export function openingKeyOf(displayKey: string): string | null {
  return displayKey.endsWith("/display.webp") ? displayKey.replace(/display\.webp$/, "opening.png") : null;
}

export function roughOpeningKeyOf(displayKey: string): string | null {
  return displayKey.endsWith("/display.webp") ? displayKey.replace(/display\.webp$/, "opening-rough.png") : null;
}

// An open front is cut a little narrower than it was marked, towards its middle: a lapel cut away
// shows more than a strip of lining left (as real_experiment.py's OPENING_SHRINK).
const OPENING_SHRINK = 0.85;

// The opening as a mask the size of the image (white where open). A closed front is one black pixel,
// so it is not looked for again.
export async function openingPng(opening: FrontOpening | null, width: number, height: number): Promise<Uint8Array> {
  if (!opening) {
    return new Uint8Array(await sharp({ create: { width: 1, height: 1, channels: 3, background: "#000000" } }).greyscale().png().toBuffer());
  }
  const { left, right, bottom } = opening;
  const middle = [(left[0] + right[0]) / 2, (left[1] + right[1]) / 2];
  const narrow = ([x, y]: OpeningPoint) => [middle[0] + OPENING_SHRINK * (x - middle[0]), middle[1] + OPENING_SHRINK * (y - middle[1])];
  const points = [narrow(left), bottom, narrow(right)].map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">`
    + `<rect width="100%" height="100%" fill="black"/><polygon points="${points}" fill="white"/></svg>`;
  return new Uint8Array(await sharp(Buffer.from(svg)).greyscale().png().toBuffer());
}

export interface Rect {
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
}

// The white part of a kept mask; null for a closed front.
export async function openingRect(png: Uint8Array): Promise<Rect | null> {
  const { data, info } = await sharp(png).greyscale().raw().toBuffer({ resolveWithObject: true });
  if (info.width <= 1 || info.height <= 1) return null;
  let [x0, y0, x1, y1] = [info.width, info.height, -1, -1];
  for (let y = 0; y < info.height; y += 1) {
    for (let x = 0; x < info.width; x += 1) {
      if (data[(y * info.width + x) * info.channels] <= 127) continue;
      [x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x), Math.max(y1, y)];
    }
  }
  return x1 < 0 ? null : { x0, y0, x1, y1 };
}
