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

export async function startTryOn(garmentIds: unknown): Promise<TryOnActionResult> {
  if (
    !Array.isArray(garmentIds)
    || garmentIds.length === 0
    || garmentIds.length > MAX_GARMENTS
    || !garmentIds.every((id) => typeof id === "string" && GARMENT_ID.test(id))
  ) {
    return { status: "nothing-to-wear" };
  }
  return asMember((service) => service.start(garmentIds as string[]));
}

export async function advanceTryOn(id: unknown): Promise<TryOnActionResult> {
  if (typeof id !== "string" || !TRY_ON_ID.test(id)) return { status: "unavailable" };
  return asMember((service) => service.advance(id));
}
