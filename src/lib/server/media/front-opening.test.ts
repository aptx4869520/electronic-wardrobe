import sharp from "sharp";
import { describe, expect, it } from "vitest";

import { openingPng, openingRect } from "@/lib/server/media/front-opening";
import { closeUpBox, openingInput, readOpening } from "@/lib/server/media/front-opening-model";

describe("front opening (ADR 0053 addendum)", () => {
  it("reads the model's answer into pixels, tells closed from unreadable", () => {
    expect(readOpening('```json\n{"open": true, "left": [200, 300], "right": [200, 600], "bottom": [400, 450]}\n```', 1000, 2000))
      .toEqual({ left: [300, 400], right: [600, 400], bottom: [450, 800] });
    expect(readOpening('{"open": false}', 1000, 1000)).toBe("closed");
    expect(readOpening('{"left": [1, 2]}', 1000, 1000)).toBeNull();
    expect(readOpening("no idea", 1000, 1000)).toBeNull();
  });

  it("reads a close-up's answer back into the whole image", () => {
    const box = { left: 100, top: 50, width: 200, height: 400 };
    expect(readOpening('{"left": [0, 0], "right": [0, 1000], "bottom": [1000, 500]}', 1000, 1000, box))
      .toEqual({ left: [100, 50], right: [300, 50], bottom: [200, 450] });
  });

  it("takes a close-up around the marks, inside the image", () => {
    const box = closeUpBox({ x0: 300, y0: 200, x1: 600, y1: 400 }, 1000, 1000);
    expect(box.left).toBeLessThanOrEqual(300);
    expect(box.left + box.width).toBeGreaterThanOrEqual(600);
    expect(box.top + box.height).toBeGreaterThanOrEqual(400);
    const edge = closeUpBox({ x0: 0, y0: 0, x1: 100, y1: 100 }, 120, 120);
    expect([edge.left, edge.top]).toEqual([0, 0]);
    expect(edge.left + edge.width).toBeLessThanOrEqual(120);
  });

  it("sends the piece on white, whole or cropped to the close-up", async () => {
    const piece = new Uint8Array(await sharp({ create: { width: 400, height: 600, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).png().toBuffer());
    const whole = await openingInput(piece);
    const closeUp = await openingInput(piece, { left: 100, top: 100, width: 150, height: 120 });
    const picture = async (input: Record<string, unknown>) =>
      sharp(Buffer.from(String((input.images as string[])[0]).split(",")[1], "base64")).raw().toBuffer({ resolveWithObject: true });
    const a = await picture(whole);
    const b = await picture(closeUp);
    expect([a.info.width, a.info.height]).toEqual([400, 600]);
    expect([b.info.width, b.info.height]).toEqual([150, 120]);
    expect(a.data[0]).toBeGreaterThan(240); // transparent became white
    expect(String(closeUp.prompt)).toMatch(/close-up/);
    expect(String(whole.prompt)).not.toMatch(/close-up/);
  });

  it("keeps an opening as a mask the size of the image, a little narrower; a closed one as one pixel", async () => {
    const png = await openingPng({ left: [100, 100], right: [300, 100], bottom: [200, 400] }, 400, 600);
    const { data, info } = await sharp(png).greyscale().raw().toBuffer({ resolveWithObject: true });
    expect([info.width, info.height]).toEqual([400, 600]);
    const at = (x: number, y: number) => data[(y * info.width + x) * info.channels];
    expect(at(200, 200)).toBeGreaterThan(127); // inside
    expect(at(50, 50)).toBeLessThan(128); // outside
    expect(at(104, 102)).toBeLessThan(128); // the marked corner itself is left out: narrowed
    const rect = await openingRect(png);
    expect(rect?.x0).toBeGreaterThan(100);
    expect(rect?.x1).toBeLessThan(300);
    expect(rect?.y1).toBeGreaterThan(390);
    const closed = await openingPng(null, 400, 600);
    expect([(await sharp(closed).metadata()).width, (await sharp(closed).metadata()).height]).toEqual([1, 1]);
    expect(await openingRect(closed)).toBeNull();
  });
});
