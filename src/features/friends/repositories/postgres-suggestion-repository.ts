import { randomUUID } from "node:crypto";
import type { TransactionRunner } from "@/lib/server/database/transaction";

// Looks friends put together for each other (ADR 0030). Every call is made as one signed-in
// member (`viewerId`): they can send a look built from a friend's shared wardrobe, and answer
// the ones sent to them. The garments always belong to the recipient.

export const SUGGESTION_LIMITS = {
  maxGarments: 8,
  nameLength: 80,
  noteLength: 280,
  // Unanswered suggestions one member may have waiting with the same friend.
  pendingPerFriend: 10,
} as const;

export type SendSuggestionResult = "sent" | "not-found" | "invalid" | "too-many";

export interface LookSuggestion {
  readonly id: string;
  readonly fromUserId: string;
  readonly fromName: string;
  readonly name: string;
  readonly note: string | null;
  readonly garmentIds: readonly string[];
  readonly createdAt: Date;
}

export interface SuggestionRepository {
  send(input: {
    readonly toUserId: string;
    readonly name: string;
    readonly note: string | null;
    readonly garmentIds: readonly string[];
  }): Promise<SendSuggestionResult>;
  inbox(): Promise<readonly LookSuggestion[]>;
  // Answers a suggestion sent to the viewer; returns it, or null if it is not theirs or not pending.
  respond(id: string, accept: boolean): Promise<LookSuggestion | null>;
  // Things waiting for the viewer: friend requests and suggestions.
  pendingCounts(): Promise<{ readonly requests: number; readonly suggestions: number }>;
}

interface SuggestionRow {
  readonly id: string;
  readonly from_user_id: string;
  readonly from_name: string;
  readonly name: string;
  readonly note: string | null;
  readonly garment_ids: string[];
  readonly created_at: Date;
}

const toSuggestion = (row: SuggestionRow): LookSuggestion => ({
  id: row.id,
  fromUserId: row.from_user_id,
  fromName: row.from_name,
  name: row.name,
  note: row.note,
  garmentIds: row.garment_ids,
  createdAt: row.created_at,
});

export function createPostgresSuggestionRepository(run: TransactionRunner, viewerId: string): SuggestionRepository {
  return {
    async send({ toUserId, name, note, garmentIds }) {
      const ids = [...new Set(garmentIds)];
      const trimmedName = name.trim();
      const trimmedNote = note?.trim() || null;
      if (
        toUserId === viewerId
        || ids.length === 0
        || ids.length > SUGGESTION_LIMITS.maxGarments
        || !trimmedName
        || trimmedName.length > SUGGESTION_LIMITS.nameLength
        || (trimmedNote?.length ?? 0) > SUGGESTION_LIMITS.noteLength
      ) {
        return "invalid";
      }
      return run(async (transaction) => {
        // Only a friend who shares their wardrobe with the viewer, with no block either way.
        const shared = await transaction.query<{ workspace_id: string }>(
          `select w.id as workspace_id
             from public.friendships as f
             join public.workspaces as w on w.created_by_app_user_id = $2 and w.kind = 'personal'
            where f.status = 'accepted'
              and ((f.requester_id = $1 and f.addressee_id = $2 and f.addressee_shares)
                or (f.requester_id = $2 and f.addressee_id = $1 and f.requester_shares))
              and not exists (select 1 from public.user_blocks b
                               where (b.blocker_id = $1 and b.blocked_id = $2)
                                  or (b.blocker_id = $2 and b.blocked_id = $1))`,
          [viewerId, toUserId],
        );
        const workspaceId = shared.rows[0]?.workspace_id;
        if (!workspaceId) return "not-found";

        // Every piece is the friend's and one they let friends see.
        const visible = await transaction.query<{ count: string }>(
          `select count(*) from public.garments
            where workspace_id = $1 and id = any($2) and not hidden_from_friends`,
          [workspaceId, ids],
        );
        if (Number(visible.rows[0]?.count ?? 0) !== ids.length) return "invalid";

        const waiting = await transaction.query<{ count: string }>(
          `select count(*) from public.look_suggestions
            where from_user_id = $1 and to_user_id = $2 and status = 'pending'`,
          [viewerId, toUserId],
        );
        if (Number(waiting.rows[0]?.count ?? 0) >= SUGGESTION_LIMITS.pendingPerFriend) return "too-many";

        await transaction.query(
          `insert into public.look_suggestions (id, from_user_id, to_user_id, name, note, garment_ids)
           values ($1, $2, $3, $4, $5, $6)`,
          [`sug_${randomUUID()}`, viewerId, toUserId, trimmedName, trimmedNote, ids],
        );
        return "sent";
      });
    },

    async inbox() {
      return run(async (transaction) => {
        const result = await transaction.query<SuggestionRow>(
          `select s.id, s.from_user_id, u.display_name as from_name, s.name, s.note, s.garment_ids, s.created_at
             from public.look_suggestions s
             join public.app_users u on u.id = s.from_user_id
            where s.to_user_id = $1 and s.status = 'pending'
            order by s.created_at desc`,
          [viewerId],
        );
        return result.rows.map(toSuggestion);
      });
    },

    async respond(id, accept) {
      return run(async (transaction) => {
        const result = await transaction.query<SuggestionRow>(
          `update public.look_suggestions as s
              set status = $3, responded_at = now()
             from public.app_users u
            where s.id = $1 and s.to_user_id = $2 and s.status = 'pending' and u.id = s.from_user_id
        returning s.id, s.from_user_id, u.display_name as from_name, s.name, s.note, s.garment_ids, s.created_at`,
          [id, viewerId, accept ? "accepted" : "dismissed"],
        );
        return result.rows[0] ? toSuggestion(result.rows[0]) : null;
      });
    },

    async pendingCounts() {
      return run(async (transaction) => {
        const result = await transaction.query<{ requests: string; suggestions: string }>(
          `select (select count(*) from public.friendships where addressee_id = $1 and status = 'pending') as requests,
                  (select count(*) from public.look_suggestions where to_user_id = $1 and status = 'pending') as suggestions`,
          [viewerId],
        );
        return {
          requests: Number(result.rows[0]?.requests ?? 0),
          suggestions: Number(result.rows[0]?.suggestions ?? 0),
        };
      });
    },
  };
}
