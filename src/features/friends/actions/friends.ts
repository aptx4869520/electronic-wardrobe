"use server";

import { revalidatePath } from "next/cache";
import { getPersonalWorkspaceSession } from "@/features/auth/personal-workspace-session";
import {
  createPostgresFriendRepository,
  type FriendRepository,
  type SendFriendRequestResult,
} from "@/features/friends/repositories/postgres-friend-repository";
import { runPostgresTransaction } from "@/lib/server/database/postgres";

// Friend actions (ADR 0023). The member acting comes from the verified session only; the client
// supplies the other person's user ID or a friendship ID, and the repository refuses anything the
// member is not part of.

export type FriendActionResult =
  | { readonly ok: true; readonly outcome?: SendFriendRequestResult }
  | { readonly ok: false; readonly reason: "sign-in-required" | "invalid" | "failed" };

const ID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;

async function asMember<Result extends FriendActionResult>(
  act: (friends: FriendRepository) => Promise<Result>,
): Promise<FriendActionResult> {
  const session = await getPersonalWorkspaceSession();
  if (session.kind === "unauthenticated" || session.kind === "auth-not-configured") {
    return { ok: false, reason: "sign-in-required" };
  }
  if (session.kind !== "authenticated") return { ok: false, reason: "failed" };
  try {
    const result = await act(createPostgresFriendRepository(runPostgresTransaction, session.context.appUserId));
    revalidatePath("/profile");
    return result;
  } catch {
    return { ok: false, reason: "failed" };
  }
}

export async function sendFriendRequest(userId: unknown): Promise<FriendActionResult> {
  if (typeof userId !== "string" || !ID_PATTERN.test(userId)) return { ok: false, reason: "invalid" };
  return asMember(async (friends) => ({ ok: true as const, outcome: await friends.sendRequest(userId) }));
}

export async function acceptFriendRequest(friendshipId: unknown): Promise<FriendActionResult> {
  if (typeof friendshipId !== "string" || !ID_PATTERN.test(friendshipId)) return { ok: false, reason: "invalid" };
  return asMember(async (friends) =>
    (await friends.accept(friendshipId)) ? { ok: true as const } : { ok: false as const, reason: "invalid" as const });
}

// Declines an incoming request, cancels an outgoing one, or ends a friendship.
export async function removeFriendship(friendshipId: unknown): Promise<FriendActionResult> {
  if (typeof friendshipId !== "string" || !ID_PATTERN.test(friendshipId)) return { ok: false, reason: "invalid" };
  return asMember(async (friends) =>
    (await friends.remove(friendshipId)) ? { ok: true as const } : { ok: false as const, reason: "invalid" as const });
}

export async function setFriendSharing(friendshipId: unknown, shares: unknown): Promise<FriendActionResult> {
  if (typeof friendshipId !== "string" || !ID_PATTERN.test(friendshipId) || typeof shares !== "boolean") {
    return { ok: false, reason: "invalid" };
  }
  return asMember(async (friends) =>
    (await friends.setSharing(friendshipId, shares))
      ? { ok: true as const }
      : { ok: false as const, reason: "invalid" as const });
}
