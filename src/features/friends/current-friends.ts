import "server-only";
import { getPersonalWorkspaceSession } from "@/features/auth/personal-workspace-session";
import type { FriendsPanelProps } from "@/features/friends/components/friends-panel";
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
    const [inviteCode, list, blocked, suggestions, sent] = await Promise.all([
      repository.inviteCode(),
      repository.list(),
      repository.listBlocked(),
      suggestionRepository.inbox(),
      suggestionRepository.sent(),
    ]);
    return {
      inviteCode,
      friends: list.friends.map((friend) => ({
        friendshipId: friend.friendshipId,
        userId: friend.user.id,
        name: friend.user.displayName,
        iShare: friend.iShare,
        theyShare: friend.theyShare,
      })),
      incoming: list.incoming.map((request) => ({
        friendshipId: request.friendshipId,
        userId: request.user.id,
        name: request.user.displayName,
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
