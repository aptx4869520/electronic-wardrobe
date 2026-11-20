"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { getPersonalWorkspaceSession } from "@/features/auth/personal-workspace-session";
import {
  createPostgresFriendRepository,
  type FriendRepository,
  type SendFriendRequestResult,
} from "@/features/friends/repositories/postgres-friend-repository";
import { createPostgresSuggestionRepository } from "@/features/friends/repositories/postgres-suggestion-repository";
import { createPostgresCurrentMemberGarmentRepository } from "@/features/garments/repositories/postgres-current-member-garment-repository";
import { createPostgresCurrentMemberOutfitRepository } from "@/features/outfits/repositories/postgres-current-member-outfit-repository";
import { OUTFIT_NAME_MAX_LENGTH } from "@/features/outfits/services/save-outfit";
import { runPostgresTransaction } from "@/lib/server/database/postgres";

// Friend actions (ADR 0023). The member acting comes from the verified session only; the client
// supplies the other person's user ID or a friendship ID, and the repository refuses anything the
// member is not part of.

export type FriendActionResult =
  | { readonly ok: true; readonly outcome?: SendFriendRequestResult }
  | { readonly ok: false; readonly reason: "sign-in-required" | "invalid" | "failed" };

const ID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;
const QR_PASS_PATTERN = /^[A-Za-z0-9_-]{22}$/;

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
    revalidatePath("/friends");
    return result;
  } catch {
    return { ok: false, reason: "failed" };
  }
}

// Adding someone from their invite (ADR 0023 addendum, 2026-10-24): the client sends only the code it
// was given and the QR pass if there was one; whether that makes friends at once is decided here.
export async function addFriendByInvite(code: unknown, pass: unknown): Promise<FriendActionResult> {
  if (typeof code !== "string" || code.length > 512) return { ok: false, reason: "invalid" };
  if (pass !== null && (typeof pass !== "string" || !QR_PASS_PATTERN.test(pass))) return { ok: false, reason: "invalid" };
  return asMember(async (friends) => ({ ok: true as const, outcome: await friends.addByInvite(code, pass) }));
}

// A pass for the QR code being shown, so a friend who scans it becomes a friend at once.
export async function createQrPass(): Promise<{ readonly ok: true; readonly pass: string; readonly expiresAt: string } | { readonly ok: false }> {
  const context = await memberSession();
  if (!context) return { ok: false };
  try {
    const { pass, expiresAt } = await createPostgresFriendRepository(runPostgresTransaction, context.appUserId).qrPass();
    return { ok: true, pass, expiresAt: expiresAt.toISOString() };
  } catch {
    return { ok: false };
  }
}

