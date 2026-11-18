import sharp from "sharp";

import type { GarmentMeasurements, LayeringKind } from "@/features/garments/measurements";
import { HEIGHT, MANNEQUIN, mannequinMasks, WIDTH, type MannequinProfile } from "@/features/try-on/layering/mannequin";
import type { SkirtMeasurements, TopMeasurements, TrouserMeasurements } from "@/features/try-on/layering/measurements";
import { squareFilter, type Mask } from "@/features/try-on/layering/raster";
import { flatten, middleBrightness, type Layer, type Picture } from "@/features/try-on/layering/shade";
import { placeSkirt } from "@/features/try-on/layering/skirt";
import { placeTop } from "@/features/try-on/layering/top";
import { placeTrousers } from "@/features/try-on/layering/trousers";
import { warpedMask, type Warped } from "@/features/try-on/layering/warp";

// A look laid on the mannequin from its pieces' cut-outs (ADR 0052): a port of real_experiment.py's
// layers_for. Pieces come bottom to top; each is placed, its light evened out, and the mannequin's
// hands go back on top below each top's sleeves (and its neck over any top).

const MAX_INPUT_PIXELS = 40_000_000;
// Pieces worn below the waist: laid first, never containing what is under them.
const BOTTOMS: ReadonlySet<LayeringKind> = new Set(["trousers", "skirt"]);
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
  // Where its front is open at the neck: a mask the size of that image (white where open), as kept
  // beside it; absent, null or a single pixel when closed or unknown (ADR 0053 addendum).
  readonly opening?: Uint8Array | null;
}

export interface LaidLook {
  readonly layers: readonly Layer[];
  // Where the bare mannequin goes back on top (0–1): its hands below the sleeves, its neck.
  readonly arms: Float32Array;
}

