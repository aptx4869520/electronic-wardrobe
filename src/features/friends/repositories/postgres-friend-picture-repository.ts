import type { TransactionRunner } from "@/lib/server/database/transaction";

// Which try-on picture friends see for a look (ADR 0078). Bound to one verified workspace: the look
// and the picture are both found only inside it.
export interface FriendPictureRepository {
  // Pins a finished picture to the look, or null to go back to the default mannequin's. False when
  // the look is not this member's, or the picture is not a finished one of theirs.
  pin(outfitId: string, tryOnId: string | null): Promise<boolean>;
  // The stored picture of each pinned try-on that is still there, by try-on ID. A picture made
  // again since (its old row set aside) is gone and left out.
  storageKeys(tryOnIds: readonly string[]): Promise<ReadonlyMap<string, string>>;
}

export function createPostgresFriendPictureRepository(run: TransactionRunner, workspaceId: string): FriendPictureRepository {
  return {
    async pin(outfitId, tryOnId) {
      return run(async (transaction) => {
        const result = await transaction.query(
          `update public.outfits set friend_try_on_id = $3::text
            where workspace_id = $1 and id = $2
              and ($3::text is null or exists (
                select 1 from public.try_on_looks t
                 where t.workspace_id = $1 and t.id = $3::text and t.status = 'ready'
                   and t.storage_key is not null and not starts_with(t.look_key, 'retired:')
              ))`,
          [workspaceId, outfitId, tryOnId],
        );
        return (result.rowCount ?? 0) > 0;
      });
    },

    async storageKeys(tryOnIds) {
      if (tryOnIds.length === 0) return new Map();
      return run(async (transaction) => {
        const result = await transaction.query<{ id: string; storage_key: string }>(
          `select id, storage_key from public.try_on_looks
            where workspace_id = $1 and id = any($2::text[]) and status = 'ready'
              and storage_key is not null and not starts_with(look_key, 'retired:')`,
          [workspaceId, [...tryOnIds]],
        );
        return new Map(result.rows.map((row) => [row.id, row.storage_key]));
      });
    },
  };
}
