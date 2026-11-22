// A quick look at a chosen photo before it is uploaded (ADR 0099, the tidy layer for free photos): a
// dark or blurred photo cuts out badly, so the member is told while they can still take another.
// Nothing leaves the browser. The thresholds are first estimates, to tune on real photos.

export interface PhotoCheck {
  readonly dark: boolean;
  readonly blurred: boolean;
}

// Mean brightness (0-255) below this reads as dark.
const DARK_BELOW = 70;
// The variance of a Laplacian (edge strength) below this reads as blurred, on a 256px copy.
const BLURRED_BELOW = 60;

// `rgba`: pixels as from canvas getImageData, `width` by `height`.
export function checkPixels(rgba: Uint8ClampedArray, width: number, height: number): PhotoCheck {
  const gray = new Float32Array(width * height);
  let sum = 0;
  for (let index = 0; index < width * height; index += 1) {
    const value = 0.299 * rgba[index * 4] + 0.587 * rgba[index * 4 + 1] + 0.114 * rgba[index * 4 + 2];
    gray[index] = value;
    sum += value;
  }
  let count = 0;
  let mean = 0;
  let squares = 0;
  for (let y = 1; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const at = y * width + x;
      const laplacian = gray[at - width] + gray[at + width] + gray[at - 1] + gray[at + 1] - 4 * gray[at];
      count += 1;
      const delta = laplacian - mean;
      mean += delta / count;
      squares += delta * (laplacian - mean);
    }
  }
  const variance = count > 1 ? squares / (count - 1) : 0;
  return { dark: sum / (width * height) < DARK_BELOW, blurred: variance < BLURRED_BELOW };
}

// Reads a photo file at 256px on its long side and checks it. Null when the browser cannot read it.
export async function checkPhoto(file: File): Promise<PhotoCheck | null> {
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    const scale = 256 / Math.max(bitmap.width, bitmap.height);
    const width = Math.max(8, Math.round(bitmap.width * scale));
    const height = Math.max(8, Math.round(bitmap.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) return null;
    context.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();
    return checkPixels(context.getImageData(0, 0, width, height).data, width, height);
  } catch {
    return null;
  }
}

// What to say about a check, or null when the photo looks fine.
export function photoAdvice(check: PhotoCheck | null): string | null {
  if (!check) return null;
  if (check.dark && check.blurred) return "This photo looks dark and blurred. Daylight and a steady hand give a cleaner cutout.";
  if (check.dark) return "This photo looks dark. Soft daylight gives a cleaner cutout.";
  if (check.blurred) return "This photo looks blurred. Hold still, or rest the phone on something, for a cleaner cutout.";
  return null;
}
