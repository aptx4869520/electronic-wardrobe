import { isDatabaseError } from "@/lib/server/database/page-cursor";
import type { TransactionRunner } from "@/lib/server/database/transaction";

// The signed-in member's own profile (ADR 0031): the name friends see, an optional @username and a
// short bio. Bound to one verified member; it can read and change only their row.

export const PROFILE_LIMITS = {
  displayName: 60,
  bio: 160,
  username: /^[a-z0-9_.]{3,30}$/,
} as const;

export interface MemberProfile {
  readonly displayName: string;
  readonly username: string | null;
  readonly bio: string | null;
  readonly avatarUrl: string | null;
}

export type UpdateProfileResult = "saved" | "invalid" | "username-taken";

export interface ProfileRepository {
  get(): Promise<MemberProfile | null>;
  update(input: { readonly displayName: string; readonly username: string; readonly bio: string }): Promise<UpdateProfileResult>;
  // The address of the member's picture (their own upload, or the one from their sign-in account).
  setAvatarUrl(url: string): Promise<void>;
}

const UNIQUE_VIOLATION = "23505";

export function createPostgresProfileRepository(run: TransactionRunner, viewerId: string): ProfileRepository {
  return {
    async get() {
      return run(async (transaction) => {
        const result = await transaction.query<{
          display_name: string;
          username: string | null;
          bio: string | null;
          avatar_url: string | null;
        }>("select display_name, username, bio, avatar_url from public.app_users where id = $1", [viewerId]);
        const row = result.rows[0];
        return row
          ? { displayName: row.display_name, username: row.username, bio: row.bio, avatarUrl: row.avatar_url }
          : null;
      });
    },

    async update(input) {
      const displayName = input.displayName.trim();
      const username = input.username.trim().toLowerCase().replace(/^@/, "") || null;
      const bio = input.bio.trim() || null;
      if (
        !displayName
        || displayName.length > PROFILE_LIMITS.displayName
        || (bio?.length ?? 0) > PROFILE_LIMITS.bio
        || (username !== null && !PROFILE_LIMITS.username.test(username))
      ) {
        return "invalid";
      }
      try {
        return await run(async (transaction) => {
          await transaction.query(
            `update public.app_users
                set display_name = $2, username = $3, bio = $4, updated_at = now()
              where id = $1`,
            [viewerId, displayName, username, bio],
          );
          return "saved" as const;
        });
      } catch (error) {
        // Someone else already has this @username (the index ignores case).
        if (isDatabaseError(error) && error.code === UNIQUE_VIOLATION) return "username-taken";
        throw error;
      }
    },

    async setAvatarUrl(url) {
      await run((transaction) => transaction.query(
        "update public.app_users set avatar_url = $2, updated_at = now() where id = $1",
        [viewerId, url],
      ));
    },
  };
}
