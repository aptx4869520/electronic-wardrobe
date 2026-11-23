import "server-only";
import { cleanOutfitPreferences, NO_PREFERENCES, type OutfitPreferences } from "@/features/preferences/outfit-preferences";
import type { TransactionRunner } from "@/lib/server/database/transaction";

// The member's outfit preferences (owner, 2026-11-23), one row per personal workspace.
export function createPostgresOutfitPreferences(runTransaction: TransactionRunner, workspaceId: string) {
  return {
    async read(): Promise<OutfitPreferences> {
      return runTransaction(async (transaction) => {
        const result = await transaction.query<{ sensitivity: string | null; commute: string | null; layering: string | null; styles: string[]; rotation: string | null; notes: string | null }>(
          "select sensitivity, commute, layering, styles, rotation, notes from public.outfit_preferences where workspace_id = $1",
          [workspaceId],
        );
        const row = result.rows[0];
        return row ? cleanOutfitPreferences(row) : NO_PREFERENCES;
      });
    },

    async save(input: unknown): Promise<OutfitPreferences> {
      const preferences = cleanOutfitPreferences(input);
      await runTransaction((transaction) => transaction.query(
        `insert into public.outfit_preferences (workspace_id, sensitivity, commute, layering, styles, rotation, notes, updated_at)
         values ($1, $2, $3, $4, $5, $6, $7, now())
         on conflict (workspace_id) do update set sensitivity = excluded.sensitivity, commute = excluded.commute,
           layering = excluded.layering, styles = excluded.styles, rotation = excluded.rotation, notes = excluded.notes, updated_at = now()`,
        [workspaceId, preferences.sensitivity, preferences.commute, preferences.layering, [...preferences.styles], preferences.rotation, preferences.notes],
      ));
      return preferences;
    },
  };
}