// A cut-out at the mannequin's size: the piece's outline (alpha over half) and its colours, and its
// open front brought there the same way.
export async function pieceOnCanvas(image: Uint8Array, opening?: Uint8Array | null): Promise<{
  readonly mask: Mask;
  readonly rgb: Float32Array;
  readonly opening: Mask | null;
}> {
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
  const crop = { left: x0, top: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 };
  const { data, info } = await sharp(decoded.data, { raw: { width: fullWidth, height: fullHeight, channels: 4 } })
    .extract(crop)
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
  let open: Mask | null = null;
  const { width: openWidth = 0 } = opening ? await sharp(opening).metadata() : {};
  if (opening && openWidth > 1) {
    // Kept at the image's size; one resize per pipeline, so brought there first, then cropped as the piece.
    const full = await sharp(opening, { limitInputPixels: MAX_INPUT_PIXELS })
      .greyscale()
      .resize(fullWidth, fullHeight, { fit: "fill" })
      .raw()
      .toBuffer({ resolveWithObject: true });
    const marked = await sharp(full.data, { raw: { width: fullWidth, height: fullHeight, channels: full.info.channels } })
      .extract(crop)
      .resize(info.width, info.height, { fit: "fill" })
      .raw()
      .toBuffer({ resolveWithObject: true });
    open = { width: WIDTH, height: HEIGHT, data: new Uint8Array(WIDTH * HEIGHT) };
    for (let y = 0; y < info.height; y += 1) {
      for (let x = 0; x < info.width; x += 1) {
        if (marked.data[(y * info.width + x) * marked.info.channels] > 127) open.data[(top + y) * WIDTH + left + x] = 1;
      }
    }
  }
  return { mask, rgb, opening: open };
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

// A piece worn under a top stays inside it (owner, 2026-10-31): over the top's body, from its collar to
// its hem, an under-layer shows only where the top covers it too, so a shirt's sleeve hung wider than a
// coat's never shows beside it. The order alone cannot hide it: nothing is drawn over those pixels.
// Below the top's hem (trouser legs, a longer shirt's tail) and above its collar nothing changes.
// `openings`, per layer, are where the top is open on purpose (a lapel's V): what is under shows there.
export function contain(layers: readonly Layer[], kinds: readonly LayeringKind[], openings: readonly (Mask | null)[] = []): void {
  layers.forEach((outer, i) => {
    if (BOTTOMS.has(kinds[i])) return;
    const [top, hem] = bodyRows(outer.alpha);
    if (hem < top) return;
    const open = openings[i];
    for (const under of layers.slice(0, i)) {
      for (let p = top * WIDTH; p < (hem + 1) * WIDTH; p += 1) {
        if (outer.alpha[p] === 0 && !open?.data[p]) under.alpha[p] = 0;
      }
    }
  });
}

// A top's body: its first row, and its hem, the lowest row still 60% as wide as its widest (as
// placeTop finds it), so sleeves hanging lower than a short jacket's hem do not count.
function bodyRows(alpha: Float32Array): [number, number] {
  const widths = new Int32Array(HEIGHT);
  for (let y = 0; y < HEIGHT; y += 1) for (let x = 0; x < WIDTH; x += 1) if (alpha[y * WIDTH + x] > 0) widths[y] += 1;
  const widest = Math.max(...widths);
  const top = widths.findIndex((width) => width > 0);
  let hem = -1;
  for (let y = HEIGHT - 1; y >= 0; y -= 1) {
    if (widths[y] >= 0.6 * widest) {
      hem = y;
      break;
    }
  }
  return [top, hem];
}

export async function layLook(pieces: readonly LookPiece[], profile: MannequinProfile = MANNEQUIN): Promise<LaidLook> {
  return layCanvases(await Promise.all(pieces.map(async ({ kind, measurements, image, opening }) => ({
    kind,
    measurements,
    ...await pieceOnCanvas(image, opening),
  }))), profile);
}

// The same from pieces already at the mannequin's size (the experiment's photos, in the tests).
export async function layCanvases(
  pieces: readonly (Omit<LookPiece, "image" | "opening"> & {
    readonly mask: Mask;
    readonly rgb: Float32Array;
    // Where its front is open, on the canvas.
    readonly opening?: Mask | null;
  })[],
  profile: MannequinProfile = MANNEQUIN,
): Promise<LaidLook> {
  const { arms: armsAll, neck: neckAll } = await mannequinMasks(profile);
  const arms = Float32Array.from(armsAll.data);
  let neck: Mask | null = null;
  const layers: Layer[] = [];
  // Per layer, where its front is open: what is under it shows there.
  const openings: (Mask | null)[] = [];
  for (const { kind, measurements, mask, rgb, opening } of pieces) {
    const piece = { kind, measurements };
    let layer: Warped;
    if (piece.kind === "trousers") {
      layer = await placeTrousers(mask, piece.measurements as TrouserMeasurements, profile);
    } else if (piece.kind === "skirt") {
      layer = await placeSkirt(mask, piece.measurements as SkirtMeasurements, profile);
    } else {
      // Trousers or a skirt already laid: a top worn over them covers them below its hem's line.
      const trousers = layers.filter((_, i) => BOTTOMS.has(pieces[i].kind));
      const under: Mask | null = trousers.length
        ? { width: WIDTH, height: HEIGHT, data: Uint8Array.from({ length: WIDTH * HEIGHT }, (_, p) => (trousers.some((t) => t.alpha[p] > 0) ? 1 : 0)) }
        : null;
      const placed = await placeTop(mask, piece.measurements as TopMeasurements, piece.kind === "sleeveless", profile, under);
      layer = placed.layer;
      // Hands stay on top only below this piece's sleeves.
      if (placed.cuffY) arms.fill(0, 0, Math.trunc(placed.cuffY) * WIDTH);
      neck = neckAll;
    }
    // Specks along the outline go (tidy in the experiment).
    const outline = squareFilter(warpedMask(layer), 3, "min");
    const alpha = Float32Array.from(outline.data);
    let open: Mask | null = null;
    if (opening && !BOTTOMS.has(piece.kind)) {
      // The opening goes where the piece goes: each placed pixel is open if the one it was read from is.
      const data = new Uint8Array(WIDTH * HEIGHT);
      for (let i = 0; i < data.length; i += 1) {
        if (layer.from[i] >= 0 && opening.data[layer.from[i]]) {
          data[i] = 1;
          alpha[i] = 0;
        }
      }
      open = { width: WIDTH, height: HEIGHT, data };
    }
    openings.push(open);
    const placedRgb = colours(layer, rgb);
    layers.push({ rgb: flatten(placedRgb, alpha, WIDTH, HEIGHT, middleBrightness(placedRgb, alpha)), alpha });
  }
  contain(layers, pieces.map((piece) => piece.kind), openings);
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

// A picture cut out where `alpha` is (1 there), its edge softened a little: the look laid on a body,
// on nothing, as the finished try-on is (ADR 0054). A WebP with transparency.
export async function encodeCutout(picture: Picture, alpha: Uint8Array): Promise<Uint8Array> {
  const { width, height } = picture;
  // sharp may hand one channel back as three: read it at its own stride.
  const soft = await sharp(Uint8Array.from(alpha, (v) => v * 255), { raw: { width, height, channels: 1 } })
    .blur(0.8)
    .raw()
    .toBuffer({ resolveWithObject: true });
  const rgba = new Uint8Array(width * height * 4);
  for (let p = 0; p < width * height; p += 1) {
    for (let c = 0; c < 3; c += 1) rgba[p * 4 + c] = Math.round(Math.min(Math.max(picture.rgb[p * 3 + c], 0), 255));
    rgba[p * 4 + 3] = soft.data[p * soft.info.channels];
  }
  return new Uint8Array(await sharp(rgba, { raw: { width, height, channels: 4 } }).webp({ quality: 88, alphaQuality: 90 }).toBuffer());
}

export async function encodePicture(picture: Picture, format: "png" | "jpeg"): Promise<Uint8Array> {
  const bytes = Uint8Array.from(picture.rgb, (value) => Math.round(Math.min(Math.max(value, 0), 255)));
  const image = sharp(bytes, { raw: { width: picture.width, height: picture.height, channels: 3 } });
  return new Uint8Array(await (format === "png" ? image.png() : image.jpeg({ quality: 92 })).toBuffer());
}
