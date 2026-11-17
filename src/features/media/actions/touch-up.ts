"use server";

import { revalidatePath } from "next/cache";
import { getPersonalWorkspaceSession } from "@/features/auth/personal-workspace-session";
import { garmentTouchUpFor } from "@/features/media/server/garment-touch-up-for";
import type { TouchUpView } from "@/features/media/services/garment-touch-up";
import { limitsFor } from "@/features/try-on/services/try-on-service";

export type TouchUpResult = TouchUpView | { readonly status: "unavailable" };

async function service() {
  const session = await getPersonalWorkspaceSession();
  return session.kind === "authenticated" ? garmentTouchUpFor(session.context, { charge: limitsFor(session.viewer).charge }) : null;
}

const isToken = (value: unknown): value is string => typeof value === "string" && value.length > 0 && value.length < 4096;

// AI touch-up of one side's photo (ADR 0040): start, then ask again until it is ready.
export async function startTouchUp(input: unknown): Promise<TouchUpResult> {
  const { garmentId, role, note } = (input ?? {}) as { garmentId?: unknown; role?: unknown; note?: unknown };
  if (typeof garmentId !== "string" || !/^garment_[0-9a-f-]{36}$/.test(garmentId) || (role !== "front" && role !== "back")) {
    return { status: "not-found" };
  }
  const touchUp = await service();
  if (!touchUp) return { status: "unavailable" };
  return touchUp.start({ garmentId, role, note: typeof note === "string" ? note : null });
}

export async function advanceTouchUp(token: unknown): Promise<TouchUpResult> {
  const touchUp = await service();
  if (!touchUp) return { status: "unavailable" };
  return isToken(token) ? touchUp.advance(token) : { status: "not-found" };
}

export async function keepTouchUp(token: unknown): Promise<{ readonly ok: boolean; readonly imageUrl?: string | null }> {
  const touchUp = await service();
  if (!touchUp || !isToken(token)) return { ok: false };
  try {
    const kept = await touchUp.keep(token);
    if (!kept) return { ok: false };
    revalidatePath("/closet");
    revalidatePath("/outfits");
    return { ok: true, imageUrl: kept.imageUrl };
  } catch (error) {
    console.warn("Touch-up could not be kept:", (error as Error)?.name, (error as Error)?.message);
    return { ok: false };
  }
}

export async function discardTouchUp(token: unknown): Promise<void> {
  const touchUp = await service();
  if (touchUp && isToken(token)) await touchUp.discard(token);
}
