"use server";
import { tryOnLimitsFor } from "@/features/try-on/server/member-limits";
import { revalidatePath } from "next/cache";
import { getPersonalWorkspaceSession } from "@/features/auth/personal-workspace-session";
import { PHOTO_INPUT_MAX_BYTES, PHOTO_MAX_PRODUCTS, type PhotoTryOnResult, type SavedPhoto } from "@/features/try-on/photo-try-on-types";
import { photoTryOnServiceFor } from "@/features/try-on/server/photo-try-on-service-for";
import { isStudioId, type StudioId } from "@/features/try-on/services/studio-background-ids";
import { describeError, type PhotoTryOnService } from "@/features/try-on/services/photo-try-on-service";

const TRY_ON_ID = /^tryon_[0-9a-f-]{36}$/;

async function asMember<T>(act: (service: PhotoTryOnService) => Promise<T>, fallback: { signedOut: T; unavailable: T }): Promise<T> {
  const session = await getPersonalWorkspaceSession();
  if (session.kind === "unauthenticated" || session.kind === "auth-not-configured") return fallback.signedOut;
  if (session.kind !== "authenticated") return fallback.unavailable;
  const service = photoTryOnServiceFor(session.context, await tryOnLimitsFor(session.context.workspaceId, session.viewer));
  if (!service) return fallback.unavailable;
  try { return await act(service); } catch (e) {
    console.error(`Photo try-on action failed: ${describeError(e)}`);
    return fallback.unavailable;
  }
}
// A finished picture appears on the Photos page at once: without this the browser keeps showing the
// page as it last loaded it until a reload.
function showOnPhotos<T extends { readonly status: string }>(result: T): T {
  if (result.status === "ready") revalidatePath("/photos");
  return result;
}

const RESULT = { signedOut: { status: "sign-in-required" }, unavailable: { status: "unavailable" } } as const satisfies Record<string, PhotoTryOnResult>;

export async function photoTryOnAllowance(): Promise<PhotoTryOnResult> {
  return asMember<PhotoTryOnResult>(service => service.allowance(), RESULT);
}

export async function startPhotoTryOn(form: FormData): Promise<PhotoTryOnResult> {
  return asMember<PhotoTryOnResult>(async service => {
    const invalid = (message: string): PhotoTryOnResult => ({ status: "invalid-input", message });
    if (!(form instanceof FormData)) return invalid("Choose your photos first.");
    const person = form.get("person"); const product = form.get("product"); const saved = form.get("saved");
    // The member's own setting photo for a new photo (ADR 0103), Pro only; checked again by the service.
    const reference = form.get("reference");
    if (saved !== null && (typeof saved !== "string" || !TRY_ON_ID.test(saved))) return invalid("Choose your saved photo again.");
    if (saved === null && (!(person instanceof File) || !person.size || person.size > PHOTO_INPUT_MAX_BYTES)) return invalid("Choose a person photo under 2 MB after preparation.");
    if (product !== null && (!(product instanceof File) || !product.size || product.size > PHOTO_INPUT_MAX_BYTES)) return invalid("Choose a product photo under 2 MB after preparation.");
    let garmentIds: unknown;
    try { const raw = form.get("garmentIds"); if (typeof raw !== "string" || raw.length > 1024) return invalid("Choose your wardrobe pieces again."); garmentIds = JSON.parse(raw); }
    catch { return invalid("Choose your wardrobe pieces again."); }
    if (!Array.isArray(garmentIds) || garmentIds.length > PHOTO_MAX_PRODUCTS || !garmentIds.every(id => typeof id === "string" && /^garment_[0-9a-f-]{36}$/.test(id))) return invalid("Choose your wardrobe pieces again.");
    return showOnPhotos(await service.start({ ...(typeof saved === "string" ? { savedId: saved } : person instanceof File ? { person: new Uint8Array(await person.arrayBuffer()) } : {}),
      ...(product instanceof File ? { product: new Uint8Array(await product.arrayBuffer()) } : {}), garmentIds, hd: form.get("hd") === "1", studio: isStudioId(form.get("studio")) ? form.get("studio") as StudioId : null,
      reference: reference instanceof File && reference.size > 0 && reference.size <= PHOTO_INPUT_MAX_BYTES ? new Uint8Array(await reference.arrayBuffer()) : null }));
  }, RESULT);
}

export async function advancePhotoTryOn(id: unknown): Promise<PhotoTryOnResult> {
  if (typeof id !== "string" || !TRY_ON_ID.test(id)) return { status: "unavailable" };
  return asMember<PhotoTryOnResult>(async service => showOnPhotos(await service.advance(id)), RESULT);
}

// The member's kept full-length pictures (Photos page), newest first; null when unavailable.
export async function listSavedPhotos(): Promise<readonly SavedPhoto[] | null> {
  return asMember<readonly SavedPhoto[] | null>(service => service.list(), { signedOut: null, unavailable: null });
}

export async function deleteSavedPhoto(id: unknown): Promise<boolean> {
  if (typeof id !== "string" || !TRY_ON_ID.test(id)) return false;
  return asMember(async service => {
    const removed = await service.remove(id);
    if (removed) revalidatePath("/photos");
    return removed;
  }, { signedOut: false, unavailable: false });
}

// The member's own outfit photo onto the Photos page (ADR 0103), Pro only; nothing is made or charged.
export async function keepOwnPhoto(form: FormData): Promise<PhotoTryOnResult> {
  return asMember<PhotoTryOnResult>(async service => {
    const photo = form instanceof FormData ? form.get("photo") : null;
    if (!(photo instanceof File) || !photo.size || photo.size > PHOTO_INPUT_MAX_BYTES) return { status: "invalid-input", message: "Choose a photo under 2 MB after preparation." };
    return showOnPhotos(await service.keepOwn(new Uint8Array(await photo.arrayBuffer())));
  }, RESULT);
}
