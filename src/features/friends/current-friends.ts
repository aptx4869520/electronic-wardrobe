import "server-only";
import { getPersonalWorkspaceSession } from "@/features/auth/personal-workspace-session";
import type { FriendsPanelProps } from "@/features/friends/components/friends-panel";
import type { Garment } from "@/features/garments/types";
import { createPostgresFriendRepository } from "@/features/friends/repositories/postgres-friend-repository";
import {
  createPostgresSuggestionRepository,
  type LookSuggestion,
} from "@/features/friends/repositories/postgres-suggestion-repository";
import { runPostgresTransaction } from "@/lib/server/database/postgres";

// The signed-in member's friends and invite code for the profile, or null when there is no
// member session or the database is unavailable (the profile then simply has no friends panel).
export type CurrentFriends = Omit<FriendsPanelProps, "suggestions"> & { readonly suggestions: readonly LookSuggestion[] };

export async function getCurrentFriends(): Promise<CurrentFriends | null> {
  const session = await getPersonalWorkspaceSession();
  if (session.kind !== "authenticated") return null;
  try {
    const repository = createPostgresFriendRepository(runPostgresTransaction, session.context.appUserId);
    const suggestionRepository = createPostgresSuggestionRepository(runPostgresTransaction, session.context.appUserId);
    const [inviteCode, autoAcceptByCode, list, blocked, suggestions, sent] = await Promise.all([
      repository.inviteCode(),
      repository.autoAcceptByCode(),
      repository.list(),
      repository.listBlocked(),
      suggestionRepository.inbox(),
      suggestionRepository.sent(),
    ]);
    return {
      inviteCode,
      autoAcceptByCode,
      friends: list.friends.map((friend) => ({
        friendshipId: friend.friendshipId,
        userId: friend.user.id,
        name: friend.user.displayName,
        avatarUrl: friend.user.avatarUrl,
        iShare: friend.iShare,
        theyShare: friend.theyShare,
      })),
      incoming: list.incoming.map((request) => ({
        friendshipId: request.friendshipId,
        userId: request.user.id,
        name: request.user.displayName,
        avatarUrl: request.user.avatarUrl,
        characterUrl: request.characterUrl,
      })),
      blocked: blocked.map((user) => ({ userId: user.id, name: user.displayName })),
      suggestions,
      sent: sent.map((look) => ({ id: look.id, toName: look.toName, name: look.name, status: look.status })),
      outgoing: list.outgoing.map((request) => ({ friendshipId: request.friendshipId, name: request.user.displayName })),
    };
  } catch {
    return null;
  }
}

// The panel's props: suggested looks are made of the member's own pieces, shown with their pictures.
export function friendsPanelProps(friends: CurrentFriends, garments: readonly Garment[]): FriendsPanelProps {
  const garmentById = new Map(garments.map((garment) => [garment.id, garment]));
  return {
    ...friends,
    suggestions: friends.suggestions.map((suggestion) => ({
      id: suggestion.id,
      fromName: suggestion.fromName,
      fromAvatarUrl: suggestion.fromAvatarUrl,
      fromCharacterUrl: suggestion.fromCharacterUrl,
      name: suggestion.name,
      note: suggestion.note,
      pieces: suggestion.garmentIds.flatMap((id) => {
        const garment = garmentById.get(id);
        return garment ? [{ id, name: garment.name, imageUrl: garment.imageUrl }] : [];
      }),
    })),
  };
}
