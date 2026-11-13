"use server";

import { revalidatePath } from "next/cache";
import { getPersonalWorkspaceSession } from "@/features/auth/personal-workspace-session";
import { garmentImageServiceFor, isGarmentImageStorageConfigured } from "@/features/media/server/garment-image-service";
import { GarmentImageUploadError, type PhotoVersion } from "@/features/media/services/garment-image-upload";

// The two versions of a piece's photo (ADR 0074): the generated packshot and the photo's own cutout.

const isGarmentId = (value: unknown): value is string => typeof value === "string" && /^garment_[0-9a-f-]{36}$/.test(value);

async function service() {
  if (!isGarmentImageStorageConfigured()) return null;
  const session = await getPersonalWorkspaceSession();
  return session.kind === "authenticated" ? garmentImageServiceFor(session.context) : null;
}

// For each side, the version it could switch to; empty when there is none.
export async function readPhotoVersions(garmentId: unknown): Promise<{ readonly front?: PhotoVersion; readonly back?: PhotoVersion }> {
  const images = isGarmentId(garmentId) ? await service() : null;
  if (!images) return {};
  try {
    return await images.photoVersions(garmentId as string);
  } catch (error) {
    console.warn("Photo versions could not be read:", (error as Error)?.name, (error as Error)?.message);
    return {};
  }
}

export type SwitchPhotoVersionResult =
  | { readonly ok: true; readonly imageUrl: string | null; readonly version: PhotoVersion }
  | { readonly ok: false; readonly reason: "limit-reached" | "failed" };

export async function switchPhotoVersion(input: unknown): Promise<SwitchPhotoVersionResult> {
  const { garmentId, role } = (input ?? {}) as { garmentId?: unknown; role?: unknown };
  if (!isGarmentId(garmentId) || (role !== "front" && role !== "back")) return { ok: false, reason: "failed" };
  const images = await service();
  if (!images) return { ok: false, reason: "failed" };
  try {
    const switched = await images.switchPhotoVersion({ garmentId, role });
    if (!switched) return { ok: false, reason: "failed" };
    revalidatePath("/closet");
    revalidatePath("/outfits");
    return { ok: true, ...switched };
  } catch (error) {
    if (error instanceof GarmentImageUploadError && error.code === "quota-exceeded") return { ok: false, reason: "limit-reached" };
    console.warn("Photo version could not be switched:", (error as Error)?.name, (error as Error)?.message);
    return { ok: false, reason: "failed" };
  }
}
