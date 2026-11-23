"use server";

import { tryOnLimitsFor } from "@/features/try-on/server/member-limits";
import { revalidatePath } from "next/cache";
import { getPersonalWorkspaceSession } from "@/features/auth/personal-workspace-session";
import type { SavedPhoto } from "@/features/try-on/photo-try-on-types";
import { readBody } from "@/features/try-on/body/body-key";
import { tryOnServiceFor } from "@/features/try-on/server/try-on-service-for";
import type { TryOnService, TryOnView } from "@/features/try-on/services/try-on-service";

// Member try-on (ADR 0026). The member comes from the verified session only; the browser sends
// garment ids or a try-on id, and the service finds them only inside that member's workspace.

export type TryOnActionResult =
  | TryOnView
  | { readonly status: "sign-in-required" }
  | { readonly status: "unavailable" };

// A wish with a picture can be worn too (owner, 2026-11-23).
const GARMENT_ID = /^(?:garment|wish)_[0-9a-f-]{36}$/;
const TRY_ON_ID = /^tryon_[0-9a-f-]{36}$/;
const MAX_GARMENTS = 8;

async function asMember(act: (service: TryOnService) => Promise<TryOnActionResult | null>): Promise<TryOnActionResult> {
  const session = await getPersonalWorkspaceSession();
  if (session.kind === "unauthenticated" || session.kind === "auth-not-configured") return { status: "sign-in-required" };
  if (session.kind !== "authenticated") return { status: "unavailable" };
  const service = tryOnServiceFor(session.context, await tryOnLimitsFor(session.context.workspaceId, session.viewer));
  if (!service) return { status: "unavailable" };
  try {
    return (await act(service)) ?? { status: "unavailable" };
  } catch (error) {
    console.warn("Try-on request failed:", (error as Error)?.name, (error as Error)?.message);
    return { status: "unavailable" };
  }
}

function isGarmentIds(value: unknown): value is string[] {
  return Array.isArray(value)
    && value.length > 0
    && value.length <= MAX_GARMENTS
    && value.every((id) => typeof id === "string" && GARMENT_ID.test(id));
}

// The back view (ADR 0041) is its own picture; anything but "back" means the front.
const sideOf = (side: unknown) => (side === "back" ? "back" : "front");

// `body`: the body the sliders set (ADR 0054), held to their ranges; anything else is the default.
export async function startTryOn(garmentIds: unknown, side?: unknown, body?: unknown): Promise<TryOnActionResult> {
  if (!isGarmentIds(garmentIds)) return { status: "nothing-to-wear" };
  return asMember((service) => service.start(garmentIds, sideOf(side), readBody(body)));
}

// Makes a finished picture again; counts toward the day's limit.
export async function redoTryOn(garmentIds: unknown, side?: unknown, body?: unknown): Promise<TryOnActionResult> {
  if (!isGarmentIds(garmentIds)) return { status: "nothing-to-wear" };
  return asMember((service) => service.redo(garmentIds, sideOf(side), readBody(body)));
}

// Reports what exists for a look without starting (or paying for) anything.
export async function peekTryOn(garmentIds: unknown, side?: unknown, body?: unknown): Promise<TryOnActionResult> {
  if (!isGarmentIds(garmentIds)) return { status: "nothing-to-wear" };
  return asMember((service) => service.peek(garmentIds, sideOf(side), readBody(body)));
}

export type TryOnPreviewResult =
  | { readonly status: "preview"; readonly picture: string }
  | { readonly status: "not-laid-on" }
  | { readonly status: "sign-in-required" }
  | { readonly status: "unavailable" };

// The look laid flat on a body, unshaded and cut out, as a WebP data URL: what letting go of a slider
// shows. Free.
export async function previewTryOn(garmentIds: unknown, body: unknown): Promise<TryOnPreviewResult> {
  if (!isGarmentIds(garmentIds)) return { status: "not-laid-on" };
  const session = await getPersonalWorkspaceSession();
  if (session.kind === "unauthenticated" || session.kind === "auth-not-configured") return { status: "sign-in-required" };
  if (session.kind !== "authenticated") return { status: "unavailable" };
  const service = tryOnServiceFor(session.context, await tryOnLimitsFor(session.context.workspaceId, session.viewer));
  if (!service) return { status: "unavailable" };
  try {
    const picture = await service.preview(garmentIds, readBody(body));
    return picture
      ? { status: "preview", picture: `data:image/webp;base64,${Buffer.from(picture).toString("base64")}` }
      : { status: "not-laid-on" };
  } catch (error) {
    console.warn("Try-on preview failed:", (error as Error)?.name, (error as Error)?.message);
    return { status: "unavailable" };
  }
}

export async function advanceTryOn(id: unknown): Promise<TryOnActionResult> {
  if (typeof id !== "string" || !TRY_ON_ID.test(id)) return { status: "unavailable" };
  return asMember((service) => service.advance(id));
}

// The member's finished mannequin looks (Photos → Mannequin looks), newest first; null when unavailable.
export async function listMannequinLooks(): Promise<readonly SavedPhoto[] | null> {
  const session = await getPersonalWorkspaceSession();
  if (session.kind !== "authenticated") return null;
  const service = tryOnServiceFor(session.context, await tryOnLimitsFor(session.context.workspaceId, session.viewer));
  if (!service) return null;
  try {
    return await service.looks();
  } catch (error) {
    console.warn("Mannequin looks could not be listed:", (error as Error)?.name, (error as Error)?.message);
    return null;
  }
}

// Deletes one finished mannequin look's picture (its back too, for a front); made again when asked.
export async function deleteMannequinLook(id: unknown): Promise<boolean> {
  if (typeof id !== "string" || !TRY_ON_ID.test(id)) return false;
  const session = await getPersonalWorkspaceSession();
  if (session.kind !== "authenticated") return false;
  const service = tryOnServiceFor(session.context, await tryOnLimitsFor(session.context.workspaceId, session.viewer));
  if (!service) return false;
  try {
    const removed = await service.forget(id);
    if (removed) revalidatePath("/photos");
    return removed;
  } catch (error) {
    console.warn("Mannequin look could not be deleted:", (error as Error)?.name, (error as Error)?.message);
    return false;
  }
}
