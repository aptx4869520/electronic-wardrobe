import { randomUUID } from "node:crypto";
import type { AuthorizedPersonalWorkspaceContext } from "@/features/auth/services/bootstrap-personal-workspace";
import { isCalendarDay } from "@/features/calendar/calendar-day";
import { RepositoryValidationError } from "@/lib/errors/repository-error";
import type { SqlTransaction, TransactionRunner } from "@/lib/server/database/transaction";

// Packing lists (ADR 0099): a trip's name, its days if the member gives them, and the pieces to take,
// each ticked off when packed. Always inside the member's own workspace.

export interface PackingItem {
  readonly garmentId: string;
  readonly packed: boolean;
}

export interface PackingList {
  readonly id: string;
  readonly name: string;
  readonly startsOn: string | null;
  readonly endsOn: string | null;
  readonly items: readonly PackingItem[];
}

export interface PackingListInput {
  readonly name: string;
  readonly startsOn?: string | null;
  readonly endsOn?: string | null;
}

const LIST_ID = /^pack_[0-9a-f-]{36}$/;
export const MAX_PACKING_ITEMS = 120;

function cleanInput(input: PackingListInput) {
  const name = input.name.trim().slice(0, 80);
  if (!name) throw new RepositoryValidationError("A list needs a name");
  const startsOn = input.startsOn || null;
  const endsOn = input.endsOn || null;
  if ((startsOn && !isCalendarDay(startsOn)) || (endsOn && !isCalendarDay(endsOn))) throw new RepositoryValidationError("Unknown day");
  if (startsOn && endsOn && endsOn < startsOn) throw new RepositoryValidationError("The trip ends before it starts");
  return { name, startsOn, endsOn };
}

export function createPostgresPackingRepository(
  runTransaction: TransactionRunner,
  context: Pick<AuthorizedPersonalWorkspaceContext, "workspaceId">,
) {
  const { workspaceId } = context;

  // Throws unless the list is this member's.
  async function own(transaction: SqlTransaction, listId: string) {
    if (!LIST_ID.test(listId)) throw new RepositoryValidationError("Unknown list");
    const found = await transaction.query("select 1 from public.packing_lists where id = $1 and workspace_id = $2 for update", [listId, workspaceId]);
    if (!found.rowCount) throw new RepositoryValidationError("Unknown list");
  }

  return {
    // Every list, newest first, with its pieces.
    async list(): Promise<readonly PackingList[]> {
      return runTransaction(async (transaction) => {
        const lists = await transaction.query<{ id: string; name: string; starts_on: string | null; ends_on: string | null }>(
          `select id, name, starts_on::text as starts_on, ends_on::text as ends_on
             from public.packing_lists where workspace_id = $1 order by created_at desc`,
          [workspaceId],
        );
        const items = await transaction.query<{ list_id: string; garment_id: string; packed: boolean }>(
          `select i.list_id, i.garment_id, i.packed
             from public.packing_list_items i join public.packing_lists l on l.id = i.list_id
            where l.workspace_id = $1 order by i.added_at, i.garment_id`,
          [workspaceId],
        );
        return lists.rows.map((row) => ({
          id: row.id,
          name: row.name,
          startsOn: row.starts_on,
          endsOn: row.ends_on,
          items: items.rows.filter((item) => item.list_id === row.id).map((item) => ({ garmentId: item.garment_id, packed: item.packed })),
        }));
      });
    },

    async create(input: PackingListInput): Promise<string> {
      const { name, startsOn, endsOn } = cleanInput(input);
      const id = `pack_${randomUUID()}`;
      await runTransaction((transaction) => transaction.query(
        `insert into public.packing_lists (id, workspace_id, name, starts_on, ends_on) values ($1, $2, $3, $4::date, $5::date)`,
        [id, workspaceId, name, startsOn, endsOn],
      ));
      return id;
    },

    // A new list from an old one (a past trip packed again): the same pieces still in the wardrobe,
    // none ticked yet.
    async copy(listId: string, input: PackingListInput): Promise<string> {
      const { name, startsOn, endsOn } = cleanInput(input);
      const id = `pack_${randomUUID()}`;
      await runTransaction(async (transaction) => {
        await own(transaction, listId);
        await transaction.query(
          `insert into public.packing_lists (id, workspace_id, name, starts_on, ends_on) values ($1, $2, $3, $4::date, $5::date)`,
          [id, workspaceId, name, startsOn, endsOn],
        );
        await transaction.query(
          `insert into public.packing_list_items (list_id, garment_id)
             select $1, i.garment_id from public.packing_list_items i
               join public.garments g on g.id = i.garment_id and g.workspace_id = $3
              where i.list_id = $2
              order by i.added_at, i.garment_id
              limit ${MAX_PACKING_ITEMS}`,
          [id, listId, workspaceId],
        );
      });
      return id;
    },

    async update(listId: string, input: PackingListInput): Promise<void> {
      const { name, startsOn, endsOn } = cleanInput(input);
      await runTransaction(async (transaction) => {
        await own(transaction, listId);
        await transaction.query(
          "update public.packing_lists set name = $2, starts_on = $3::date, ends_on = $4::date, updated_at = now() where id = $1",
          [listId, name, startsOn, endsOn],
        );
      });
    },

    async remove(listId: string): Promise<void> {
      await runTransaction(async (transaction) => {
        await own(transaction, listId);
        await transaction.query("delete from public.packing_lists where id = $1", [listId]);
      });
    },

    // Puts a piece on the list or takes it off. The piece must be in this wardrobe.
    async setPiece(listId: string, garmentId: string, onList: boolean): Promise<void> {
      await runTransaction(async (transaction) => {
        await own(transaction, listId);
        if (!onList) {
          await transaction.query("delete from public.packing_list_items where list_id = $1 and garment_id = $2", [listId, garmentId]);
          return;
        }
        const piece = await transaction.query("select 1 from public.garments where id = $1 and workspace_id = $2 and archived_at is null", [garmentId, workspaceId]);
        if (!piece.rowCount) throw new RepositoryValidationError("A piece is not in this wardrobe");
        const count = await transaction.query<{ count: string }>("select count(*) from public.packing_list_items where list_id = $1", [listId]);
        if (Number(count.rows[0]?.count ?? 0) >= MAX_PACKING_ITEMS) throw new RepositoryValidationError("The list is full");
        await transaction.query(
          "insert into public.packing_list_items (list_id, garment_id) values ($1, $2) on conflict do nothing",
          [listId, garmentId],
        );
        await transaction.query("update public.packing_lists set updated_at = now() where id = $1", [listId]);
      });
    },

    async setPacked(listId: string, garmentId: string, packed: boolean): Promise<void> {
      await runTransaction(async (transaction) => {
        await own(transaction, listId);
        await transaction.query(
          "update public.packing_list_items set packed = $3 where list_id = $1 and garment_id = $2",
          [listId, garmentId, packed],
        );
      });
    },
  };
}

export type PackingRepository = ReturnType<typeof createPostgresPackingRepository>;
