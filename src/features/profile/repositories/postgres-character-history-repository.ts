import type { CharacterStyle } from "@/features/profile/character-style";
import type { TransactionRunner } from "@/lib/server/database/transaction";

// A member's saved pixel characters (ADR 0098), newest first, and which one is in use.
export interface SavedCharacter {
  readonly id: string;
  readonly objectKey: string;
  readonly style: CharacterStyle | null;
  readonly version: string;
  readonly createdAt: string;
}

export interface CharacterHistory {
  readonly saved: readonly SavedCharacter[];
  readonly activeId: string | null;
  // The address of the character in use (app_users.character_url), saved or not yet.
  readonly currentUrl: string | null;
  // Extra places bought beyond the free ones.
  readonly slots: number;
}

export interface CharacterHistoryRepository {
  read(): Promise<CharacterHistory>;
  add(entry: Omit<SavedCharacter, "createdAt">): Promise<void>;
  // Puts a saved character in use (or none), with the address of the file now in the usual place.
  setActive(id: string | null, url: string | null): Promise<void>;
  remove(id: string): Promise<void>;
  addSlot(): Promise<number>;
}

export function createPostgresCharacterHistoryRepository(run: TransactionRunner, appUserId: string): CharacterHistoryRepository {
  return {
    async read() {
      return run(async (transaction) => {
        const user = await transaction.query<{ character_id: string | null; character_url: string | null; character_slots: number }>(
          "select character_id, character_url, character_slots from public.app_users where id = $1",
          [appUserId],
        );
        const saved = await transaction.query<{ id: string; object_key: string; style: CharacterStyle | null; version: string; created_at: Date }>(
          `select id, object_key, style, version, created_at from public.member_characters
            where app_user_id = $1 order by created_at desc, id desc`,
          [appUserId],
        );
        return {
          saved: saved.rows.map((row) => ({ id: row.id, objectKey: row.object_key, style: row.style, version: row.version, createdAt: row.created_at.toISOString() })),
          activeId: user.rows[0]?.character_id ?? null,
          currentUrl: user.rows[0]?.character_url ?? null,
          slots: user.rows[0]?.character_slots ?? 0,
        };
      });
    },
    async add(entry) {
      await run((transaction) => transaction.query(
        "insert into public.member_characters (id, app_user_id, object_key, style, version) values ($1, $2, $3, $4, $5)",
        [entry.id, appUserId, entry.objectKey, entry.style, entry.version],
      ));
    },
    async setActive(id, url) {
      await run((transaction) => transaction.query(
        "update public.app_users set character_id = $2, character_url = $3, updated_at = now() where id = $1",
        [appUserId, id, url],
      ));
    },
    async remove(id) {
      await run((transaction) => transaction.query(
        "delete from public.member_characters where id = $1 and app_user_id = $2",
        [id, appUserId],
      ));
    },
    async addSlot() {
      const result = await run((transaction) => transaction.query<{ character_slots: number }>(
        "update public.app_users set character_slots = character_slots + 1, updated_at = now() where id = $1 returning character_slots",
        [appUserId],
      ));
      return result.rows[0]?.character_slots ?? 0;
    },
  };
}
