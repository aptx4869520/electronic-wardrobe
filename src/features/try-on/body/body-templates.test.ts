import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";
import { bodyFromId, bodyId, bodyIdOfKey, defaultBodySpec, holdBody, readBody } from "@/features/try-on/body/body-key";
import { BODY_MODEL_ASSET, BODY_TEMPLATE_IDS, bodyForTemplate } from "@/features/try-on/body/body-templates";
import { parseBodyModel, shapeBody, type BodySpec } from "@/features/try-on/body/body-model";
import { measureBody, SS } from "@/features/try-on/body/profile";
import { bodyMannequinsFrom } from "@/features/try-on/server/draw-body-mannequin";

// Heavy image and body work: past 5 s when the machine is busy running every file at once.
vi.setConfig({ testTimeout: 20_000 });

function load(name: string) {
  const file = readFileSync(fileURLToPath(new URL(`../../../../public/body/${name}`, import.meta.url)));
  return parseBodyModel(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength));
}
const model = load(BODY_MODEL_ASSET);
const reference = load("studio-neutral-v15.bin");
const fixtures = fileURLToPath(new URL("./__fixtures__/templates/", import.meta.url));
const refs = JSON.parse(readFileSync(`${fixtures}references.json`, "utf8")) as Record<string, {
  body: BodySpec; params: Record<string, number>; profile: Record<string, unknown>;
}>;
const measurements = ["shoulders", "chest", "waist", "hips"] as const;

function distance(a: ArrayLike<number>, b: ArrayLike<number>) {
  let max = 0;
  for (let i = 0; i < a.length; i += 1) max = Math.max(max, Math.abs(a[i] - b[i]));
  return max;
}

