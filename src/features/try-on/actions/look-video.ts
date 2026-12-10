"use server";

import { revalidatePath } from "next/cache";
import { getPersonalWorkspaceSession } from "@/features/auth/personal-workspace-session";
import { memberTier } from "@/features/credits/member-room";
import { lookVideoServiceFor, videoSizesFor } from "@/features/try-on/server/look-video-service-for";
import { isVideoSize, VIDEO_SIZES, type LookVideo, type StartVideoResult, type VideoSize } from "@/features/try-on/services/look-video-service";
import { limitsFor } from "@/features/try-on/services/try-on-service";
import { runPostgresTransaction } from "@/lib/server/database/postgres";

// Look videos on the Photos page (ADR 0103). The workspace and what the member may make come from the
// verified session only.

const TRY_ON_ID = /^tryon_[0-9a-f-]{36}$/;

export interface VideoChoice {
  readonly size: VideoSize;
  readonly points: number;
  readonly allowed: boolean;
}

export type LookVideoState =
  | { readonly status: "ready"; readonly choices: readonly VideoChoice[]; readonly videos: readonly LookVideo[]; readonly charged: boolean }
  | { readonly status: "unavailable" };

async function asMember() {
  const session = await getPersonalWorkspaceSession();
  if (session.kind !== "authenticated") return null;
  const unlimited = !limitsFor(session.viewer).charge;
  const tier = await runPostgresTransaction((transaction) => memberTier(transaction, session.context.workspaceId)).catch(() => "free" as const);
  const allowed = videoSizesFor(tier, unlimited);
  const service = lookVideoServiceFor(session.context, { allowed, charge: !unlimited });
  return service ? { service, allowed, charged: !unlimited } : null;
}

// Without a photo (null): the lengths and their points only, to show before one is chosen.
export async function lookVideoState(photoId: unknown): Promise<LookVideoState> {
  if (photoId !== null && (typeof photoId !== "string" || !TRY_ON_ID.test(photoId))) return { status: "unavailable" };
  try {
    const member = await asMember();
    if (!member) return { status: "unavailable" };
    const choices = (Object.keys(VIDEO_SIZES) as VideoSize[]).map((size) => ({ size, points: VIDEO_SIZES[size].points, allowed: member.allowed.includes(size) }));
    return { status: "ready", choices, videos: photoId === null ? [] : await member.service.forPhoto(photoId), charged: member.charged };
  } catch (error) {
    console.warn("Look videos could not be read:", (error as Error)?.name, (error as Error)?.message);
    return { status: "unavailable" };
  }
}

export async function startLookVideo(photoId: unknown, size: unknown): Promise<StartVideoResult> {
  if (typeof photoId !== "string" || !TRY_ON_ID.test(photoId) || !isVideoSize(size)) return { status: "unavailable" };
  try {
    const member = await asMember();
    return member ? await member.service.start(photoId, size) : { status: "unavailable" };
  } catch (error) {
    console.warn("Look video could not start:", (error as Error)?.name, (error as Error)?.message);
    return { status: "unavailable" };
  }
}

export async function advanceLookVideo(id: unknown): Promise<LookVideo | null> {
  if (typeof id !== "string" || !TRY_ON_ID.test(id)) return null;
  try {
    const member = await asMember();
    const result = member ? await member.service.advance(id) : null;
    if (result?.status === "ready") revalidatePath("/photos");
    return result;
  } catch {
    return null;
  }
}

export async function listSavedVideos(): Promise<readonly import("@/features/try-on/services/look-video-service").SavedVideo[] | null> {
  try { const member = await asMember(); return member ? member.service.library() : null; } catch { return null; }
}
export async function deleteSavedVideo(id: unknown): Promise<boolean> {
  if (typeof id !== "string" || !TRY_ON_ID.test(id)) return false;
  try { const member = await asMember(); const removed = member ? await member.service.remove(id) : false; if (removed) revalidatePath("/photos"); return removed; } catch { return false; }
}
