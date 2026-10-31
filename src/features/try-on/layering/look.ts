import sharp from "sharp";

import type { GarmentMeasurements, LayeringKind } from "@/features/garments/measurements";
import { HEIGHT, mannequinMasks, neckMask, WIDTH } from "@/features/try-on/layering/mannequin";
import type { TopMeasurements, TrouserMeasurements } from "@/features/try-on/layering/measurements";
import { squareFilter, type Mask } from "@/features/try-on/layering/raster";
import { flatten, middleBrightness, type Layer, type Picture } from "@/features/try-on/layering/shade";
import { placeTop } from "@/features/try-on/layering/top";
import { placeTrousers } from "@/features/try-on/layering/trousers";
import { warpedMask, type Warped } from "@/features/try-on/layering/warp";

// A look laid on the mannequin from its pieces' cut-outs (ADR 0052): a port of real_experiment.py's
// layers_for. Pieces come bottom to top; each is placed, its light evened out, and the mannequin's
// hands go back on top below each top's sleeves (and its neck over any top).

const MAX_INPUT_PIXELS = 40_000_000;
// The placement was tuned on hung photos at 768 x 1024 where the piece stood 660–1020 px tall; a
// piece's stored image is cropped to it on a square, so it is brought back to such a size. At 700 the
// 13 experiment pieces, stored as the site stores them, were placed as from their photos (IoU ≥ 0.97;
// at 820 a small shirt fell to 0.91: some steps are found in pixels).
const PIECE_HEIGHT = 700;
const PIECE_WIDTH = 720;

export interface LookPiece {
  readonly kind: LayeringKind;
  readonly measurements: GarmentMeasurements;
  // The piece's stored front image: its cut-out, transparent around it.
  readonly image: Uint8Array;
}

export interface LaidLook {
  readonly layers: readonly Layer[];
  // Where the bare mannequin goes back on top (0–1): its hands below the sleeves, its neck.
  readonly arms: Float32Array;
}

// A cut-out at the mannequin's size: the piece's outline (alpha over half) and its colours.
export async function pieceOnCanvas(image: Uint8Array): Promise<{ readonly mask: Mask; readonly rgb: Float32Array }> {
  const decoded = await sharp(image, { limitInputPixels: MAX_INPUT_PIXELS }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: fullWidth, height: fullHeight } = decoded.info;
  let [x0, y0, x1, y1] = [fullWidth, fullHeight, -1, -1];
  for (let y = 0; y < fullHeight; y += 1) {
    for (let x = 0; x < fullWidth; x += 1) {
      if (decoded.data[(y * fullWidth + x) * 4 + 3] <= 127) continue;
      [x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x), Math.max(y1, y)];
    }
  }
  if (x1 < 0) throw new Error("The piece's image is empty");
  const { data, info } = await sharp(decoded.data, { raw: { width: fullWidth, height: fullHeight, channels: 4 } })
    .extract({ left: x0, top: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 })
    .resize(PIECE_WIDTH, PIECE_HEIGHT, { fit: "inside" })
    .raw()
    .toBuffer({ resolveWithObject: true });
  const left = Math.trunc((WIDTH - info.width) / 2);
  const top = Math.trunc((HEIGHT - info.height) / 2);
  const mask: Mask = { width: WIDTH, height: HEIGHT, data: new Uint8Array(WIDTH * HEIGHT) };
  const rgb = new Float32Array(WIDTH * HEIGHT * 3);
  for (let y = 0; y < info.height; y += 1) {
    for (let x = 0; x < info.width; x += 1) {
      const from = (y * info.width + x) * info.channels;
      const to = (top + y) * WIDTH + left + x;
      if (data[from + 3] > 127) mask.data[to] = 1;
      for (let c = 0; c < 3; c += 1) rgb[to * 3 + c] = data[from + c];
    }
  }
  return { mask, rgb };
}

// The warped piece's colours, read from its source; black where it is empty (as the experiment's).
function colours(layer: Warped, source: Float32Array): Float32Array {
  const out = new Float32Array(layer.from.length * 3);
  for (let i = 0; i < layer.from.length; i += 1) {
    const from = layer.from[i];
    if (from < 0) continue;
    for (let c = 0; c < 3; c += 1) out[i * 3 + c] = source[from * 3 + c];
  }
  return out;
}

export async function layLook(pieces: readonly LookPiece[]): Promise<LaidLook> {
  return layCanvases(await Promise.all(pieces.map(async (piece) => ({ ...piece, ...await pieceOnCanvas(piece.image) }))));
}

// The same from pieces already at the mannequin's size (the experiment's photos, in the tests).
export async function layCanvases(
  pieces: readonly (Omit<LookPiece, "image"> & { readonly mask: Mask; readonly rgb: Float32Array })[],
): Promise<LaidLook> {
  const { arms: armsAll } = await mannequinMasks();
  const arms = Float32Array.from(armsAll.data);
  let neck: Mask | null = null;
  const layers: Layer[] = [];
  for (const { kind, measurements, mask, rgb } of pieces) {
    const piece = { kind, measurements };
    let layer: Warped;
    if (piece.kind === "trousers") {
      layer = await placeTrousers(mask, piece.measurements as TrouserMeasurements);
    } else {
      const placed = await placeTop(mask, piece.measurements as TopMeasurements, piece.kind === "sleeveless");
      layer = placed.layer;
      // Hands stay on top only below this piece's sleeves.
      if (placed.cuffY) arms.fill(0, 0, Math.trunc(placed.cuffY) * WIDTH);
      neck = neckMask();
    }
    // Specks along the outline go (tidy in the experiment).
    const outline = squareFilter(warpedMask(layer), 3, "min");
    const alpha = Float32Array.from(outline.data);
    const placedRgb = colours(layer, rgb);
    layers.push({ rgb: flatten(placedRgb, alpha, WIDTH, HEIGHT, middleBrightness(placedRgb, alpha)), alpha });
  }
  const over = new Float32Array(WIDTH * HEIGHT);
  for (let i = 0; i < over.length; i += 1) over[i] = Math.max(arms[i] * armsAll.data[i], neck?.data[i] ?? 0);
  return { layers, arms: over };
}

// Pictures in and out of the float form the shading works in.
export async function decodePicture(bytes: Uint8Array): Promise<Picture> {
  const { data } = await sharp(bytes, { limitInputPixels: MAX_INPUT_PIXELS })
    .resize(WIDTH, HEIGHT, { fit: "fill" })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return { width: WIDTH, height: HEIGHT, rgb: Float32Array.from(data) };
}

export async function encodePicture(picture: Picture, format: "png" | "jpeg"): Promise<Uint8Array> {
  const bytes = Uint8Array.from(picture.rgb, (value) => Math.round(Math.min(Math.max(value, 0), 255)));
  const image = sharp(bytes, { raw: { width: picture.width, height: picture.height, channels: 3 } });
  return new Uint8Array(await (format === "png" ? image.png() : image.jpeg({ quality: 92 })).toBuffer());
}
