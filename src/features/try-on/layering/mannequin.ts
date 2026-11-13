import sharp from "sharp";

import { PROFILE } from "@/features/try-on/mannequins/studio-neutral-v15";
import type { Mask } from "@/features/try-on/layering/raster";

// The mannequin a look is laid on (ADR 0053), as the placement knows it: a profile measured off its
// own body by electronic-wardrobe-assets/scripts/mannequin_profile.py, not read off a picture by hand.
// Everything that places a piece takes one, so another body (a member's own sizes, later) is only
// another profile. Every profile draws into the same 768 x 1024 frame.
export const WIDTH = 768;
export const HEIGHT = 1024;

export interface MannequinData {
  // Names the body in the try-on's cache key: another body makes new pictures.
  readonly id: string;
  readonly width: number;
  readonly height: number;
  readonly pxPerCm: number;
  readonly crownY: number;
  readonly soleY: number;
  readonly midX: number;
  readonly crotchY: number;
  // The top of the outline over the shoulder joints; the outer edges of the shoulders just below.
  readonly shoulderY: number;
  readonly shoulderX: readonly [number, number];
  // The chin, the neck's half width below it, and the narrowest row below the head (the classic try-on).
  readonly neckTop: number;
  readonly neckHalf: number;
  readonly neckRow: number;
  // Trousers end no lower than hemLimitY; their legs cover the mannequin's down to legStopY.
  readonly hemLimitY: number;
  readonly legStopY: number;
  // Cross-sections as ellipses, width : depth. A torso is flatter than a trouser leg.
  readonly torsoRatio: number;
  readonly legRatio: number;
  // Per column, the row above which a top is cut away: the chin over the neck, beside it a little
  // above the shoulders' own line, which a hanger squares (a collar's height by the neck, less out).
  readonly collar: readonly number[];
  // One grey PNG: 32 = body, 64 = arm, 128 = neck, summed.
  readonly masksPng: string;
}

// A body's profile: the generated one, or one measured on the server for a body the sliders made (ADR
// 0054), whose masks come already decoded.
export type MannequinProfile =
  | MannequinData
  | (Omit<MannequinData, "masksPng"> & { readonly masksPng?: undefined; readonly masks: MannequinMasks });

// The one mannequin (ADR 0055): neutral, its chest flat.
export const MANNEQUIN: MannequinProfile = PROFILE;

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
  // What shows of the arms: past the body's outline, and below the armpits in front of it.
  readonly arms: Mask;
  // The neck, chin to chest: a hung top shows the inside of its back collar (and hanger, and label)
  // where a neck would be. Worn, the neck stands in front of that.
  readonly neck: Mask;
}

const decoded = new Map<string, Promise<MannequinMasks>>();

export function mannequinMasks(profile: MannequinProfile = MANNEQUIN): Promise<MannequinMasks> {
  if ("masks" in profile && profile.masks) return Promise.resolve(profile.masks);
  const png = profile.masksPng as string;
  let masks = decoded.get(profile.id);
  if (!masks) {
    masks = (async () => {
      const { data, info } = await sharp(Buffer.from(png, "base64"))
        .greyscale()
        .raw()
        .toBuffer({ resolveWithObject: true });
      const size = info.width * info.height;
      const planes = [new Uint8Array(size), new Uint8Array(size), new Uint8Array(size)];
      for (let i = 0; i < size; i += 1) {
        const bits = Math.round(data[i * info.channels] / 32);
        planes.forEach((plane, k) => (plane[i] = (bits >> k) & 1));
      }
      const [body, arms, neck] = planes.map((plane) => ({ width: info.width, height: info.height, data: plane }));
      return { body, arms, neck };
    })();
    decoded.set(profile.id, masks);
  }
  return masks;
}
