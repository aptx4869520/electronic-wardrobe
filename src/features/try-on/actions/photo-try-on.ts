"use server";
import { getPersonalWorkspaceSession } from "@/features/auth/personal-workspace-session";
import { PHOTO_INPUT_MAX_BYTES, PHOTO_MAX_PRODUCTS, type PhotoTryOnResult } from "@/features/try-on/photo-try-on-types";
import { photoTryOnServiceFor } from "@/features/try-on/server/photo-try-on-service-for";
import { describeError, type PhotoTryOnService } from "@/features/try-on/services/photo-try-on-service";
import { limitsFor } from "@/features/try-on/services/try-on-service";

async function asMember(act: (service: PhotoTryOnService) => Promise<PhotoTryOnResult>): Promise<PhotoTryOnResult> {
  const session = await getPersonalWorkspaceSession();
  if (session.kind === "unauthenticated" || session.kind === "auth-not-configured") return { status: "sign-in-required" };
  if (session.kind !== "authenticated") return { status: "unavailable" };
  const service = photoTryOnServiceFor(session.context, limitsFor(session.viewer));
  if (!service) return { status: "unavailable" };
  try { return await act(service); } catch (e) {
    console.error(`Photo try-on action failed: ${describeError(e)}`);
    return { status: "unavailable" };
  }
}

export async function photoTryOnAllowance(): Promise<PhotoTryOnResult> {
  return asMember(service => service.allowance());
}

export async function startPhotoTryOn(form: FormData): Promise<PhotoTryOnResult> {
  return asMember(async service => {
    const invalid = (message: string): PhotoTryOnResult => ({ status: "invalid-input", message });
    if (!(form instanceof FormData)) return invalid("Choose your photos first.");
    const person = form.get("person"); const product = form.get("product");
    if (!(person instanceof File) || !person.size || person.size > PHOTO_INPUT_MAX_BYTES) return invalid("Choose a person photo under 2 MB after preparation.");
    if (product !== null && (!(product instanceof File) || !product.size || product.size > PHOTO_INPUT_MAX_BYTES)) return invalid("Choose a product photo under 2 MB after preparation.");
    let garmentIds: unknown;
    try { const raw = form.get("garmentIds"); if (typeof raw !== "string" || raw.length > 1024) return invalid("Choose your wardrobe pieces again."); garmentIds = JSON.parse(raw); }
    catch { return invalid("Choose your wardrobe pieces again."); }
    if (!Array.isArray(garmentIds) || garmentIds.length > PHOTO_MAX_PRODUCTS || !garmentIds.every(id => typeof id === "string" && /^garment_[0-9a-f-]{36}$/.test(id))) return invalid("Choose your wardrobe pieces again.");
    return service.start({ person: new Uint8Array(await person.arrayBuffer()),
      ...(product instanceof File ? { product: new Uint8Array(await product.arrayBuffer()) } : {}), garmentIds });
  });
}

export async function advancePhotoTryOn(id: unknown): Promise<PhotoTryOnResult> {
  if (typeof id !== "string" || !/^tryon_[0-9a-f-]{36}$/.test(id)) return { status: "unavailable" };
  return asMember(service => service.advance(id));
}
