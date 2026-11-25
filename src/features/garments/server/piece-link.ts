import "server-only";
import { getPersonalWorkspaceSession } from "@/features/auth/personal-workspace-session";
import { createPostgresFriendRepository } from "@/features/friends/repositories/postgres-friend-repository";
import { runPostgresTransaction } from "@/lib/server/database/postgres";

const MEMBER_GARMENT_ID = /^garment_[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export type PieceLinkTarget =
  | { readonly kind: "page"; readonly href: string }
  | { readonly kind: "sign-in" }
  | { readonly kind: "not-found" };

// Where a shared piece link (/piece/<id>) leads the person who opens it: their own closet when the
// piece is theirs, the friend's closet when the owner shares it with them, the demo closet for a
// demo piece. Anyone else gets "not found", as for a piece that does not exist, so a link never
// tells a stranger whose piece it is.
export async function resolvePieceLink(garmentId: string): Promise<PieceLinkTarget> {
  if (!MEMBER_GARMENT_ID.test(garmentId)) {
    return /^garment_[a-z0-9_]{1,64}$/.test(garmentId)
      ? { kind: "page", href: `/closet?item=${encodeURIComponent(garmentId)}` }
      : { kind: "not-found" };
  }
  const session = await getPersonalWorkspaceSession();
  if (session.kind === "unauthenticated" || session.kind === "auth-not-configured") return { kind: "sign-in" };
  if (session.kind !== "authenticated") return { kind: "not-found" };
  const viewerId = session.context.appUserId;

  const owner = await runPostgresTransaction(async (transaction) => {
    const result = await transaction.query<{ owner_id: string; hidden: boolean }>(
      `select w.created_by_app_user_id as owner_id, (g.hidden_from_friends or g.archived_at is not null) as hidden
         from public.garments g
         join public.workspaces w on w.id = g.workspace_id and w.kind = 'personal'
        where g.id = $1`,
      [garmentId],
    );
    return result.rows[0] ?? null;
  });
  if (!owner) return { kind: "not-found" };
  if (owner.owner_id === viewerId) return { kind: "page", href: `/closet?item=${encodeURIComponent(garmentId)}` };
  if (owner.hidden) return { kind: "not-found" };

  // The friendship, the owner's choice to share with this friend, and blocks (ADR 0023, 0030).
  const shared = await createPostgresFriendRepository(runPostgresTransaction, viewerId).sharedWorkspaceOf(owner.owner_id);
  if (!shared) return { kind: "not-found" };
  return {
    kind: "page",
    href: `/friends?user=${encodeURIComponent(owner.owner_id)}&item=${encodeURIComponent(garmentId)}`,
  };
}