// Settings → Privacy: whether anyone who types the member's code becomes a friend without asking.
export async function setFriendCodeAutoAccept(on: unknown): Promise<FriendActionResult> {
  if (typeof on !== "boolean") return { ok: false, reason: "invalid" };
  return asMember(async (friends) => {
    await friends.setAutoAcceptByCode(on);
    return { ok: true as const };
  });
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

// --- Invite links, blocks, suggestions and the header's inbox (ADR 0030) ---

async function memberSession() {
  const session = await getPersonalWorkspaceSession();
  return session.kind === "authenticated" ? session.context : null;
}

// A new invite code; links with the old one stop working.
export async function regenerateInviteCode(): Promise<{ readonly ok: true; readonly code: string } | { readonly ok: false }> {
  const context = await memberSession();
  if (!context) return { ok: false };
  try {
    const code = await createPostgresFriendRepository(runPostgresTransaction, context.appUserId).regenerateInviteCode();
    revalidatePath("/profile");
    revalidatePath("/friends");
    return { ok: true, code };
  } catch {
    return { ok: false };
  }
}

export async function blockUser(userId: unknown): Promise<FriendActionResult> {
  if (typeof userId !== "string" || !ID_PATTERN.test(userId)) return { ok: false, reason: "invalid" };
  return asMember(async (friends) =>
    (await friends.block(userId)) ? { ok: true as const } : { ok: false as const, reason: "invalid" as const });
}

export async function unblockUser(userId: unknown): Promise<FriendActionResult> {
  if (typeof userId !== "string" || !ID_PATTERN.test(userId)) return { ok: false, reason: "invalid" };
  return asMember(async (friends) =>
    (await friends.unblock(userId)) ? { ok: true as const } : { ok: false as const, reason: "invalid" as const });
}

export type SuggestionActionResult =
  | { readonly ok: true }
  | { readonly ok: false; readonly message: string };

const GARMENT_ID = /^garment_[0-9a-f-]{36}$/;

// Sends a look made from a friend's shared wardrobe to that friend.
export async function sendLookSuggestion(input: unknown): Promise<SuggestionActionResult> {
  const draft = (input ?? {}) as { toUserId?: unknown; name?: unknown; note?: unknown; garmentIds?: unknown };
  if (
    typeof draft.toUserId !== "string"
    || !ID_PATTERN.test(draft.toUserId)
    || typeof draft.name !== "string"
    || (draft.note !== undefined && draft.note !== null && typeof draft.note !== "string")
    || !Array.isArray(draft.garmentIds)
    || !draft.garmentIds.every((id) => typeof id === "string" && GARMENT_ID.test(id))
  ) {
    return { ok: false, message: "This look could not be sent." };
  }
  const context = await memberSession();
  if (!context) return { ok: false, message: "Sign in to suggest looks." };
  try {
    const result = await createPostgresSuggestionRepository(runPostgresTransaction, context.appUserId).send({
      toUserId: draft.toUserId,
      name: draft.name,
      note: (draft.note as string | null | undefined) ?? null,
      garmentIds: draft.garmentIds as string[],
    });
    if (result === "sent") return { ok: true };
    if (result === "too-many") return { ok: false, message: "This friend has 10 suggestions waiting. Wait for them to answer." };
    if (result === "invalid") return { ok: false, message: "Give the look a name and pick pieces your friend shares." };
    return { ok: false, message: "This friend's wardrobe is no longer shared with you." };
  } catch {
    return { ok: false, message: "Sending is unavailable right now. Try again soon." };
  }
}

// Accepting saves the suggested look to the member's own looks; dismissing just answers it.
export async function respondToSuggestion(input: unknown): Promise<SuggestionActionResult> {
  const { id, accept } = (input ?? {}) as { id?: unknown; accept?: unknown };
  if (typeof id !== "string" || !ID_PATTERN.test(id) || typeof accept !== "boolean") {
    return { ok: false, message: "This suggestion could not be found." };
  }
  const context = await memberSession();
  if (!context) return { ok: false, message: "Sign in to answer suggestions." };
  try {
    const suggestion = await createPostgresSuggestionRepository(runPostgresTransaction, context.appUserId).respond(id, accept);
    if (!suggestion) return { ok: false, message: "This suggestion has already been answered." };
    if (accept) {
      // Pieces deleted since it was sent are left out; the look is saved with what remains.
      const garments = createPostgresCurrentMemberGarmentRepository(runPostgresTransaction, context);
      const still = (await Promise.all(suggestion.garmentIds.map((garmentId) => garments.getById(garmentId))))
        .filter((garment) => garment !== null);
      if (still.length > 0) {
        await createPostgresCurrentMemberOutfitRepository(runPostgresTransaction, context).create({
          id: `outfit_${randomUUID()}`,
          name: suggestion.name.slice(0, OUTFIT_NAME_MAX_LENGTH),
          garmentIds: still.map((garment) => garment.id),
        });
      }
    }
    revalidatePath("/profile");
    revalidatePath("/friends");
    revalidatePath("/model");
    revalidatePath("/outfits");
    return { ok: true };
  } catch {
    return { ok: false, message: "Answering is unavailable right now. Try again soon." };
  }
}

// One thing waiting for the member (ADR 0093): who it is from, with their picture and pixel character.
// `id` is unique across both kinds, so the header can tell which ones it already announced.
export interface InboxItem {
  readonly id: string;
  readonly kind: "request" | "suggestion";
  readonly name: string;
  readonly avatarUrl: string | null;
  readonly characterUrl: string | null;
}

// Newest first in each list.
export interface SocialInbox {
  readonly requests: readonly InboxItem[];
  readonly suggestions: readonly InboxItem[];
}

// What is waiting for the member, for the header (null when signed out or unavailable).
export async function getSocialInbox(): Promise<SocialInbox | null> {
  const context = await memberSession();
  if (!context) return null;
  try {
    const [list, suggestions] = await Promise.all([
      createPostgresFriendRepository(runPostgresTransaction, context.appUserId).list(),
      createPostgresSuggestionRepository(runPostgresTransaction, context.appUserId).inbox(),
    ]);
    return {
      requests: [...list.incoming]
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
        .map((request) => ({
          id: `request:${request.friendshipId}`,
          kind: "request" as const,
          name: request.user.displayName,
          avatarUrl: request.user.avatarUrl,
          characterUrl: request.characterUrl,
        })),
      suggestions: suggestions.map((suggestion) => ({
        id: `suggestion:${suggestion.id}`,
        kind: "suggestion" as const,
        name: suggestion.fromName,
        avatarUrl: suggestion.fromAvatarUrl,
        characterUrl: suggestion.fromCharacterUrl,
      })),
    };
  } catch {
    return null;
  }
}
