import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import sharp from "sharp";
import { describe, expect, it } from "vitest";

import { pieceOnCanvas } from "@/features/try-on/layering/look";
import { frontWidthCm, mannequinMasks, neckMask } from "@/features/try-on/layering/mannequin";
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

  it("reads the mannequin's body and arms, the arms inside the body", async () => {
    const { body, arms } = await mannequinMasks();
    let armPixels = 0;
    let outside = 0;
    for (let i = 0; i < arms.data.length; i += 1) {
      armPixels += arms.data[i];
      if (arms.data[i] && !body.data[i]) outside += 1;
    }
    expect(body.width).toBe(768);
    expect(armPixels).toBeGreaterThan(1000);
    expect(outside).toBe(0);
  });

  it("draws the neck below the chin only", () => {
    const neck = neckMask();
    expect(neck.data[171 * 768 + 380]).toBe(0);
    expect(neck.data[200 * 768 + 380]).toBe(1);
    expect(neck.data[200 * 768 + 300]).toBe(0);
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
