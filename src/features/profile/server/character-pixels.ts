import sharp from "sharp";
import { CHARACTER_COLOURS, CHARACTER_GRID_HEIGHT } from "@/features/profile/character-style";

// The model's picture made into a true pixel sprite (ADR 0092): trimmed, snapped to the grid by nearest
// neighbour, cut to a few colours, and the background (white, or the light grey of a ground shadow) that
// touches the edges made transparent, then trimmed again and set on the grid's full height. Null when
// there is no figure in it.
const MAX_INPUT_PIXELS = 40_000_000;

// Near white, or a light grey with little colour: the backdrop and the shadow under the feet.
export function isBackdrop(r: number, g: number, b: number): boolean {
  const light = Math.min(r, g, b);
  return light >= 228 || (light >= 175 && Math.max(r, g, b) - light <= 14);
}

// Clears every backdrop pixel joined to the image's edge; the figure's dark outline stops the fill.
export function clearBackdrop(rgba: Uint8Array, width: number, height: number): void {
  const seen = new Uint8Array(width * height);
  const stack: number[] = [];
  for (let x = 0; x < width; x++) stack.push(x, (height - 1) * width + x);
  for (let y = 0; y < height; y++) stack.push(y * width, y * width + width - 1);
  while (stack.length) {
    const i = stack.pop()!;
    if (seen[i]) continue;
    seen[i] = 1;
    const o = i * 4;
    if (rgba[o + 3] !== 0 && !isBackdrop(rgba[o], rgba[o + 1], rgba[o + 2])) continue;
    rgba[o + 3] = 0;
    const x = i % width;
    if (x > 0) stack.push(i - 1);
    if (x < width - 1) stack.push(i + 1);
    if (i >= width) stack.push(i - width);
    if (i < width * (height - 1)) stack.push(i + width);
  }
}

export async function pixelateCharacter(bytes: Uint8Array, gridHeight = CHARACTER_GRID_HEIGHT): Promise<Uint8Array | null> {
  try {
    const trimmed = await sharp(bytes, { limitInputPixels: MAX_INPUT_PIXELS })
      .flatten({ background: "#ffffff" })
      .trim({ background: "#ffffff", threshold: 18 })
      .toBuffer();
    const snapped = await sharp(trimmed)
      .resize({ height: gridHeight, kernel: "nearest" })
      .png({ palette: true, colours: CHARACTER_COLOURS, dither: 0 })
      .toBuffer();
    const { data, info } = await sharp(snapped).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const rgba = new Uint8Array(data.buffer, data.byteOffset, data.length);
    clearBackdrop(rgba, info.width, info.height);
    if (!rgba.some((value, index) => index % 4 === 3 && value !== 0)) return null;
    const cleared = await sharp(rgba, { raw: { width: info.width, height: info.height, channels: 4 } })
      .trim({ threshold: 0 })
      .png()
      .toBuffer({ resolveWithObject: true });
    // Always exactly the grid's height (feet on the bottom row), so the page can show it at a whole
    // multiple and every pixel stays the same size.
    return new Uint8Array(await sharp(cleared.data)
      .extend({ top: Math.max(0, gridHeight - cleared.info.height), background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .png({ compressionLevel: 9 })
      .toBuffer());
  } catch {
    return null;
  }
}
