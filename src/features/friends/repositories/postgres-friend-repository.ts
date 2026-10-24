import { randomUUID } from "node:crypto";
import { INVITE_CODE_PATTERN, newInviteCode, normalizeInviteCode } from "@/features/friends/invite-code";
import { isDatabaseError } from "@/lib/server/database/page-cursor";
import type { SqlTransaction, TransactionRunner } from "@/lib/server/database/transaction";

const UNIQUE_VIOLATION = "23505";

// Friends (ADR 0023). Every call is made as one signed-in member (`viewerId`, the verified app
// user): it can only read and change relationships that member is part of. A friendship becomes
// real when the person invited accepts it; each side then decides whether the other may see their
// wardrobe (shared by default).

export interface FriendProfile {
  readonly id: string;
  readonly displayName: string;
  readonly avatarUrl: string | null;
}

export interface Friend {
  readonly friendshipId: string;
  readonly user: FriendProfile;
  // Whether I let this friend see my wardrobe, and whether they let me see theirs.
  readonly iShare: boolean;
  readonly theyShare: boolean;
}

export interface FriendRequest {
  readonly friendshipId: string;
  readonly user: FriendProfile;
  readonly createdAt: Date;
}

export interface FriendList {
  readonly friends: readonly Friend[];
  readonly incoming: readonly FriendRequest[];
  readonly outgoing: readonly FriendRequest[];
}

export type SendFriendRequestResult =
  | "sent"
  | "accepted" // they had already asked me: asking back accepts
  | "already-pending"
  | "already-friends"
  | "not-found"
  | "self";

export interface FriendRepository {
  inviteCode(): Promise<string>;
  // A new code; links with the old one stop working.
  regenerateInviteCode(): Promise<string>;
  findByInviteCode(code: string): Promise<FriendProfile | null>;
  sendRequest(userId: string): Promise<SendFriendRequestResult>;
  accept(friendshipId: string): Promise<boolean>;
  // Declines an incoming request, cancels an outgoing one, or ends a friendship.
  remove(friendshipId: string): Promise<boolean>;
  setSharing(friendshipId: string, shares: boolean): Promise<boolean>;
  list(): Promise<FriendList>;
  // The personal workspace of `userId` if they are my friend and share their wardrobe with me.
  sharedWorkspaceOf(userId: string): Promise<{ readonly workspaceId: string; readonly owner: FriendProfile } | null>;
  // Ends any friendship or request with `userId` and stops either asking the other again.
  block(userId: string): Promise<boolean>;
  unblock(userId: string): Promise<boolean>;
  listBlocked(): Promise<readonly FriendProfile[]>;
}

const USER_ID_MAX_LENGTH = 128;

interface FriendshipRow {
  readonly id: string;
  readonly requester_id: string;
  readonly addressee_id: string;
  readonly status: "pending" | "accepted";
  readonly requester_shares: boolean;
  readonly addressee_shares: boolean;
  readonly created_at: Date;
  readonly other_id: string;
  readonly other_name: string;
  readonly other_avatar: string | null;
}

function isUserId(value: string): boolean {
  return value.trim().length > 0 && value.length <= USER_ID_MAX_LENGTH;
}

function profileOf(row: FriendshipRow): FriendProfile {
  return { id: row.other_id, displayName: row.other_name, avatarUrl: row.other_avatar };
}

// Whether either member has blocked the other.
async function blockedBetween(transaction: SqlTransaction, viewerId: string, userId: string): Promise<boolean> {
  const result = await transaction.query(
    `select 1 from public.user_blocks
      where (blocker_id = $1 and blocked_id = $2) or (blocker_id = $2 and blocked_id = $1)`,
    [viewerId, userId],
  );
  return (result.rowCount ?? 0) > 0;
}

async function relationshipWith(transaction: SqlTransaction, viewerId: string, userId: string) {
  const result = await transaction.query<{ id: string; requester_id: string; status: string }>(
    `select id, requester_id, status
       from public.friendships
      where least(requester_id, addressee_id) = least($1, $2)
        and greatest(requester_id, addressee_id) = greatest($1, $2)
      for update`,
    [viewerId, userId],
  );
  return result.rows[0] ?? null;
}

