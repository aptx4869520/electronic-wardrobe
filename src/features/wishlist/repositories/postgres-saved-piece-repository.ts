import type { GarmentCategory, GarmentSeason } from "@/features/garments/types";
import type { TransactionRunner } from "@/lib/server/database/transaction";

// A member's Wishlist (ADR 0045): friends' pieces they saved. Bound to one signed-in member
// (`viewerId`). A saved piece is shown only while its owner still lets the member see it, the
// same rule as a friend's closet (ADR 0023, 0030): an accepted friendship, the owner sharing with
// this friend, no block either way, and the piece not hidden from friends.

export interface SavedPiece {
  readonly garmentId: string;
  readonly name: string;
  readonly brand: string | null;
  readonly category: GarmentCategory;
  readonly color: string | null;
  readonly material: string | null;
  readonly season: GarmentSeason | null;
  readonly ownerId: string;
  readonly ownerName: string;
  readonly workspaceId: string;
  readonly savedAt: Date;
}

export interface SavedPieceRepository {
  // True when saved now or already; false when the member may not see the piece.
  save(garmentId: string): Promise<boolean>;
  remove(garmentId: string): Promise<void>;
  // Which of these pieces the member has saved.
  savedAmong(garmentIds: readonly string[]): Promise<ReadonlySet<string>>;
  // Saved pieces the member may still see, newest first.
  list(): Promise<readonly SavedPiece[]>;
}

const LIST_LIMIT = 200;

// `$1` is the viewer; `g` a garment, `w` its personal workspace.
const VISIBLE_TO_VIEWER = `
  w.created_by_app_user_id <> $1
  and not g.hidden_from_friends
  and g.archived_at is null
  and exists (
    select 1 from public.friendships f
     where f.status = 'accepted'
       and ((f.requester_id = $1 and f.addressee_id = w.created_by_app_user_id and f.addressee_shares)
         or (f.requester_id = w.created_by_app_user_id and f.addressee_id = $1 and f.requester_shares)))
  and not exists (
    select 1 from public.user_blocks b
     where (b.blocker_id = $1 and b.blocked_id = w.created_by_app_user_id)
        or (b.blocker_id = w.created_by_app_user_id and b.blocked_id = $1))`;

interface SavedRow {
  readonly garment_id: string;
  readonly name: string;
  readonly brand: string | null;
  readonly category: GarmentCategory;
  readonly color: string | null;
  readonly material: string | null;
  readonly season: GarmentSeason | null;
  readonly owner_id: string;
  readonly owner_name: string;
  readonly workspace_id: string;
  readonly saved_at: Date;
}

export function createPostgresSavedPieceRepository(run: TransactionRunner, viewerId: string): SavedPieceRepository {
  return {
    async save(garmentId) {
      return run(async (transaction) => {
        const result = await transaction.query(
          `insert into public.saved_pieces (app_user_id, garment_id)
           select $1, g.id
             from public.garments g
             join public.workspaces w on w.id = g.workspace_id and w.kind = 'personal'
            where g.id = $2 and ${VISIBLE_TO_VIEWER}
           on conflict (app_user_id, garment_id) do update set app_user_id = excluded.app_user_id`,
          [viewerId, garmentId],
        );
        return (result.rowCount ?? 0) > 0;
      });
    },

    async remove(garmentId) {
      await run(async (transaction) => {
        await transaction.query("delete from public.saved_pieces where app_user_id = $1 and garment_id = $2", [viewerId, garmentId]);
      });
    },

    async savedAmong(garmentIds) {
      if (garmentIds.length === 0) return new Set();
      return run(async (transaction) => {
        const result = await transaction.query<{ garment_id: string }>(
          "select garment_id from public.saved_pieces where app_user_id = $1 and garment_id = any($2::text[])",
          [viewerId, [...garmentIds]],
        );
        return new Set(result.rows.map((row) => row.garment_id));
      });
    },

    async list() {
      return run(async (transaction) => {
        const result = await transaction.query<SavedRow>(
          `select g.id as garment_id, g.name, g.brand, g.category, g.color, g.material, g.season,
                  owner.id as owner_id, owner.display_name as owner_name, w.id as workspace_id,
                  s.created_at as saved_at
             from public.saved_pieces s
             join public.garments g on g.id = s.garment_id
             join public.workspaces w on w.id = g.workspace_id and w.kind = 'personal'
             join public.app_users owner on owner.id = w.created_by_app_user_id
            where s.app_user_id = $1 and ${VISIBLE_TO_VIEWER}
            order by s.created_at desc, g.id desc
            limit ${LIST_LIMIT}`,
          [viewerId],
        );
        return result.rows.map((row) => ({
          garmentId: row.garment_id,
          name: row.name,
          brand: row.brand,
          category: row.category,
          color: row.color,
          material: row.material,
          season: row.season,
          ownerId: row.owner_id,
          ownerName: row.owner_name,
          workspaceId: row.workspace_id,
          savedAt: row.saved_at,
        }));
      });
    },
  };
}
