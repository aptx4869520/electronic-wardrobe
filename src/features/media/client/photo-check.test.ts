import { describe, expect, it } from "vitest";
import { checkPixels, photoAdvice } from "@/features/media/client/photo-check";

// A width-by-height picture from a function of the pixel's place, as gray RGBA.
function picture(width: number, height: number, shade: (x: number, y: number) => number): Uint8ClampedArray {
  const rgba = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const value = shade(x, y);
      rgba.set([value, value, value, 255], (y * width + x) * 4);
    }
  }
  return rgba;
}

describe("photo check (ADR 0099)", () => {
  it("finds a bright, sharp photo fine", () => {
    const sharp = picture(64, 64, (x, y) => ((Math.floor(x / 4) + Math.floor(y / 4)) % 2 ? 230 : 120));
    expect(checkPixels(sharp, 64, 64)).toEqual({ dark: false, blurred: false });
    expect(photoAdvice(checkPixels(sharp, 64, 64))).toBeNull();
  });

  it("calls a dim photo dark, and a flat one blurred", () => {
    expect(checkPixels(picture(64, 64, () => 30), 64, 64)).toEqual({ dark: true, blurred: true });
    const smooth = picture(64, 64, (x) => 120 + x);
    expect(checkPixels(smooth, 64, 64)).toEqual({ dark: false, blurred: true });
    expect(photoAdvice({ dark: false, blurred: true })).toMatch(/blurred/);
  });
});
