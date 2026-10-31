import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import sharp from "sharp";
import { describe, expect, it } from "vitest";

import { contain, layCanvases, pieceOnCanvas } from "@/features/try-on/layering/look";
import { frontWidthCm, MANNEQUIN, mannequinMasks } from "@/features/try-on/layering/mannequin";
import type { TopMeasurements, TrouserMeasurements } from "@/features/try-on/layering/measurements";
import { innerGap, roundHalfEven, squareFilter, type Mask } from "@/features/try-on/layering/raster";
import { placeTop } from "@/features/try-on/layering/top";
import { placeTrousers } from "@/features/try-on/layering/trousers";
import { warpedMask } from "@/features/try-on/layering/warp";

// The placement against electronic-wardrobe-assets/scripts/real_experiment.py on the owner's 13 hung
// pieces (ADR 0052): __fixtures__ holds each cut-out's mask and the layer the experiment placed from
// it, written by export_layering_fixtures.py.
const FIXTURES = fileURLToPath(new URL("./__fixtures__/", import.meta.url));

interface Piece {
  readonly kind: "top" | "vest" | "trousers";
  readonly measurements: TopMeasurements & TrouserMeasurements;
  readonly cuffY: number | null;
}

const pieces = JSON.parse(readFileSync(`${FIXTURES}pieces.json`, "utf8")) as Record<string, Piece>;

async function readMask(file: string): Promise<Mask> {
  const { data, info } = await sharp(`${FIXTURES}${file}`).greyscale().raw().toBuffer({ resolveWithObject: true });
  const out = new Uint8Array(info.width * info.height);
  for (let i = 0; i < out.length; i += 1) out[i] = data[i * info.channels] > 127 ? 1 : 0;
  return { width: info.width, height: info.height, data: out };
}

function iou(a: Mask, b: Mask): number {
  let both = 0;
  let either = 0;
  for (let i = 0; i < a.data.length; i += 1) {
    if (a.data[i] && b.data[i]) both += 1;
    if (a.data[i] || b.data[i]) either += 1;
  }
  return either ? both / either : 1;
}

