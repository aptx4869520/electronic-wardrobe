import sharp from "sharp";

import { bodyFromId, DEFAULT_BODY_ID } from "@/features/try-on/body/body-key";
import { shapeBody, type BodyModel } from "@/features/try-on/body/body-model";
import type { Drawn } from "@/features/try-on/body/draw";
import { classicRegions, drawBody, measureBody, SS } from "@/features/try-on/body/profile";
import type { Mask } from "@/features/try-on/layering/raster";
import { DEFAULT_MANNEQUIN, type BodyMannequin, type MannequinSource } from "@/features/try-on/server/mannequin-pictures";

// Any body the sliders make (ADR 0054), drawn and measured from their model (about a second) and kept
// for the next steps of the same look; the default body's is generated.

const CLASSIC_BACKDROP = 120;
// Bodies kept drawn: a member drags, lets go, applies; a few at once is plenty.
const KEPT = 6;

// A drawing, twice the size, made the final size as the reference makes it (Lanczos) and kept as a
// colour JPEG, as the generated pictures are (the try-on reads three channels).
async function picture(drawn: Drawn): Promise<Uint8Array> {
  return new Uint8Array(await sharp(drawn.grey!, { raw: { width: drawn.width, height: drawn.height, channels: 1 } })
    .resize(drawn.width / SS, drawn.height / SS, { kernel: "lanczos3" })
    .toColourspace("srgb")
    .jpeg({ quality: 92 })
    .toBuffer());
}

async function maskPng(mask: Mask): Promise<Uint8Array> {
  return new Uint8Array(await sharp(Uint8Array.from(mask.data, (v) => v * 255), { raw: { width: mask.width, height: mask.height, channels: 1 } })
    .png()
    .toBuffer());
}

async function draw(id: string, m: BodyModel): Promise<BodyMannequin> {
  const body = bodyFromId(id);
  if (!body) throw new Error("Not a body");
  const { vertices } = shapeBody(m, body);
  const measured = measureBody(m, vertices);
  const regions = classicRegions(measured);
  const [front, back, classic, upperMask, lowerMask] = await Promise.all([
    picture(measured.front),
    picture(drawBody(m, vertices, { back: true })),
    picture(drawBody(m, vertices, { backdrop: CLASSIC_BACKDROP })),
    maskPng(regions.upper),
    maskPng(regions.lower),
  ]);
  return {
    id,
    profile: { id, ...measured.profile, masks: { body: measured.body, arms: measured.arms, neck: measured.neck } },
    front,
    back,
    classic,
    upperMask,
    lowerMask,
    neckRow: measured.profile.neckRow,
  };
}

// Mannequins of any body from the sliders' model, as loaded by `load`.
export function bodyMannequinsFrom(load: () => Promise<BodyModel>): MannequinSource {
  const kept = new Map<string, Promise<BodyMannequin>>();
  return (id) => {
    if (id === DEFAULT_BODY_ID) return Promise.resolve(DEFAULT_MANNEQUIN);
    let found = kept.get(id);
    if (found) {
      kept.delete(id);
    } else {
      found = load().then((m) => draw(id, m));
      // A body that cannot be drawn is not kept, so the next request tries again.
      found.catch(() => kept.delete(id));
    }
    kept.set(id, found);
    while (kept.size > KEPT) kept.delete(kept.keys().next().value as string);
    return found;
  };
}
