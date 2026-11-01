import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import sharp from "sharp";
import { describe, expect, it } from "vitest";

import { bodyFromId, bodyId, bodyIdOfKey, defaultBodySpec, holdBody, rangesAt, readBody } from "@/features/try-on/body/body-key";
import { parseBodyModel, shapeBody, type BodySpec } from "@/features/try-on/body/body-model";
import { measureBody, SS } from "@/features/try-on/body/profile";

// The sliders' model and drawing against electronic-wardrobe-assets/scripts/body_basis.py's `check`,
// which wrote __fixtures__: two bodies drawn and measured by the Python reference (ADR 0054).
const FIXTURES = fileURLToPath(new URL("./__fixtures__/", import.meta.url));
const file = readFileSync(fileURLToPath(new URL("../../../../public/body/anny-neutral-2.bin", import.meta.url)));
const model = parseBodyModel(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength));

interface Reference {
  readonly body: BodySpec;
  readonly params: Record<string, number>;
  readonly profile: Record<string, unknown> & { readonly collar: number[] };
}
const references = JSON.parse(readFileSync(`${FIXTURES}bodies.json`, "utf8")) as Record<string, Reference>;

async function grey(file: string) {
  const { data, info } = await sharp(file).greyscale().raw().toBuffer({ resolveWithObject: true });
  return { data, width: info.width, channels: info.channels };
}

function iou(a: Uint8Array, b: (p: number) => boolean): number {
  let both = 0;
  let either = 0;
  for (let p = 0; p < a.length; p += 1) {
    const x = a[p] === 1;
    const y = b(p);
    if (x && y) both += 1;
    if (x || y) either += 1;
  }
  return either ? both / either : 1;
}

describe("body sliders (ADR 0054)", () => {
  it.each(Object.keys(references))("makes and measures the %s body as the Python reference does", async (name) => {
    const reference = references[name];
    const shaped = shapeBody(model, reference.body);
    for (const key of ["shoulders", "waist", "hips"]) expect(shaped.params[key as "shoulders"]).toBeCloseTo(reference.params[key], 1);
    const started = performance.now();
    const measured = measureBody(model, shaped.vertices);
    const seconds = (performance.now() - started) / 1000;
    expect(seconds).toBeLessThan(15);
    const { collar, ...landmarks } = reference.profile;
    for (const [key, value] of Object.entries(landmarks)) {
      if (key === "id") continue;
      const got = (measured.profile as unknown as Record<string, unknown>)[key];
      if (Array.isArray(value)) (value as number[]).forEach((v, i) => expect(Math.abs((got as number[])[i] - v)).toBeLessThanOrEqual(1));
      else if (typeof value === "number") expect(Math.abs((got as number) - value), key).toBeLessThanOrEqual(1);
    }
    const worstCollar = Math.max(...collar.map((v, x) => Math.abs(measured.profile.collar[x] - v)));
    expect(worstCollar).toBeLessThanOrEqual(2);
    // The masks: grey 32 body, 64 arm, 128 neck, summed.
    const packed = await grey(`${FIXTURES}${name}-masks.png`);
    const bits = (p: number) => Math.round(packed.data[p * packed.channels] / 32);
    expect(iou(measured.body.data, (p) => (bits(p) & 1) === 1)).toBeGreaterThan(0.995);
    expect(iou(measured.arms.data, (p) => (bits(p) & 2) === 2)).toBeGreaterThan(0.97);
    expect(iou(measured.neck.data, (p) => (bits(p) & 4) === 4)).toBeGreaterThan(0.95);
    // The picture, made smaller as the server does (Lanczos, as PIL's).
    const small = await sharp(measured.front.grey!, { raw: { width: measured.front.width, height: measured.front.height, channels: 1 } })
      .resize(measured.front.width / SS, measured.front.height / SS, { kernel: "lanczos3" })
      .toColourspace("b-w")
      .raw()
      .toBuffer();
    expect(small.length).toBe(768 * 1024);
    const front = await grey(`${FIXTURES}${name}-front.png`);
    let difference = 0;
    for (let p = 0; p < small.length; p += 1) difference += Math.abs(small[p] - front.data[p * front.channels]);
    expect(difference / small.length).toBeLessThan(1.5);
  }, 60_000);

  it("reaches the girths asked for, and says what it reached when it cannot", () => {
    const body = { height: 165, shoulders: 39, waist: 62, hips: 82 };
    const shaped = shapeBody(model, body);
    expect(Math.abs(shaped.measured.shoulders - 39)).toBeLessThan(0.5);
    expect(Math.abs(shaped.measured.waist - 62)).toBeLessThan(0.5);
    expect(Math.abs(shaped.measured.hips - 82)).toBeLessThan(0.5);
    // A girth past what the body can be is held at the nearest it gets, and said so.
    const far = shapeBody(model, { height: 165, shoulders: 20, waist: 62, hips: 82 });
    expect(far.measured.shoulders).toBeGreaterThan(30);
  });

  it("scales the girths' ranges with the height, and holds a body to them in whole centimetres", () => {
    const tall = rangesAt(185);
    const short = rangesAt(150);
    expect(tall.shoulders[1]).toBeGreaterThan(short.shoulders[1]);
    expect(holdBody({ height: 149.6, shoulders: 300, waist: 10, hips: 90.4 })).toEqual({
      height: 150, shoulders: short.shoulders[1], waist: short.waist[0], hips: short.hips[1],
    });
    // The generated defaults are the model's own girths.
    const [shoulders, waist, hips] = model.girths.map(Math.round);
    expect(defaultBodySpec()).toEqual({ height: model.heightCm, shoulders, waist, hips });
  });

  it("names a body in the try-on's key, the default by the mannequin's id alone", () => {
    expect(bodyId(null)).toBe("anny-neutral-2");
    expect(bodyId(defaultBodySpec())).toBe("anny-neutral-2");
    expect(bodyId({ height: 160, shoulders: 38, waist: 62, hips: 80 })).toBe("anny-neutral-2~160-38-62-80");
    expect(bodyFromId("anny-neutral-2~160-38-62-80")).toEqual({ height: 160, shoulders: 38, waist: 62, hips: 80 });
    expect(bodyFromId("anny-neutral-2")).toEqual(defaultBodySpec());
    expect(bodyFromId("other~1-2-3-4")).toBeNull();
    expect(bodyIdOfKey("back4|layers2|anny-neutral-2~160-38-62-80|tops:x@k")).toBe("anny-neutral-2~160-38-62-80");
    expect(bodyIdOfKey("bottoms:x@k")).toBe("anny-neutral-2");
    expect(readBody({ height: 160.4, shoulders: 38, waist: 62, hips: 80 })).toEqual({ height: 160, shoulders: 38, waist: 62, hips: 80 });
    expect(readBody({ height: "tall" })).toBeNull();
  });
});