// Gives the member a fresh friend code. Eight characters from 32 make about a trillion codes, so a
// clash is all but impossible; one that does happen is skipped rather than failing the transaction.
async function assignInviteCode(transaction: SqlTransaction, viewerId: string): Promise<string> {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const code = newInviteCode();
    const result = await transaction.query(
      `update public.app_users set invite_code = $2
        where id = $1 and not exists (select 1 from public.app_users where invite_code = $2)`,
      [viewerId, code],
    );
    if (result.rowCount === 1) return code;
  }
  throw new Error("No free friend code");
}

export function createPostgresFriendRepository(run: TransactionRunner, viewerId: string): FriendRepository {
  return {
    async inviteCode() {
      return run(async (transaction) => {
        const existing = await transaction.query<{ invite_code: string | null }>(
          "select invite_code from public.app_users where id = $1 for update",
          [viewerId],
        );
        const current = existing.rows[0]?.invite_code;
        // A long code from before short codes (made by an older deployment) is replaced.
        if (current && INVITE_CODE_PATTERN.test(current)) return current;
        return assignInviteCode(transaction, viewerId);
      });
    },

    async regenerateInviteCode() {
      return run((transaction) => assignInviteCode(transaction, viewerId));
    },

    async findByInviteCode(typed) {
      const code = normalizeInviteCode(typed);
      if (!code) return null;
      return run(async (transaction) => {
        const result = await transaction.query<{ id: string; display_name: string; avatar_url: string | null }>(
          "select id, display_name, avatar_url from public.app_users where invite_code = $1",
          [code],
        );
        const row = result.rows[0];
        // A block in either direction looks the same as a wrong code.
        if (!row || await blockedBetween(transaction, viewerId, row.id)) return null;
        return { id: row.id, displayName: row.display_name, avatarUrl: row.avatar_url };
      });
    },

    async sendRequest(userId) {
      if (userId === viewerId) return "self";
      if (!isUserId(userId)) return "not-found";
      try {
        return await run(async (transaction) => {
          if (await blockedBetween(transaction, viewerId, userId)) return "not-found" as const;
          const existing = await relationshipWith(transaction, viewerId, userId);
          if (existing?.status === "accepted") return "already-friends";
          if (existing && existing.requester_id === viewerId) return "already-pending";
          if (existing) {
            await transaction.query(
              "update public.friendships set status = 'accepted', responded_at = now() where id = $1",
              [existing.id],
            );
            return "accepted";
          }
          const inserted = await transaction.query(
            `insert into public.friendships (id, requester_id, addressee_id)
             select $1, $2, id from public.app_users where id = $3`,
            [`frd_${randomUUID()}`, viewerId, userId],
          );
          return (inserted.rowCount ?? 0) > 0 ? "sent" : "not-found";
        });
      } catch (error) {
        // Both asked at the same moment: the other request won the pair's unique index.
        if (isDatabaseError(error) && error.code === UNIQUE_VIOLATION) return "already-pending";
        throw error;
      }
    },

    async accept(friendshipId) {
      return run(async (transaction) => {
        const result = await transaction.query(
          `update public.friendships set status = 'accepted', responded_at = now()
            where id = $1 and addressee_id = $2 and status = 'pending'`,
          [friendshipId, viewerId],
        );
        return (result.rowCount ?? 0) > 0;
      });
    },

    async remove(friendshipId) {
      return run(async (transaction) => {
        const result = await transaction.query(
          "delete from public.friendships where id = $1 and (requester_id = $2 or addressee_id = $2)",
          [friendshipId, viewerId],
        );
        return (result.rowCount ?? 0) > 0;
      });
    },

    async setSharing(friendshipId, shares) {
      return run(async (transaction) => {
        const result = await transaction.query(
          `update public.friendships
              set requester_shares = case when requester_id = $2 then $3 else requester_shares end,
                  addressee_shares = case when addressee_id = $2 then $3 else addressee_shares end
            where id = $1 and status = 'accepted' and (requester_id = $2 or addressee_id = $2)`,
          [friendshipId, viewerId, shares],
        );
        return (result.rowCount ?? 0) > 0;
      });
    },

    async list() {
      return run(async (transaction) => {
        const result = await transaction.query<FriendshipRow>(
          `select f.id, f.requester_id, f.addressee_id, f.status, f.requester_shares, f.addressee_shares,
                  f.created_at, other.id as other_id, other.display_name as other_name,
                  other.avatar_url as other_avatar
             from public.friendships as f
             join public.app_users as other
               on other.id = case when f.requester_id = $1 then f.addressee_id else f.requester_id end
            where f.requester_id = $1 or f.addressee_id = $1
            order by other.display_name, f.created_at`,
          [viewerId],
        );
        const friends: Friend[] = [];
        const incoming: FriendRequest[] = [];
        const outgoing: FriendRequest[] = [];
        for (const row of result.rows) {
          const asked = row.requester_id === viewerId;
          if (row.status === "accepted") {
            friends.push({
              friendshipId: row.id,
              user: profileOf(row),
              iShare: asked ? row.requester_shares : row.addressee_shares,
              theyShare: asked ? row.addressee_shares : row.requester_shares,
            });
          } else {
            (asked ? outgoing : incoming).push({ friendshipId: row.id, user: profileOf(row), createdAt: row.created_at });
          }
        }
        return { friends, incoming, outgoing };
      });
    },

    async sharedWorkspaceOf(userId) {
      if (!isUserId(userId) || userId === viewerId) return null;
      return run(async (transaction) => {
        const result = await transaction.query<{
          workspace_id: string;
          id: string;
          display_name: string;
          avatar_url: string | null;
        }>(
          `select w.id as workspace_id, owner.id, owner.display_name, owner.avatar_url
             from public.friendships as f
             join public.app_users as owner on owner.id = $2
             join public.workspaces as w on w.created_by_app_user_id = owner.id and w.kind = 'personal'
            where f.status = 'accepted'
              and ((f.requester_id = $1 and f.addressee_id = $2 and f.addressee_shares)
                or (f.requester_id = $2 and f.addressee_id = $1 and f.requester_shares))
              and not exists (select 1 from public.user_blocks b
                               where (b.blocker_id = $1 and b.blocked_id = $2)
                                  or (b.blocker_id = $2 and b.blocked_id = $1))`,
          [viewerId, userId],
        );
        const row = result.rows[0];
        return row
          ? { workspaceId: row.workspace_id, owner: { id: row.id, displayName: row.display_name, avatarUrl: row.avatar_url } }
          : null;
      });
    },

    async block(userId) {
      if (!isUserId(userId) || userId === viewerId) return false;
      return run(async (transaction) => {
        const inserted = await transaction.query(
          `insert into public.user_blocks (blocker_id, blocked_id)
           select $1, id from public.app_users where id = $2
           on conflict do nothing`,
          [viewerId, userId],
        );
        await transaction.query(
          `delete from public.friendships
            where least(requester_id, addressee_id) = least($1, $2)
              and greatest(requester_id, addressee_id) = greatest($1, $2)`,
          [viewerId, userId],
        );
        // Pending suggestions between them go too.
        await transaction.query(
          `delete from public.look_suggestions
            where status = 'pending'
              and ((from_user_id = $1 and to_user_id = $2) or (from_user_id = $2 and to_user_id = $1))`,
          [viewerId, userId],
        );
        return (inserted.rowCount ?? 0) > 0;
      });
    },

    async unblock(userId) {
      return run(async (transaction) => {
        const result = await transaction.query(
          "delete from public.user_blocks where blocker_id = $1 and blocked_id = $2",
          [viewerId, userId],
        );
        return (result.rowCount ?? 0) > 0;
      });
    },

    async listBlocked() {
      return run(async (transaction) => {
        const result = await transaction.query<{ id: string; display_name: string; avatar_url: string | null }>(
          `select u.id, u.display_name, u.avatar_url
             from public.user_blocks b join public.app_users u on u.id = b.blocked_id
            where b.blocker_id = $1
            order by u.display_name`,
          [viewerId],
        );
        return result.rows.map((row) => ({ id: row.id, displayName: row.display_name, avatarUrl: row.avatar_url }));
      });
    },
  };
}
