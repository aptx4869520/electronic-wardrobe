import type { AuthorizedPersonalWorkspaceContext } from "@/features/auth/services/bootstrap-personal-workspace";
import { isCalendarDay, type CalendarDay } from "@/features/calendar/calendar-day";
import { RepositoryValidationError } from "@/lib/errors/repository-error";
import type { TransactionRunner } from "@/lib/server/database/transaction";

interface DayRow {
  readonly day: string;
  readonly garment_ids: string[];
  readonly outfit_id: string | null;
  readonly look_name: string;
  readonly note: string | null;
}

const toDay = (row: DayRow): CalendarDay => ({
  day: row.day,
  garmentIds: row.garment_ids,
  outfitId: row.outfit_id,
  lookName: row.look_name,
  note: row.note,
});

// The member's outfit calendar (ADR 0043), always inside their own workspace.
export function createPostgresOutfitCalendarRepository(
  runTransaction: TransactionRunner,
  context: Pick<AuthorizedPersonalWorkspaceContext, "workspaceId">,
) {
  const { workspaceId } = context;

  return {
    // Days from `from` to `to`, both included, in order.
    async listBetween(from: string, to: string): Promise<readonly CalendarDay[]> {
      if (!isCalendarDay(from) || !isCalendarDay(to)) throw new RepositoryValidationError("Unknown day");
      return runTransaction(async (transaction) => {
        const result = await transaction.query<DayRow>(
          `select day::text as day, garment_ids, outfit_id, look_name, note
             from public.outfit_days
            where workspace_id = $1 and day between $2::date and $3::date
            order by day`,
          [workspaceId, from, to],
        );
        return result.rows.map(toDay);
      });
    },

    // Puts a look on a day, replacing what was there. Every piece must be in this workspace.
    async setDay(input: CalendarDay): Promise<CalendarDay> {
      if (!isCalendarDay(input.day)) throw new RepositoryValidationError("Unknown day");
      const garmentIds = [...new Set(input.garmentIds)];
      if (garmentIds.length === 0 || garmentIds.length > 20) throw new RepositoryValidationError("A day needs 1 to 20 pieces");
      const lookName = input.lookName.trim().slice(0, 80);
      if (!lookName) throw new RepositoryValidationError("A day needs a look name");
      return runTransaction(async (transaction) => {
        const owned = await transaction.query<{ count: string }>(
          "select count(*) from public.garments where workspace_id = $1 and id = any($2::text[])",
          [workspaceId, garmentIds],
        );
        if (Number(owned.rows[0]?.count ?? 0) !== garmentIds.length) {
          throw new RepositoryValidationError("A piece is not in this wardrobe");
        }
        const result = await transaction.query<DayRow>(
          `insert into public.outfit_days (workspace_id, day, garment_ids, outfit_id, look_name, note)
           values ($1, $2::date, $3::text[], $4, $5, $6)
           on conflict (workspace_id, day) do update
             set garment_ids = excluded.garment_ids, outfit_id = excluded.outfit_id,
                 look_name = excluded.look_name, note = excluded.note, updated_at = now()
           returning day::text as day, garment_ids, outfit_id, look_name, note`,
          [workspaceId, input.day, garmentIds, input.outfitId, lookName, input.note?.trim().slice(0, 280) || null],
        );
        return toDay(result.rows[0] as DayRow);
      });
    },

    // Clears a day. False when nothing was on it.
    async clearDay(day: string): Promise<boolean> {
      if (!isCalendarDay(day)) throw new RepositoryValidationError("Unknown day");
      return runTransaction(async (transaction) => {
        const result = await transaction.query(
          "delete from public.outfit_days where workspace_id = $1 and day = $2::date",
          [workspaceId, day],
        );
        return (result.rowCount ?? 0) > 0;
      });
    },
  };
}

export type OutfitCalendarRepository = ReturnType<typeof createPostgresOutfitCalendarRepository>;
