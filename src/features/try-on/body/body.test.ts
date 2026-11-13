import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import sharp from "sharp";
import { describe, expect, it } from "vitest";

import { bodyFromId, bodyId, bodyIdOfKey, defaultBodySpec, holdBody, rangesAt, readBody } from "@/features/try-on/body/body-key";
import { buildBody, parseBodyModel, shapeBody, type BodySpec } from "@/features/try-on/body/body-model";
import { measureBody, SS } from "@/features/try-on/body/profile";

// The sliders' model and drawing against electronic-wardrobe-assets/scripts/body_basis.py's `check`,
// which wrote __fixtures__: two bodies drawn and measured by the Python reference (ADR 0054).
const FIXTURES = fileURLToPath(new URL("./__fixtures__/", import.meta.url));
const file = readFileSync(fileURLToPath(new URL("../../../../public/body/studio-neutral-v15.bin", import.meta.url)));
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
    const body = { height: 165, shoulders: 39, chest: 90, waist: 62, hips: 90 };
    const shaped = shapeBody(model, body);
    expect(Math.abs(shaped.measured.shoulders - 39)).toBeLessThan(0.5);
    expect(Math.abs(shaped.measured.waist - 62)).toBeLessThan(0.5);
    expect(Math.abs(shaped.measured.hips - 90)).toBeLessThan(0.5);
    // A girth past what the body can be is held at the nearest it gets, and said so.
    const far = shapeBody(model, { height: 165, shoulders: 20, chest: 90, waist: 62, hips: 90 });
    expect(far.measured.shoulders).toBeGreaterThan(20);
    expect(far.params.shoulders).toBe(model.params.shoulders.knots[0]);
  });

  it("keeps girths independent of height and holds inputs to tested limits", () => {
    const tall = rangesAt(200);
    const short = rangesAt(145);
    expect(tall).toEqual(short);
    expect(tall.chest).toEqual([72, 124]);
    expect(holdBody({ height: 144.6, shoulders: 300, chest: 300, waist: 10, hips: 300 })).toEqual({
      height: 145, shoulders: short.shoulders[1], chest: short.chest[1], waist: short.waist[0], hips: short.hips[1],
    });
    // The generated defaults are the model's own girths.
    const [shoulders, waist, hips, chest] = model.girths.map(Math.round);
    expect(defaultBodySpec()).toEqual({ height: model.heightCm, shoulders, chest, waist, hips });
  });

  it("changes chest circumference independently and names the change in the cache key", () => {
    const base = { ...defaultBodySpec(), height: 170, shoulders: 40, chest: 88, waist: 74, hips: 98 };
    const fuller = { ...base, chest: 108 };
    const a = shapeBody(model, base);
    const b = shapeBody(model, fuller);
    expect(Math.abs(a.measured.chest - 88)).toBeLessThan(.5);
    expect(Math.abs(b.measured.chest - 108)).toBeLessThan(.5);
    expect(Math.abs(b.measured.waist - a.measured.waist)).toBeLessThan(.5);
    expect(Math.abs(b.measured.hips - a.measured.hips)).toBeLessThan(.5);
    expect(bodyId(base)).not.toBe(bodyId(fuller));
    expect(bodyFromId(bodyId(fuller))).toEqual(fuller);
  });

  it("keeps short/full and tall/slim measurements reachable without height-based restrictions", () => {
    for (const body of [
      { height: 145, shoulders: 40, chest: 120, waist: 112, hips: 128 },
      { height: 200, shoulders: 44, chest: 94, waist: 76, hips: 96 },
      { height: 175, shoulders: 46, chest: 124, waist: 112, hips: 126 },
      { height: 145, shoulders: 46, chest: 124, waist: 112, hips: 126 },
      { height: 200, shoulders: 32, chest: 72, waist: 56, hips: 78 },
      { height: 145, shoulders: 32, chest: 72, waist: 56, hips: 78 },
      { height: 200, shoulders: 46, chest: 124, waist: 112, hips: 126 },
    ]) {
      const got = shapeBody(model, body).measured;
      for (const key of ["shoulders", "chest", "waist", "hips"] as const) {
        expect(Math.abs(got[key] - body[key]), `${body.height}/${key}`).toBeLessThan(.6);
      }
    }
  });

  it("accepts old four-measurement payloads and rejects invalid supplied chest values", () => {
    expect(bodyFromId("studio-neutral-v15~175-40-74-98")).toEqual({ height: 175, shoulders: 40, chest: defaultBodySpec().chest, waist: 74, hips: 98 });
    expect(readBody({ height: 175, shoulders: 40, waist: 74, hips: 98 })?.chest).toBe(defaultBodySpec().chest);
    expect(readBody({ height: 175, shoulders: 40, chest: "bad", waist: 74, hips: 98 })).toBeNull();
    expect(readBody({ height: 175, shoulders: 40, chest: Infinity, waist: 74, hips: 98 })).toBeNull();
  });

  it("names a body in the try-on's key, the default by the mannequin's id alone", () => {
    expect(bodyId(null)).toBe("studio-neutral-v15");
    expect(bodyId(defaultBodySpec())).toBe("studio-neutral-v15");
    expect(bodyId({ height: 160, shoulders: 38, chest: 88, waist: 62, hips: 86 })).toBe("studio-neutral-v15~160-38-88-62-86");
    expect(bodyFromId("studio-neutral-v15~160-38-88-62-86")).toEqual({ height: 160, shoulders: 38, chest: 88, waist: 62, hips: 86 });
    expect(bodyFromId("studio-neutral-v15")).toEqual(defaultBodySpec());
    expect(bodyFromId("other~1-2-3-4")).toBeNull();
    expect(bodyIdOfKey("back4|layers2|studio-neutral-v15~160-38-88-62-86|tops:x@k")).toBe("studio-neutral-v15~160-38-88-62-86");
    expect(bodyIdOfKey("bottoms:x@k")).toBe("studio-neutral-v15");
    expect(readBody({ height: 160.4, shoulders: 38, chest: 88, waist: 62, hips: 86 })).toEqual({ height: 160, shoulders: 38, chest: 88, waist: 62, hips: 86 });
    expect(readBody({ height: "tall" })).toBeNull();
  });
  it("preserves the original hand geometry and keeps each hand rigid across size changes", () => {
    const obj = readFileSync(fileURLToPath(new URL("../../../../tools/mannequin/studio-neutral-v10.obj", import.meta.url)), "utf8");
    const points = obj.split("\n").filter((line) => line.startsWith("v ")).map((line) => line.trim().split(/\s+/).slice(1).map(Number));
    const floor = Math.min(...points.map((p) => p[2]));
    const height = Math.max(...points.map((p) => p[2])) - floor;
    const source = points.map(([x, y, z]) => [x * 1.75 / height, y * 1.75 / height, (z - floor) * 1.75 / height]);
    const hands = [-1, 1].map((side) => source.flatMap(([x, , z], i) => side * x > .175 && z / 1.75 < .535 && z / 1.75 > .40 ? [i] : []));
    for (const ids of hands) {
      expect(ids.length).toBeGreaterThan(1000);
      let sourceError = 0;
      for (const i of ids) for (let c = 0; c < 3; c += 1) sourceError = Math.max(sourceError, Math.abs(model.base[i * 3 + c] - source[i][c]));
      expect(sourceError).toBeLessThan(1e-6);
    }
    for (const body of [
      { height: 175, shoulders: 46, chest: 120, waist: 100, hips: 110 },
      { height: 145, shoulders: 46, chest: 124, waist: 112, hips: 126 },
      { height: 200, shoulders: 32, chest: 72, waist: 56, hips: 78 },
    ]) {
      const { vertices } = shapeBody(model, body);
      for (const ids of hands) {
        const anchor = ids[0];
        let error = 0;
        for (const i of ids) for (let c = 0; c < 3; c += 1) {
          const relative = (vertices[i * 3 + c] - vertices[anchor * 3 + c]) * 175 / body.height;
          error = Math.max(error, Math.abs(relative - (source[i][c] - source[anchor][c])));
        }
        expect(error).toBeLessThan(2e-5);
      }
    }
  });

  it("keeps the hip measurement region fixed when only the waist changes", () => {
    const body = { height: 175, shoulders: 42, chest: 94, waist: 70, hips: 98 };
    const a = shapeBody(model, body);
    const b = shapeBody(model, { ...body, waist: 110 });
    expect(Math.abs(b.measured.waist - 110)).toBeLessThan(.5);
    expect(Math.abs(b.measured.hips - a.measured.hips)).toBeLessThan(.1);
    // Adjacent vertices may move to retain a curved hip transition. The tape itself
    // remains independent; freezing a whole slab previously created a straight side.
    expect(Math.abs(a.measured.hips - 98)).toBeLessThan(.1);
    expect(Math.abs(b.measured.hips - 98)).toBeLessThan(.1);

  });

  it("keeps dragged and released meshes consistent across combined dimensions", () => {
    for (const body of [
      { height: 175, shoulders: 46, chest: 120, waist: 110, hips: 125 },
      { height: 145, shoulders: 40, chest: 120, waist: 112, hips: 128 },
    ]) {
      const quick = shapeBody(model, body, { refine: false }).vertices;
      const settled = shapeBody(model, body).vertices;
      let max = 0;
      for (let i = 0; i < quick.length; i += 1) max = Math.max(max, Math.abs(quick[i] - settled[i]));
      expect(max).toBeLessThan(.001);
    }
  });

  it("keeps a proportional torso expansion continuous between all three tape levels", () => {
    const factor = 1.25;
    // Test the common ratio field itself: keeping shoulder width fixed while solving
    // three tape measurements also changes the arm pose and is not a uniform dilation.
    const common = (factor - 1) / .30;
    const vertices = buildBody(model, { shoulders: 0, waist: common, hips: common, chest: common });
    const reference = buildBody(model, { shoulders: 0, waist: 0, hips: 0, chest: 0 });
    let checked = 0;
    let worst = 0;
    for (let i = 0; i < model.jointsStart; i += 1) {
      const x = reference[i * 3];
      const h = model.base[i * 3 + 2] / 1.75;
      // The mid-trunk surface: this includes the gaps between measurement plateaus,
      // where the old independent bulges left fixed bands despite equal expansion.
      if (h < .585 || h > .735 || Math.abs(x) < .01 || Math.abs(x) > .08) continue;
      checked += 1;
      worst = Math.max(worst, Math.abs(vertices[i * 3] / x - factor));
    }
    expect(checked).toBeGreaterThan(500);
    // Chest tape includes the blended shoulder boundary; allow 1% local scale variation,
    // while still rejecting fixed rings (which previously missed expansion by over 10%).
    expect(worst / factor).toBeLessThan(.01);
  });

  it("avoids isolated edge stretching at the shoulder/arm join while sweeping shoulder width", () => {
    const neutral = shapeBody(model, { height: 175, shoulders: 36, chest: 94, waist: 85, hips: 100 }).vertices;
    const edges: [number, number, number][] = [];
    for (let f = 0; f < model.faces.length; f += 3) {
      for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) {
        const i = model.faces[f + a];
        const j = model.faces[f + b];
        const h = (model.base[i * 3 + 2] + model.base[j * 3 + 2]) / 2 / 1.75;
        const x = (model.base[i * 3] + model.base[j * 3]) / 2;
        if (h < .73 || h > .87 || Math.abs(x) < .10) continue;
        const length = Math.hypot(...[0, 1, 2].map((c) => neutral[i * 3 + c] - neutral[j * 3 + c]));
        if (length > 1e-7) edges.push([i, j, length]);
      }
    }
    expect(edges.length).toBeGreaterThan(1000);
    for (const shoulders of [32, 35, 38, 41, 44, 46]) {
      const v = shapeBody(model, { height: 175, shoulders, chest: 94, waist: 85, hips: 100 }).vertices;
      let maxStretch = 0;
      for (const [i, j, length] of edges) {
        const stretched = Math.hypot(...[0, 1, 2].map((c) => v[i * 3 + c] - v[j * 3 + c]));
        maxStretch = Math.max(maxStretch, stretched / length);
      }
      // A hard arm/body mask used to pull adjacent millimetre-scale vertices apart into strips.
      // This bounds the local stretch, in addition to measuring the requested shoulder width.
      expect(maxStretch).toBeLessThan(3);
    }
  });

  it("keeps a positive display gap below the axilla when the shoulder points are narrow", () => {
    const surface = model.surface;
    expect(surface).toBeDefined();
    if (!surface) throw new Error("Missing connected torso surface");
    for (const body of [
      { height: 171, shoulders: 32, chest: 72, waist: 56, hips: 78 },
      { height: 183, shoulders: 34, chest: 72, waist: 65, hips: 82 },
      { height: 175, shoulders: 32, chest: 110, waist: 105, hips: 115 },
    ]) {
      const shaped = shapeBody(model, body);
      let smallest = Infinity;
      let checked = 0;
      for (let lo = .60; lo < .70; lo += .02) {
        let trunk = -Infinity;
        let arm = Infinity;
        for (let i = 0; i < model.jointsStart; i += 1) {
          const h = shaped.vertices[i * 3 + 2] / (body.height / 100);
          if (h < lo || h >= lo + .02) continue;
          const x = Math.abs(shaped.vertices[i * 3]) * 175 / body.height;
          if (surface.arrays.arm[i] < .01) trunk = Math.max(trunk, x);
          if (surface.arrays.arm[i] > .99) { arm = Math.min(arm, x); checked += 1; }
        }
        smallest = Math.min(smallest, arm - trunk);
      }
      expect(checked).toBeGreaterThan(100);
      expect(smallest).toBeGreaterThan(.012);
    }
  });

  it("keeps the rendered default trunk close to the owner's approved source", () => {
    const obj = readFileSync(fileURLToPath(new URL("../../../../tools/mannequin/studio-neutral-v10.obj", import.meta.url)), "utf8");
    const source = obj.split("\n").filter((line) => line.startsWith("v ")).map((line) => line.trim().split(/\s+/).slice(1).map(Number));
    const floor = Math.min(...source.map((p) => p[2]));
    const scale = 1.75 / (Math.max(...source.map((p) => p[2])) - floor);
    const vertices = shapeBody(model, defaultBodySpec()).vertices;
    let count = 0;
    let squared = 0;
    let maximum = 0;
    for (let i = 0; i < model.jointsStart; i += 1) {
      if ((model.surface?.arrays.arm[i] ?? 0) > .01) continue;
      const original = [source[i][0] * scale, source[i][1] * scale, (source[i][2] - floor) * scale];
      const distance = Math.hypot(...original.map((v, c) => vertices[i * 3 + c] - v));
      count += 1;
      squared += distance * distance;
      maximum = Math.max(maximum, distance);
    }
    expect(count).toBeGreaterThan(10_000);
    expect(Math.sqrt(squared / count)).toBeLessThan(.0015);
    expect(maximum).toBeLessThan(.006);
  });

  it("preserves the approved head/neck silhouette and a broad, nondegenerate crown", () => {
    const obj = readFileSync(fileURLToPath(new URL("../../../../tools/mannequin/studio-neutral-v10.obj", import.meta.url)), "utf8");
    const source = obj.split("\n").filter((line) => line.startsWith("v ")).map((line) => line.trim().split(/\s+/).slice(1).map(Number));
    const floor = Math.min(...source.map((p) => p[2]));
    const scale = 1.75 / (Math.max(...source.map((p) => p[2])) - floor);
    let points = 0;
    let worst = 0;
    let crownWidth = 0;
    for (let i = 0; i < model.jointsStart; i += 1) {
      const z = model.base[i * 3 + 2];
      if (z < 1.75 * .86) continue;
      points += 1;
      const original = [source[i][0] * scale, source[i][1] * scale, (source[i][2] - floor) * scale];
      for (let axis = 0; axis < 3; axis += 1) worst = Math.max(worst, Math.abs(model.base[i * 3 + axis] - original[axis]));
      if (z > 1.75 * .985) crownWidth = Math.max(crownWidth, Math.abs(model.base[i * 3]));
    }
    expect(points).toBeGreaterThan(100);
    expect(worst).toBeLessThan(.006);
    expect(crownWidth * 2).toBeGreaterThan(.06);
    // A rounded crown must not collapse equal-height source vertices into one pole.
    let triangles = 0;
    for (let f = 0; f < model.faces.length; f += 3) {
      const ids = [model.faces[f], model.faces[f + 1], model.faces[f + 2]];
      if (ids.some((i) => model.base[i * 3 + 2] < 1.75 * .92)) continue;
      triangles += 1;
      const a = [0, 1, 2].map((c) => model.base[ids[1] * 3 + c] - model.base[ids[0] * 3 + c]);
      const b = [0, 1, 2].map((c) => model.base[ids[2] * 3 + c] - model.base[ids[0] * 3 + c]);
      const area = Math.hypot(a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]) / 2;
      expect(area).toBeGreaterThan(1e-12);
    }
    expect(triangles).toBeGreaterThan(100);
  });

});