describe("additive body templates", () => {
  it("keeps the original shape, sliders, identity and result unchanged", () => {
    expect(bodyForTemplate("reference")).toEqual(defaultBodySpec());
    const bodies = [defaultBodySpec(), { height: 175, shoulders: 40, chest: 98, waist: 80, hips: 100 }];
    for (const body of bodies) {
      expect(distance(shapeBody(model, body).vertices, shapeBody(reference, body).vertices)).toBe(0);
    }
    const before = shapeBody(model, defaultBodySpec()).vertices;
    for (const id of BODY_TEMPLATE_IDS) shapeBody(model, bodyForTemplate(id));
    expect(distance(shapeBody(model, defaultBodySpec()).vertices, before)).toBe(0);
    expect(bodyId(bodyForTemplate("reference"))).toBe(bodyId(null));
  });

  it.each(BODY_TEMPLATE_IDS)("switches to the %s preset with independent, baked geometry", (id) => {
    const body = bodyForTemplate(id);
    expect(body.template).toBe(id);
    expect(holdBody(body)).toEqual(body);
    const shaped = shapeBody(model, body);
    for (const k of measurements) expect(Math.abs(shaped.measured[k] - body[k]), k).toBeLessThan(.2);
    expect(shaped.measured.template).toBe(id);
    const { template, ...sizes } = body;
    expect(template).toBe(id);
    expect(distance(shaped.vertices, shapeBody(model, sizes).vertices)).toBeGreaterThan(.002);
    expect(model.templates?.[id]?.delta.length).toBe(model.base.length);
  });

  it.each(BODY_TEMPLATE_IDS)("preserves the %s template while sliders refine measurements", (id) => {
    const base = bodyForTemplate(id);
    for (const k of measurements) {
      const body = holdBody({ ...base, [k]: base[k] + (k === "shoulders" ? 2 : 8) });
      const shaped = shapeBody(model, body);
      expect(shaped.measured.template).toBe(id);
      for (const m of measurements) expect(Math.abs(shaped.measured[m] - body[m]), m).toBeLessThan(.3);
      const quick = shapeBody(model, body, { refine: false });
      expect(distance(quick.vertices, shaped.vertices)).toBeLessThan(.001);
    }
    for (const height of [165, 185]) {
      const body = { ...base, height };
      const shaped = shapeBody(model, body);
      expect(shaped.measured.height).toBe(height);
      expect(shaped.measured.template).toBe(id);
      for (const k of measurements) expect(Math.abs(shaped.measured[k] - body[k]), k).toBeLessThan(.3);
    }
  });

  it.each(BODY_TEMPLATE_IDS)("protects the head and hand geometry in the %s target", (id) => {
    const vertices = shapeBody(model, bodyForTemplate(id)).vertices;
    const arms = model.surface!.arrays.arm;
    let headError = 0;
    for (let i = 0; i < model.jointsStart; i += 1) {
      if (model.base[i * 3 + 2] < 1.75 * .88) continue;
      for (let axis = 0; axis < 3; axis += 1) headError = Math.max(headError, Math.abs(vertices[i * 3 + axis] - model.base[i * 3 + axis]));
    }
    expect(headError).toBeLessThan(2e-5);
    for (const side of [-1, 1]) {
      const ids: number[] = [];
      for (let i = 0; i < model.jointsStart; i += 1) {
        const h = model.base[i * 3 + 2] / 1.75;
        if (arms[i] > .99 && h > .40 && h < .535 && model.base[i * 3] * side > .175) ids.push(i);
      }
      expect(ids.length).toBeGreaterThan(1000);
      let error = 0;
      for (const i of ids) for (let axis = 0; axis < 3; axis += 1) {
        error = Math.max(error, Math.abs((vertices[i * 3 + axis] - vertices[ids[0] * 3 + axis]) - (model.base[i * 3 + axis] - model.base[ids[0] * 3 + axis])));
      }
      expect(error).toBeLessThan(2e-5);
    }
    let smallest = Infinity;
    for (let f = 0; f < model.faces.length; f += 3) {
      const [i, j, k] = [model.faces[f], model.faces[f + 1], model.faces[f + 2]];
      const a = [0, 1, 2].map((c) => vertices[j * 3 + c] - vertices[i * 3 + c]);
      const b = [0, 1, 2].map((c) => vertices[k * 3 + c] - vertices[i * 3 + c]);
      const area = Math.hypot(a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]) / 2;
      smallest = Math.min(smallest, area);
    }
    expect(Number.isFinite(smallest)).toBe(true);
    expect(smallest).toBeGreaterThan(1e-12);
  });

  it("round-trips type and sizes through share links, requests and cache identity", () => {
    const same = { height: 175, shoulders: 40, chest: 96, waist: 80, hips: 100 };
    const ids = BODY_TEMPLATE_IDS.map((template) => bodyId({ ...same, template }));
    expect(new Set(ids).size).toBe(BODY_TEMPLATE_IDS.length);
    for (const template of BODY_TEMPLATE_IDS) {
      const body = { ...same, template };
      const id = bodyId(body);
      expect(bodyFromId(id)).toEqual(body);
      expect(readBody(body)).toEqual(body);
      expect(bodyIdOfKey(`back4|layers2|${id}|tops:x@k`)).toBe(id);
      expect(bodyFromId(`${bodyId(null)}~${id.split("~")[1]}`)).toEqual(body);
    }
    expect(readBody({ ...same, template: "unknown" })).toBeNull();
    expect(bodyFromId(`${bodyId(null)}~175-40-96-80-100-t1-unknown`)).toBeNull();
    expect(bodyFromId(`${bodyId(null)}~175-40-96-80-100-t3-straight`)).toBeNull();
    expect(bodyFromId(`${bodyId(null)}~175-40-96-80-100`)).toEqual(same);
  });

  it.each(BODY_TEMPLATE_IDS)("matches the independent Python %s picture, masks and measurements", async (id) => {
    const ref = refs[id];
    const shaped = shapeBody(model, ref.body);
    const got = measureBody(model, shaped.vertices);
    for (const [key, value] of Object.entries(ref.params)) expect(shaped.params[key as "waist"]).toBeCloseTo(value, 1);
    for (const [key, value] of Object.entries(ref.profile)) {
      if (key === "id" || key === "collar") continue;
      const actual = (got.profile as unknown as Record<string, unknown>)[key];
      if (typeof value === "number") expect(Math.abs((actual as number) - value), key).toBeLessThanOrEqual(1);
      if (Array.isArray(value)) value.forEach((v, i) => expect(Math.abs((actual as number[])[i] - v)).toBeLessThanOrEqual(1));
    }
    const small = await sharp(got.front.grey!, { raw: { width: got.front.width, height: got.front.height, channels: 1 } })
      .resize(got.front.width / SS, got.front.height / SS, { kernel: "lanczos3" }).toColourspace("b-w").raw().toBuffer();
    const expected = await sharp(`${fixtures}${id}-front.png`).greyscale().removeAlpha().raw().toBuffer();
    let error = 0;
    for (let i = 0; i < small.length; i += 1) error += Math.abs(small[i] - expected[i]);
    expect(error / small.length).toBeLessThan(1.5);
    const packed = await sharp(`${fixtures}${id}-masks.png`).greyscale().removeAlpha().raw().toBuffer();
    for (const [mask, bit] of [[got.body, 1], [got.arms, 2], [got.neck, 4]] as const) {
      let intersection = 0; let union = 0;
      for (let i = 0; i < mask.data.length; i += 1) {
        const a = mask.data[i] === 1; const b = (Math.round(packed[i] / 32) & bit) !== 0;
        if (a && b) intersection += 1;
        if (a || b) union += 1;
      }
      expect(intersection / union).toBeGreaterThan(.95);
    }
  }, 60_000);

  it("keeps saved revision-1 shapes byte-identical while offering distinct revision-2 shapes", () => {
    const old = load("studio-neutral-v15-types-v1.bin");
    const oldRefs = JSON.parse(readFileSync(`${fixtures}references.json`, "utf8")) as typeof refs;
    for (const id of BODY_TEMPLATE_IDS) {
      const previous = oldRefs[id].body;
      expect(distance(shapeBody(model, previous).vertices, shapeBody(old, previous).vertices)).toBe(0);
      const current = bodyForTemplate(id);
      expect(current.templateRevision).toBe(2);
      expect(bodyId(current)).toContain(`-t2-${id}`);
      expect(bodyFromId(bodyId(current))).toEqual(current);
      expect(readBody(current)).toEqual(current);
      expect(bodyIdOfKey(`layers2|${bodyId(current)}|tops:x`)).toBe(bodyId(current));
      expect(bodyId({ ...current, templateRevision: 1 })).not.toBe(bodyId(current));
    }
    expect(readBody({ ...bodyForTemplate("upper"), templateRevision: 3 })).toBeNull();
  });

  it.each(BODY_TEMPLATE_IDS)("preserves the style-first %s sculpture when adding measured controls", async (id) => {
    const dir = fileURLToPath(new URL("./__fixtures__/templates-v2/", import.meta.url));
    const ref = (JSON.parse(readFileSync(`${dir}references.json`, "utf8")) as typeof refs)[id];
    const file = readFileSync(`${dir}${id}-sculpt.npy`);
    const version = file[6];
    const header = version === 1 ? file.readUInt16LE(8) : file.readUInt32LE(8);
    const start = (version === 1 ? 10 : 12) + header;
    const authored = new Float64Array(file.buffer.slice(file.byteOffset + start, file.byteOffset + file.length));
    const shaped = shapeBody(model, bodyForTemplate(id));
    expect(authored.length).toBe(shaped.vertices.length);
    let max = 0;
    for (let i = 0; i < authored.length; i += 3) max = Math.max(max, Math.hypot(...[0, 1, 2].map((c) => authored[i + c] - shaped.vertices[i + c])));
    expect(max).toBeLessThan(.002);
    for (const k of measurements) expect(Math.abs(shaped.measured[k] - ref.body[k])).toBeLessThan(.2);
    const got = measureBody(model, shaped.vertices);
    const small = await sharp(got.front.grey!, { raw: { width: got.front.width, height: got.front.height, channels: 1 } })
      .resize(got.front.width / SS, got.front.height / SS, { kernel: "lanczos3" }).toColourspace("b-w").raw().toBuffer();
    const expected = await sharp(`${dir}${id}-front.png`).greyscale().removeAlpha().raw().toBuffer();
    let error = 0;
    for (let i = 0; i < small.length; i += 1) error += Math.abs(small[i] - expected[i]);
    expect(error / small.length).toBeLessThan(1.5);
    const packed = await sharp(`${dir}${id}-masks.png`).greyscale().removeAlpha().raw().toBuffer();
    for (const [mask, bit] of [[got.body, 1], [got.arms, 2], [got.neck, 4]] as const) {
      let intersection = 0; let union = 0;
      for (let i = 0; i < mask.data.length; i += 1) {
        const a = mask.data[i] === 1; const b = (Math.round(packed[i] / 32) & bit) !== 0;
        if (a && b) intersection += 1;
        if (a || b) union += 1;
      }
      expect(intersection / union, `${id}/${bit}`).toBeGreaterThan(.95);
    }
  }, 60_000);

  it("draws and caches the selected template on the server without invoking paid try-on", async () => {
    const source = bodyMannequinsFrom(() => Promise.resolve(model));
    const id = bodyId(bodyForTemplate("abdomen"));
    const a = await source(id);
    const b = await source(id);
    expect(a).toBe(b);
    expect(a.id).toBe(id);
    expect(a.profile.id).toBe(id);
    expect(a.front[0]).toBe(0xff);
    expect(a.front[1]).toBe(0xd8);
    expect(a.profile.pxPerCm).toBe(4.5);
  }, 60_000);
});