describe("layering placement", () => {
  it.each(Object.keys(pieces))("places %s as the experiment does (IoU ≥ 0.98)", async (name) => {
    const piece = pieces[name];
    const cut = await readMask(`${name}-cut.png`);
    const expected = await readMask(`${name}-placed.png`);
    if (piece.kind === "trousers") {
      const layer = await placeTrousers(cut, piece.measurements);
      expect(iou(warpedMask(layer), expected)).toBeGreaterThanOrEqual(0.98);
    } else {
      const placed = await placeTop(cut, piece.measurements, piece.kind === "vest");
      expect(iou(warpedMask(placed.layer), expected)).toBeGreaterThanOrEqual(0.98);
      if (piece.cuffY === null) expect(placed.cuffY).toBeNull();
      else expect(placed.cuffY).toBeCloseTo(piece.cuffY, 0);
    }
  });

  // A piece's stored image is cropped to it on a square with a margin (garment-image-processing.ts);
  // brought back to the mannequin's size, it must place as its photo did.
  it.each(Object.keys(pieces))("places %s from its image as the site stores it (IoU ≥ 0.96)", async (name) => {
    const piece = pieces[name];
    const cut = await readMask(`${name}-cut.png`);
    const expected = await readMask(`${name}-placed.png`);
    const rgba = new Uint8Array(cut.data.length * 4);
    cut.data.forEach((value, i) => rgba.fill(value ? 255 : 0, i * 4, i * 4 + 4));
    const trimmed = await sharp(rgba, { raw: { width: cut.width, height: cut.height, channels: 4 } }).trim().toBuffer({ resolveWithObject: true });
    const side = Math.round(Math.max(trimmed.info.width, trimmed.info.height) * 1.12);
    const stored = await sharp({ create: { width: side, height: side, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
      .composite([{ input: trimmed.data, raw: trimmed.info, gravity: "centre" }])
      .webp({ quality: 85, alphaQuality: 90 })
      .toBuffer();
    const { mask } = await pieceOnCanvas(new Uint8Array(stored));
    const layer = piece.kind === "trousers"
      ? await placeTrousers(mask, piece.measurements)
      : (await placeTop(mask, piece.measurements, piece.kind === "vest")).layer;
    expect(iou(warpedMask(layer), expected)).toBeGreaterThanOrEqual(0.96);
  });

  it("lets a long coat over wide trousers spread to cover them, so no leg stands out past its hem", async () => {
    const piece = async (name: string) => ({
      kind: pieces[name].kind === "trousers" ? ("trousers" as const) : ("top" as const),
      measurements: pieces[name].measurements,
      mask: await readMask(`${name}-cut.png`),
      rgb: new Float32Array(768 * 1024 * 3),
    });
    const { layers } = await layCanvases([await piece("trousers"), await piece("coat")]);
    const [legs, coat] = layers;
    const W = 768;
    const columns = (alpha: Float32Array, y: number) => {
      const xs: number[] = [];
      for (let x = 0; x < W; x += 1) if (alpha[y * W + x] > 0) xs.push(x);
      return xs;
    };
    // The coat's hem: its lowest row still more than half as wide as its widest.
    let hem = 0;
    let widest = 0;
    for (let y = 0; y < 1024; y += 1) widest = Math.max(widest, columns(coat.alpha, y).length);
    for (let y = 0; y < 1024; y += 1) if (columns(coat.alpha, y).length > 0.5 * widest) hem = y;
    const above = columns(coat.alpha, hem - 10);
    const [left, right] = [above[0], above[above.length - 1]];
    let beside = 0;
    let shown = 0;
    for (let y = hem + 1; y < 1024; y += 1) {
      for (const x of columns(legs.alpha, y)) {
        shown += 1;
        if (x < left - 6 || x > right + 6) beside += 1;
      }
    }
    expect(shown).toBeGreaterThan(0); // the cuffs show below the hem
    expect(beside).toBe(0);
  });

  it("opens a coat's front where it is open, showing the shirt under it there", async () => {
    const W = 768;
    const piece = async (name: string, opening: Mask | null = null) => ({
      kind: pieces[name].kind === "trousers" ? ("trousers" as const) : ("top" as const),
      measurements: pieces[name].measurements,
      mask: await readMask(`${name}-cut.png`),
      rgb: new Float32Array(W * 1024 * 3),
      opening,
    });
    // The coat's opening as the experiment marked it on its photo (x, y): its two corners and its bottom.
    const [l, r, b] = [[316, 217], [428, 217], [372, 418]];
    const side = (p: number[], a: number[], c: number[]) => (c[0] - a[0]) * (p[1] - a[1]) - (c[1] - a[1]) * (p[0] - a[0]);
    const data = new Uint8Array(W * 1024);
    for (let y = 200; y < 430; y += 1) {
      for (let x = 300; x < 440; x += 1) {
        const d = [side([x, y], l, b), side([x, y], b, r), side([x, y], r, l)];
        if (d.every((v) => v >= 0) || d.every((v) => v <= 0)) data[y * W + x] = 1;
      }
    }
    const opening: Mask = { width: W, height: 1024, data };
    const closed = await layCanvases([await piece("trousers"), await piece("frog-shirt"), await piece("coat")]);
    const open = await layCanvases([await piece("trousers"), await piece("frog-shirt"), await piece("coat", opening)]);
    // Where the coat now opens, the shirt shows: count the pixels that turned from coat to shirt.
    const [, shirtClosed, coatClosed] = closed.layers;
    const [, shirtOpen, coatOpen] = open.layers;
    let opened = 0;
    let shirtThere = 0;
    for (let i = 0; i < W * 1024; i += 1) {
      if (coatClosed.alpha[i] > 0 && coatOpen.alpha[i] === 0) {
        opened += 1;
        if (shirtOpen.alpha[i] > 0) shirtThere += 1;
      }
    }
    expect(opened).toBeGreaterThan(1500);
    expect(shirtThere / opened).toBeGreaterThan(0.8);
    // The coat only opens, and the shirt is no more cut away than before (beside the coat it still is).
    let grown = 0;
    let cut = 0;
    for (let i = 0; i < W * 1024; i += 1) {
      if (coatOpen.alpha[i] > coatClosed.alpha[i]) grown += 1;
      if (shirtOpen.alpha[i] < shirtClosed.alpha[i]) cut += 1;
    }
    expect(grown).toBe(0);
    expect(cut).toBe(0);
  });

  it("keeps an under-layer inside the top over it, from its collar to its hem, and open where it opens", () => {
    const W = 768;
    const block = (x0: number, x1: number, y0: number, y1: number) => {
      const alpha = new Float32Array(W * 1024);
      for (let y = y0; y < y1; y += 1) alpha.fill(1, y * W + x0, y * W + x1);
      return { rgb: new Float32Array(W * 1024 * 3), alpha };
    };
    // A shirt wider and longer than the coat over it; the coat's body runs from row 200 to row 599.
    const shirt = block(250, 510, 200, 700);
    const coat = block(300, 460, 200, 600);
    const opening: Mask = { width: W, height: 1024, data: new Uint8Array(W * 1024) };
    opening.data[250 * W + 280] = 1;
    contain([shirt, coat], ["top", "top"], [null, opening]);
    expect(shirt.alpha[400 * W + 260]).toBe(0); // beside the coat: hidden
    expect(shirt.alpha[400 * W + 380]).toBe(1); // under the coat: kept
    expect(shirt.alpha[650 * W + 260]).toBe(1); // below the coat's hem: shows
    expect(shirt.alpha[250 * W + 280]).toBe(1); // in the coat's opening: shows
    // Trousers over nothing change nothing.
    const legs = block(300, 460, 500, 900);
    contain([legs], ["trousers"]);
    expect(legs.alpha[800 * W + 310]).toBe(1);
  });

  it("reads the mannequin's body, arms and neck, each inside the body", async () => {
    const { body, arms, neck } = await mannequinMasks();
    let armPixels = 0;
    let outside = 0;
    for (let i = 0; i < arms.data.length; i += 1) {
      armPixels += arms.data[i];
      if ((arms.data[i] || neck.data[i]) && !body.data[i]) outside += 1;
    }
    expect(body.width).toBe(768);
    expect(armPixels).toBeGreaterThan(1000);
    expect(outside).toBe(0);
  });

  it("has the neck below the chin only, and nothing of a top above it", async () => {
    const { neck } = await mannequinMasks();
    const { midX, neckTop, shoulderY, collar } = MANNEQUIN;
    expect(neck.data[(neckTop - 1) * 768 + midX]).toBe(0);
    expect(neck.data[(neckTop + 10) * 768 + midX]).toBe(1);
    expect(neck.data[(neckTop + 10) * 768 + midX - 80]).toBe(0);
    // The collar line: the chin over the neck, lower out along the shoulders, never below them.
    expect(collar[midX]).toBe(neckTop);
    expect(collar[MANNEQUIN.shoulderX[0]]).toBeGreaterThan(neckTop);
    expect(collar[MANNEQUIN.shoulderX[0]]).toBeLessThan(shoulderY + 20);
  });

  it("solves an ellipse's front width from its girth", () => {
    // A circle: girth = π × width.
    expect(frontWidthCm(Math.PI * 20, 1)).toBeCloseTo(20, 3);
    expect(frontWidthCm(90, 1.35)).toBeGreaterThan(90 / Math.PI);
  });

  it("rounds halves to even, as numpy does", () => {
    expect([0.5, 1.5, 2.5, -0.5, 2.4, 2.6].map(roundHalfEven)).toEqual([0, 2, 2, 0, 2, 3]);
  });

  it("finds the gap between two legs, and none without cloth on both sides", () => {
    const row = (pattern: string): Mask => ({ width: pattern.length, height: 1, data: Uint8Array.from(pattern, (c) => (c === "#" ? 1 : 0)) });
    expect(innerGap(row("..####....####.."), 0, 8, 8)).toBe(7);
    expect(innerGap(row("..##########...."), 0, 8, 8)).toBeNull();
  });

  it("erodes and dilates as a square filter", () => {
    const mask: Mask = { width: 5, height: 5, data: new Uint8Array(25) };
    mask.data[12] = 1;
    expect(squareFilter(mask, 3, "max").data.reduce((a, b) => a + b, 0)).toBe(9);
    expect(squareFilter(mask, 3, "min").data.reduce((a, b) => a + b, 0)).toBe(0);
  });
});
