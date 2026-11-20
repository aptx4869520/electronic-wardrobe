const SEND_EDGE = 1024;
const MAX_SEND_BYTES = 900_000;

// A photo straight from a phone is several megabytes; this sends a 1024 px JPEG instead (the server
// still makes its own copy). A file the browser cannot draw is sent as it is when it is small.
export async function shrinkPhoto(file: File): Promise<Blob | null> {
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, SEND_EDGE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    return await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.9));
  } catch {
    return file.size <= MAX_SEND_BYTES ? file : null;
  }
}
