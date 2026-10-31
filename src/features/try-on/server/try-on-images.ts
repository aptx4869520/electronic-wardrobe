import sharp from "sharp";
import {
  LOWER_BODY_MASK_PNG_BASE64,
  MANNEQUIN_CLASSIC_JPEG_BASE64,
  MANNEQUIN_JPEG_BASE64,
  MANNEQUIN_NECK_ROW,
  MANNEQUIN_SIZE,
  UPPER_BODY_MASK_PNG_BASE64,
} from "@/features/try-on/server/mannequin-image";
import { MANNEQUIN_BACK_JPEG_BASE64 } from "@/features/try-on/server/mannequin-back-image";

// Image handling around the try-on models, matching the offline pipeline (tryon.py) so member
// pictures look like the demo ones.
const { width: WIDTH, height: HEIGHT } = MANNEQUIN_SIZE;
const HEAD_FEATHER = 16;
const MAX_INPUT_PIXELS = 40_000_000;

export const mannequinJpeg = (): Uint8Array => Buffer.from(MANNEQUIN_JPEG_BASE64, "base64");
// The same mannequin on a darker backdrop, where the classic try-on (ADR 0026) starts (ADR 0053).
export const mannequinClassicJpeg = (): Uint8Array => Buffer.from(MANNEQUIN_CLASSIC_JPEG_BASE64, "base64");
export const mannequinBackJpeg = (): Uint8Array => Buffer.from(MANNEQUIN_BACK_JPEG_BASE64, "base64");
export const lowerBodyMaskPng = (): Uint8Array => Buffer.from(LOWER_BODY_MASK_PNG_BASE64, "base64");
export const upperBodyMaskPng = (): Uint8Array => Buffer.from(UPPER_BODY_MASK_PNG_BASE64, "base64");

export const toDataUri = (bytes: Uint8Array, mimeType = "image/jpeg") =>
  `data:${mimeType};base64,${Buffer.from(bytes).toString("base64")}`;

// The garment cutout centred on a white 3:4 canvas at 94 %, as the try-on models expect.
export async function garmentInput(display: Uint8Array): Promise<Uint8Array> {
  const scale = 0.94;
  const resized = await sharp(display, { limitInputPixels: MAX_INPUT_PIXELS })
    .resize(Math.round(WIDTH * scale), Math.round(HEIGHT * scale), { fit: "inside" })
    .png()
    .toBuffer();
  return new Uint8Array(await sharp({ create: { width: WIDTH, height: HEIGHT, channels: 3, background: "#ffffff" } })
    .composite([{ input: resized, gravity: "centre" }])
    .jpeg({ quality: 90 })
    .toBuffer());
}

// A step's output, at the mannequin's size, ready to be the next step's input.
export async function stepPicture(output: Uint8Array, options: { restoreHead: boolean }): Promise<Uint8Array> {
  const picture = await sharp(output, { limitInputPixels: MAX_INPUT_PIXELS })
    .resize(WIDTH, HEIGHT, { fit: "fill" })
    .removeAlpha()
    .raw()
    .toBuffer();
  if (options.restoreHead) {
    // Upper-body try-on repaints the mannequin's head away; blend the bare mannequin's head back
    // in above the neck so every picture shows the same faceless figure (the classic chain's own start).
    const base = await sharp(mannequinClassicJpeg()).resize(WIDTH, HEIGHT, { fit: "fill" }).removeAlpha().raw().toBuffer();
    for (let y = 0; y < HEIGHT; y += 1) {
      const weight = Math.min(1, Math.max(0, (MANNEQUIN_NECK_ROW + HEAD_FEATHER - y) / HEAD_FEATHER));
      if (weight === 0) break;
      for (let i = y * WIDTH * 3; i < (y + 1) * WIDTH * 3; i += 1) {
        picture[i] = Math.round(base[i] * weight + picture[i] * (1 - weight));
      }
    }
  }
  return new Uint8Array(await sharp(picture, { raw: { width: WIDTH, height: HEIGHT, channels: 3 } })
    .jpeg({ quality: 90 })
    .toBuffer());
}

// The finished picture: the cut-out PNG as a transparent WebP, like the demo pictures.
export async function finishedPicture(cutout: Uint8Array): Promise<Uint8Array> {
  return new Uint8Array(await sharp(cutout, { limitInputPixels: MAX_INPUT_PIXELS })
    .resize(WIDTH, HEIGHT, { fit: "fill" })
    .ensureAlpha()
    .webp({ quality: 85, alphaQuality: 90 })
    .toBuffer());
}

// A finished (transparent) try-on picture on the light grey studio background, as a reference
// image for the next model run (the back view is matched to the front, ADR 0041).
export async function referenceJpeg(picture: Uint8Array): Promise<Uint8Array> {
  return new Uint8Array(await sharp(picture, { limitInputPixels: MAX_INPUT_PIXELS })
    .resize(WIDTH, HEIGHT, { fit: "fill" })
    .flatten({ background: "#e6e6e6" })
    .jpeg({ quality: 88 })
    .toBuffer());
}
