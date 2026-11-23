"use server";

import { revalidatePath } from "next/cache";
import { getPersonalWorkspaceSession } from "@/features/auth/personal-workspace-session";
import { PHOTO_INPUT_MAX_BYTES } from "@/features/try-on/photo-try-on-types";
import { tryOnLimitsFor } from "@/features/try-on/server/member-limits";
import { sceneServiceFor } from "@/features/try-on/server/scene-service-for";
import type { SceneResult } from "@/features/try-on/services/scene-service";

// "Change the scene" on the Photos page (ADR 0103). Who may and whether points are charged come from
// the verified session only.

const TRY_ON_ID = /^tryon_[0-9a-f-]{36}$/;

async function service() {
  const session = await getPersonalWorkspaceSession();
  if (session.kind !== "authenticated") return null;
  const limits = await tryOnLimitsFor(session.context.workspaceId, session.viewer);
  return sceneServiceFor(session.context, { allowed: limits.hd, charge: limits.charge });
}

export async function startScene(form: FormData): Promise<SceneResult> {
  const photoId = form.get("photoId"); const reference = form.get("reference");
  if (typeof photoId !== "string" || !TRY_ON_ID.test(photoId)) return { status: "no-photo" };
  if (!(reference instanceof File) || !reference.size || reference.size > PHOTO_INPUT_MAX_BYTES) return { status: "invalid-input", message: "Choose a reference photo under 2 MB after preparation." };
  try {
    const scenes = await service();
    if (!scenes) return { status: "unavailable" };
    return await scenes.start(photoId, new Uint8Array(await reference.arrayBuffer()));
  } catch (error) {
    console.warn("Scene change could not start:", (error as Error)?.name, (error as Error)?.message);
    return { status: "unavailable" };
  }
}

export async function advanceScene(id: unknown): Promise<SceneResult | null> {
  if (typeof id !== "string" || !TRY_ON_ID.test(id)) return null;
  try {
    const scenes = await service();
    const result = scenes ? await scenes.advance(id) : null;
    // The new photo shows on the Photos page at once.
    if (result?.status === "ready") revalidatePath("/photos");
    return result;
  } catch {
    return null;
  }
}
