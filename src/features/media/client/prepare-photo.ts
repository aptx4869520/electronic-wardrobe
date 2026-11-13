// Browser-side preparation before upload (docs/MEDIA_ARCHITECTURE.md): decode the photo, apply
// its camera orientation, cap the longest edge, and re-encode as JPEG. Re-encoding drops EXIF
// metadata such as GPS location. This saves upload time and cost; the server still verifies
// the stored bytes and is the only authority.

export const PREPARED_PHOTO_MAX_EDGE = 2048;
const MAX_INPUT_BYTES = 40 * 1024 * 1024;

export class PhotoPreparationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PhotoPreparationError";
  }
}

export async function preparePhoto(file: File, options: { readonly background?: string } = {}): Promise<Blob> {
  if (file.size > MAX_INPUT_BYTES) throw new PhotoPreparationError("This photo is too large. Choose one under 40 MB.");

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new PhotoPreparationError("This photo could not be read. Choose a JPEG or PNG photo.");
  }

  try {
    const scale = Math.min(1, PREPARED_PHOTO_MAX_EDGE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new PhotoPreparationError("This browser cannot prepare photos.");
    if (options.background) { context.fillStyle = options.background; context.fillRect(0, 0, canvas.width, canvas.height); }
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);

    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.86));
    if (!blob) throw new PhotoPreparationError("This browser cannot prepare photos.");
    return blob;
  } finally {
    bitmap.close();
  }
}
