import sharp from "sharp";

import type { FrontOpening, OpeningPoint, Rect } from "@/lib/server/media/front-opening";

// google/gemini-2.5-flash marks a garment's open front (ADR 0053 addendum), in two passes, as
// electronic-wardrobe-assets/scripts/real_experiment.py's openings were made: the neck on the whole
// piece, then again on a close-up of it, which on the owner's nine hung tops (2026-10-31) told open from
// closed on all nine and placed the corners where a single pass strayed onto the shoulders. Each pass
// is a try-on step's prediction, about US$0.001.
export const OPENING_MODEL = "google/gemini-2.5-flash";
const MAX_INPUT_PIXELS = 40_000_000;

const WHOLE_PROMPT =
  "This is a photo of one garment hanging on a hanger, cut out on white. Many jackets, coats, shirts and "
  + "vests are open at the front neck: between the two lapels or front edges you see the inside of the "
  + "garment's back (lining, back collar, label). Find that opening. Answer ONLY with JSON, coordinates "
  + "as [y, x] normalised to 0-1000 over the whole image: {\"open\": true|false, \"left\": [y, x], "
  + "\"right\": [y, x], \"bottom\": [y, x]}. left and right are the two top corners of the opening, where "
  + "each front edge or lapel meets the collar at the neck (left = left side of the image). bottom is the "
  + "lowest point of the opening, where the two front edges meet or cross (often the top button). If the "
  + "front is closed up to the neck (a buttoned shirt collar, a crew neck), answer {\"open\": false}.";
const CLOSE_UP_PROMPT =
  "This is a close-up of the neck of a garment hanging on a hanger. Its front is open at the neck: "
  + "between the two front edges (the inner edges of the lapels, or of the plackets) you see the inside "
  + "of the garment's back (lining, back collar, label, the hanger). The lapels themselves are the "
  + "garment's front and are NOT part of the opening. Answer ONLY with JSON, coordinates as [y, x] "
  + "normalised to 0-1000 over this close-up: {\"left\": [y, x], \"right\": [y, x], \"bottom\": [y, x]}. "
  + "left and right: the top end of each front edge, where it meets the collar around the neck (left = "
  + "left side of the image). bottom: the lowest point of the opening, where the two front edges meet or "
  + "cross.";

export interface Box {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

// The model's answer, in pixels of the image (or of `box` within it, for a close-up): "closed" when it
// says the front is closed, null when the answer cannot be read.
export function readOpening(text: string, width: number, height: number, box?: Box): FrontOpening | "closed" | null {
  const found = /\{[\s\S]*\}/.exec(text);
  if (!found) return null;
  let value: Record<string, unknown>;
  try {
    value = JSON.parse(found[0]) as Record<string, unknown>;
  } catch {
    return null;
  }
  if (value.open === false) return "closed";
  const frame = box ?? { left: 0, top: 0, width, height };
  const point = (p: unknown): OpeningPoint | null =>
    Array.isArray(p) && p.length === 2 && p.every((n) => typeof n === "number" && Number.isFinite(n))
      ? [frame.left + (p[1] * frame.width) / 1000, frame.top + (p[0] * frame.height) / 1000]
      : null;
  const [left, right, bottom] = [point(value.left), point(value.right), point(value.bottom)];
  return left && right && bottom ? { left, right, bottom } : null;
}

// The close-up: a square around the first marks (or their mask), 1.7 times their larger span, inside
// the image.
export function closeUpBox(rect: Rect, width: number, height: number): Box {
  const cx = (rect.x0 + rect.x1) / 2;
  const cy = (rect.y0 + rect.y1) / 2;
  const half = Math.max(rect.x1 - rect.x0, rect.y1 - rect.y0, 8) * 0.85;
  const left = Math.trunc(Math.max(cx - half, 0));
  const top = Math.trunc(Math.max(cy - half, 0));
  return {
    left,
    top,
    width: Math.max(Math.trunc(Math.min(cx + half, width)) - left, 1),
    height: Math.max(Math.trunc(Math.min(cy + half, height)) - top, 1),
  };
}

// A pass's prediction input: the piece on white, whole or the close-up of its neck.
export async function openingInput(image: Uint8Array, box?: Box): Promise<Record<string, unknown>> {
  let picture = sharp(image, { limitInputPixels: MAX_INPUT_PIXELS }).flatten({ background: "#ffffff" });
  if (box) picture = picture.extract(box);
  const jpeg = await picture.jpeg({ quality: box ? 95 : 92 }).toBuffer();
  return {
    prompt: box ? CLOSE_UP_PROMPT : WHOLE_PROMPT,
    images: [`data:image/jpeg;base64,${jpeg.toString("base64")}`],
    temperature: 0,
  };
}
