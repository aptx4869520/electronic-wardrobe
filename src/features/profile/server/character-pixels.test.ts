import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { clearBackdrop, isBackdrop, pixelateCharacter } from "@/features/profile/server/character-pixels";

// A white 300×600 picture with a ground shadow and a figure: a dark-outlined box filled with white
// (a white jacket must survive) and a red body.
async function figure(): Promise<Uint8Array> {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="600">
    <rect width="300" height="600" fill="#ffffff"/>
    <ellipse cx="150" cy="560" rx="110" ry="14" fill="#d2d2d2"/>
    <rect x="90" y="80" width="120" height="470" fill="#ffffff" stroke="#111111" stroke-width="10"/>
    <rect x="110" y="300" width="80" height="200" fill="#cc2222"/>
  </svg>`;
  return new Uint8Array(await sharp(Buffer.from(svg)).png().toBuffer());
}

describe("isBackdrop", () => {
  it("takes white and light neutral grey, not colours or dark tones", () => {
    expect(isBackdrop(255, 255, 255)).toBe(true);
    expect(isBackdrop(205, 205, 208)).toBe(true);
    expect(isBackdrop(240, 200, 190)).toBe(false);
    expect(isBackdrop(120, 120, 120)).toBe(false);
  });
});

describe("clearBackdrop", () => {
  it("clears only backdrop joined to the edge", () => {
    // 5×3: white around a dark ring holding one white pixel.
    const W = [255, 255, 255, 255], K = [10, 10, 10, 255];
    const rows = [
      [W, K, K, K, W],
      [W, K, W, K, W],
      [W, K, K, K, W],
    ];
    const rgba = new Uint8Array(rows.flat(2));
    clearBackdrop(rgba, 5, 3);
    const alpha = (x: number, y: number) => rgba[(y * 5 + x) * 4 + 3];
    expect(alpha(0, 0)).toBe(0);
    expect(alpha(4, 2)).toBe(0);
    expect(alpha(1, 1)).toBe(255);
    expect(alpha(2, 1)).toBe(255);
  });
});

describe("pixelateCharacter", () => {
  it("makes a small transparent sprite of the figure, keeping its white inside", async () => {
    const sprite = await pixelateCharacter(await figure(), 112);
    expect(sprite).not.toBeNull();
    const { data, info } = await sharp(sprite!).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    expect(info.height).toBe(112);
    expect(info.width).toBeLessThan(60);
    const pixel = (x: number, y: number) => Array.from(data.subarray((y * info.width + x) * 4, (y * info.width + x) * 4 + 4));
    // The white inside the outline stays opaque; the corners are see-through.
    expect(pixel(Math.floor(info.width / 2), Math.floor(info.height * 0.2))[3]).toBe(255);
    expect(pixel(0, info.height - 1)[3]).toBe(255); // trimmed to the outline, which is opaque
    const colours = new Set<string>();
    for (let i = 0; i < data.length; i += 4) if (data[i + 3]) colours.add(`${data[i]},${data[i + 1]},${data[i + 2]}`);
    expect(colours.size).toBeLessThanOrEqual(32);
  });

  it("drops a ground shadow wider than the figure", async () => {
    const sprite = await pixelateCharacter(await figure(), 112);
    const meta = await sharp(sprite!).metadata();
    // The shadow is 220 px wide in a 300 px picture; the figure's box is 130. Height 112 of ~490 trimmed.
    expect(meta.width).toBeLessThan(40);
  });

  it("returns null for a blank picture or bytes that are not a picture", async () => {
    const blank = new Uint8Array(await sharp({ create: { width: 50, height: 80, channels: 3, background: "#ffffff" } }).png().toBuffer());
    expect(await pixelateCharacter(blank)).toBeNull();
    expect(await pixelateCharacter(new Uint8Array([1, 2, 3]))).toBeNull();
  });
});
