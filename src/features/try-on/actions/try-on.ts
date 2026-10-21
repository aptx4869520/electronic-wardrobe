"use server";

import { getPersonalWorkspaceSession } from "@/features/auth/personal-workspace-session";
import { tryOnServiceFor } from "@/features/try-on/server/try-on-service-for";
import type { TryOnService, TryOnView } from "@/features/try-on/services/try-on-service";

// Member try-on (ADR 0026). The member comes from the verified session only; the browser sends
// garment ids or a try-on id, and the service finds them only inside that member's workspace.

export type TryOnActionResult =
  | TryOnView
  | { readonly status: "sign-in-required" }
  | { readonly status: "unavailable" };

const GARMENT_ID = /^garment_[0-9a-f-]{36}$/;
const TRY_ON_ID = /^tryon_[0-9a-f-]{36}$/;
const MAX_GARMENTS = 8;

async function asMember(act: (service: TryOnService) => Promise<TryOnActionResult | null>): Promise<TryOnActionResult> {
  const session = await getPersonalWorkspaceSession();
  if (session.kind === "unauthenticated" || session.kind === "auth-not-configured") return { status: "sign-in-required" };
  if (session.kind !== "authenticated") return { status: "unavailable" };
  const service = tryOnServiceFor(session.context);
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

export async function startTryOn(garmentIds: unknown, side?: unknown): Promise<TryOnActionResult> {
  if (!isGarmentIds(garmentIds)) return { status: "nothing-to-wear" };
  return asMember((service) => service.start(garmentIds, sideOf(side)));
}

// Reports what exists for a look without starting (or paying for) anything.
export async function peekTryOn(garmentIds: unknown, side?: unknown): Promise<TryOnActionResult> {
  if (!isGarmentIds(garmentIds)) return { status: "nothing-to-wear" };
  return asMember((service) => service.peek(garmentIds, sideOf(side)));
}

export async function advanceTryOn(id: unknown): Promise<TryOnActionResult> {
  if (typeof id !== "string" || !TRY_ON_ID.test(id)) return { status: "unavailable" };
  return asMember((service) => service.advance(id));
}

export type LookArResult =
  | {
      readonly status: "ready";
      readonly front: { readonly url: string; readonly depthUrl?: string };
      readonly back?: { readonly url: string; readonly depthUrl?: string };
    }
  | { readonly status: "front-first" | "sign-in-required" | "unavailable" };

// The dressed figure's pictures for "View in AR" on Model (ADR 0042).
export async function lookArPictures(garmentIds: unknown): Promise<LookArResult> {
  if (!isGarmentIds(garmentIds)) return { status: "unavailable" };
  const session = await getPersonalWorkspaceSession();
  if (session.kind !== "authenticated") return { status: "sign-in-required" };
  const service = tryOnServiceFor(session.context);
  if (!service) return { status: "unavailable" };
  try {
    const pictures = await service.arPictures(garmentIds);
    return pictures ? { status: "ready", ...pictures } : { status: "front-first" };
  } catch (error) {
    console.warn("Look AR failed:", (error as Error)?.name, (error as Error)?.message);
    return { status: "unavailable" };
  }
}
