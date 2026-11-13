import {
  beginGarmentImageUpload,
  finalizeGarmentImageUpload,
} from "@/features/garments/actions/garment-actions";
import { preparePhoto } from "@/features/media/client/prepare-photo";

export type UploadStage = "preparing" | "uploading" | "processing";

// Prepares a photo, uploads it straight to Storage with a single-use URL, then asks the server
// to verify it and prepare its display image. Resolves to whether the background was removed.
export async function uploadGarmentPhoto(
  garmentId: string,
  role: "front" | "back",
  file: File,
  onStage: (stage: UploadStage) => void,
  // An optional shape note for the packshot (ADR 0075).
  note?: string,
): Promise<boolean> {
  onStage("preparing");
  const photo = await preparePhoto(file);

  onStage("uploading");
  const begun = await beginGarmentImageUpload({ garmentId, role, mimeType: photo.type, byteSize: photo.size });
  if (!begun.ok) throw new Error(begun.message);
  const response = await fetch(begun.uploadUrl, {
    method: "PUT",
    headers: { "content-type": photo.type },
    body: photo,
  });
  if (!response.ok) throw new Error("The photo could not be uploaded. Check your connection and try again.");

  onStage("processing");
  const finalized = await finalizeGarmentImageUpload({ assetId: begun.assetId, note });
  if (!finalized.ok) throw new Error(finalized.message);
  return finalized.backgroundRemoved;
}
