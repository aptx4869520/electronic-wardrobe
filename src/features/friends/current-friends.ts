import "server-only";
import { getPersonalWorkspaceSession } from "@/features/auth/personal-workspace-session";
import type { FriendsPanelProps } from "@/features/friends/components/friends-panel";
import { createPostgresFriendRepository } from "@/features/friends/repositories/postgres-friend-repository";
import { runPostgresTransaction } from "@/lib/server/database/postgres";

// The signed-in member's friends and invite code for the profile, or null when there is no
// member session or the database is unavailable (the profile then simply has no friends panel).
export async function getCurrentFriends(): Promise<FriendsPanelProps | null> {
  const session = await getPersonalWorkspaceSession();
  if (session.kind !== "authenticated") return null;
  try {
    const repository = createPostgresFriendRepository(runPostgresTransaction, session.context.appUserId);
    const [inviteCode, list] = await Promise.all([repository.inviteCode(), repository.list()]);
    return {
      inviteCode,
      friends: list.friends.map((friend) => ({
        friendshipId: friend.friendshipId,
        userId: friend.user.id,
        name: friend.user.displayName,
        iShare: friend.iShare,
        theyShare: friend.theyShare,
      })),
      incoming: list.incoming.map((request) => ({ friendshipId: request.friendshipId, name: request.user.displayName })),
      outgoing: list.outgoing.map((request) => ({ friendshipId: request.friendshipId, name: request.user.displayName })),
    };
  } catch {
    return null;
  }
}
