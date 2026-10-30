import sharp from "sharp";

import { MANNEQUIN_MASKS_PNG } from "@/features/try-on/layering/mannequin-masks";
import type { Mask } from "@/features/try-on/layering/raster";

// The barefoot mannequin every try-on starts from (mannequin-image.ts), measured off its 768 x 1024
// picture by hand in electronic-wardrobe-assets/scripts/silhouette_experiment.py: 175 cm from crown
// (y 65) to sole (y 975).
export const WIDTH = 768;
export const HEIGHT = 1024;
export const PX_PER_CM = (975 - 65) / 175;
export const MID_X = 380;
export const CROTCH_Y = 525;
export const SHOULDER_Y = 232;
export const SHOULDER_X: readonly [number, number] = [288, 472];
// Cross-sections as ellipses, width : depth. A torso is flatter than a trouser leg.
export const TORSO_RATIO = 1.35;
export const LEG_RATIO = 1.15;
export const NECK_TOP = 172; // the chin

export const px = (cm: number) => cm * PX_PER_CM;

// Width seen from the front of an ellipse of this girth (Ramanujan's perimeter, solved for it).
export function frontWidthCm(girth: number, ratio: number): number {
  let lo = 0.1;
  let hi = girth;
  let a = lo;
  for (let i = 0; i < 60; i += 1) {
    a = (lo + hi) / 2;
    const b = a / ratio;
    const perimeter = Math.PI * (3 * (a + b) - Math.sqrt((3 * a + b) * (a + 3 * b)));
    if (perimeter < girth) lo = a;
    else hi = a;
  }
  return 2 * a;
}

export interface MannequinMasks {
  readonly body: Mask;
  readonly arms: Mask;
}

let masks: Promise<MannequinMasks> | null = null;

// The bare mannequin and its arms, read from its picture by real_experiment.py's mannequin_masks().
export function mannequinMasks(): Promise<MannequinMasks> {
  masks ??= (async () => {
    const { data, info } = await sharp(Buffer.from(MANNEQUIN_MASKS_PNG, "base64"))
      .greyscale()
      .raw()
      .toBuffer({ resolveWithObject: true });
    const size = info.width * info.height;
    const body = new Uint8Array(size);
    const arms = new Uint8Array(size);
    for (let i = 0; i < size; i += 1) {
      const bits = Math.round(data[i * info.channels] / 64);
      body[i] = bits & 1;
      arms[i] = (bits >> 1) & 1;
    }
    return {
      body: { width: info.width, height: info.height, data: body },
      arms: { width: info.width, height: info.height, data: arms },
    };
  })();
  return masks;
}

// The neck, chin to where it meets the chest, drawn by hand: a hung top shows the inside of its back
// collar (and hanger, and label) where a neck would be. Worn, the neck stands in front of that.
export function neckMask(): Mask {
  const data = new Uint8Array(WIDTH * HEIGHT);
  for (let y = NECK_TOP; y < HEIGHT; y += 1) {
    const half = 26 + 8 * Math.min(Math.max((y - 170) / 45, 0), 1);
    for (let x = 0; x < WIDTH; x += 1) {
      const base = 226 - 10 * ((x - MID_X) / 34) ** 2;
      if (Math.abs(x - MID_X) < half && y < base) data[y * WIDTH + x] = 1;
    }
  }
  return { width: WIDTH, height: HEIGHT, data };
}
