import type { AuthorizedPersonalWorkspaceContext } from "@/features/auth/services/bootstrap-personal-workspace";
import {
  CURRENT_MEMBER_OUTFIT_MAX_GARMENTS,
  CURRENT_MEMBER_OUTFIT_NAME_MAX_LENGTH,
  type CreateCurrentMemberOutfitInput,
  type CurrentMemberOutfit,
  type CurrentMemberOutfitPage,
  type CurrentMemberOutfitPageOptions,
  type CurrentMemberOutfitRepository,
  type UpdateCurrentMemberOutfitInput,
} from "@/features/outfits/repositories/current-member-outfit-repository";
import {
  RepositoryConflictError,
  RepositoryEntityNotFoundError,
  RepositoryValidationError,
} from "@/lib/errors/repository-error";
import {
  decodePageCursor,
  encodePageCursor,
  exactCreatedAtSql,
  FOREIGN_KEY_VIOLATION,
  isDatabaseError,
  isValidationDatabaseError,
  pageSize,
} from "@/lib/server/database/page-cursor";
import type { SqlTransaction, TransactionRunner } from "@/lib/server/database/transaction";

const OUTFIT_ID = /^outfit_[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

interface OutfitRow {
  readonly id: string;
  readonly name: string;
  readonly garment_ids: string[];
  readonly friend_try_on_id: string | null;
  readonly created_at: Date;
  readonly updated_at: Date;
  readonly created_at_exact: string;
}

// Every read is scoped by `o.workspace_id = $1`; callers append extra predicates, then GROUP BY.
const SELECT_OUTFITS = `
  select o.id, o.name, o.friend_try_on_id, o.created_at, o.updated_at,
         ${exactCreatedAtSql("o")} as created_at_exact,
         coalesce(
           array_agg(oi.garment_id order by oi.position) filter (where oi.garment_id is not null),
           '{}'
         ) as garment_ids
    from public.outfits o
    left join public.outfit_items oi on oi.workspace_id = o.workspace_id and oi.outfit_id = o.id
   where o.workspace_id = $1`;

function toOutfit(row: OutfitRow): CurrentMemberOutfit {
  return {
    id: row.id,
    name: row.name,
    garmentIds: row.garment_ids,
    friendPictureId: row.friend_try_on_id,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  };
}

function validName(value: unknown): string {
  const name = typeof value === "string" ? value.trim() : "";
  if (!name || Array.from(name).length > CURRENT_MEMBER_OUTFIT_NAME_MAX_LENGTH) {
    throw new RepositoryValidationError(
      `Outfit name must contain 1-${CURRENT_MEMBER_OUTFIT_NAME_MAX_LENGTH} characters`,
    );
  }
  return name;
}

function validGarmentIds(value: unknown): string[] {
  if (
    !Array.isArray(value)
    || value.length < 1
    || value.length > CURRENT_MEMBER_OUTFIT_MAX_GARMENTS
    || value.some((id) => typeof id !== "string" || id.trim() === "")
    || new Set(value).size !== value.length
  ) {
    throw new RepositoryValidationError(
      `An outfit needs 1-${CURRENT_MEMBER_OUTFIT_MAX_GARMENTS} distinct garments`,
    );
  }
  return [...value] as string[];
}

const sameGarments = (left: readonly string[], right: readonly string[]) =>
  left.length === right.length && left.every((id, index) => id === right[index]);

async function selectOne(
  transaction: SqlTransaction,
  workspaceId: string,
  id: string,
): Promise<OutfitRow | null> {
  const result = await transaction.query<OutfitRow>(
    `${SELECT_OUTFITS} and o.id = $2 group by o.id`,
    [workspaceId, id],
  );
  return result.rows[0] ?? null;
}

// The garment foreign key carries workspace_id, so a missing garment and another member's
// garment fail the same way and reveal nothing about the other workspace.
async function insertItems(
  transaction: SqlTransaction,
  workspaceId: string,
  outfitId: string,
  garmentIds: readonly string[],
): Promise<void> {
  await transaction.query(
    `insert into public.outfit_items (workspace_id, outfit_id, garment_id, position)
     select $1, $2, item.garment_id, item.ordinality - 1
       from unnest($3::text[]) with ordinality as item(garment_id, ordinality)`,
    [workspaceId, outfitId, garmentIds],
  );
}

function translateWriteError(error: unknown): never {
  if (isDatabaseError(error) && error.code === FOREIGN_KEY_VIOLATION) {
    throw new RepositoryValidationError("One or more garments are unavailable");
  }
  if (isValidationDatabaseError(error)) {
    throw new RepositoryValidationError("Outfit data was rejected by the data store");
  }
  throw error;
}

// Creates a repository bound to one authorized workspace. The context must come from
// server-side session verification (bootstrapPersonalWorkspace), never from client input.
export function createPostgresCurrentMemberOutfitRepository(
  runTransaction: TransactionRunner,
  context: AuthorizedPersonalWorkspaceContext,
): CurrentMemberOutfitRepository {
  const { workspaceId } = context;

  return {
    async listPage(options: CurrentMemberOutfitPageOptions = {}): Promise<CurrentMemberOutfitPage> {
      const limit = pageSize(options.limit);
      const cursor = options.after === undefined ? null : decodePageCursor(options.after);

      return runTransaction(async (transaction) => {
        const values: unknown[] = [workspaceId];
        let text = SELECT_OUTFITS;
        if (cursor) {
          values.push(cursor.createdAt, cursor.id);
          text += " and (o.created_at, o.id) < ($2::timestamptz, $3)";
        }
        values.push(limit + 1);
        text += ` group by o.id order by o.created_at desc, o.id desc limit $${values.length}`;

        const rows = (await transaction.query<OutfitRow>(text, values)).rows;
        const pageRows = rows.slice(0, limit);
        const last = pageRows.at(-1);
        return {
          items: pageRows.map(toOutfit),
          nextCursor: rows.length > limit && last ? encodePageCursor(last.created_at_exact, last.id) : null,
        };
      });
    },

    async getById(id: string): Promise<CurrentMemberOutfit | null> {
      return runTransaction(async (transaction) => {
        const row = await selectOne(transaction, workspaceId, id);
        return row ? toOutfit(row) : null;
      });
    },

    async create(input: CreateCurrentMemberOutfitInput): Promise<CurrentMemberOutfit> {
      if (!OUTFIT_ID.test(input.id)) throw new RepositoryValidationError("Invalid outfit ID");
      const name = validName(input.name);
      const garmentIds = validGarmentIds(input.garmentIds);

      try {
        return await runTransaction(async (transaction) => {
          const inserted = await transaction.query(
            `insert into public.outfits (id, workspace_id, name) values ($1, $2, $3)
             on conflict (id) do nothing`,
            [input.id, workspaceId, name],
          );

          if (inserted.rowCount === 0) {
            // A retry of the same save returns what was stored. Any other reuse of the ID,
            // including an ID owned by another workspace, is a conflict that reveals nothing.
            const existing = await selectOne(transaction, workspaceId, input.id);
            if (existing && existing.name === name && sameGarments(existing.garment_ids, garmentIds)) {
              return toOutfit(existing);
            }
            throw new RepositoryConflictError("Outfit ID is already used for a different outfit");
          }

          await insertItems(transaction, workspaceId, input.id, garmentIds);
          const row = await selectOne(transaction, workspaceId, input.id);
          if (!row) throw new Error("Created outfit could not be read back");
          return toOutfit(row);
        });
      } catch (error) {
        translateWriteError(error);
      }
    },

    async update(id: string, input: UpdateCurrentMemberOutfitInput): Promise<CurrentMemberOutfit> {
      const name = input.name === undefined ? undefined : validName(input.name);
      const garmentIds = input.garmentIds === undefined ? undefined : validGarmentIds(input.garmentIds);

      try {
        return await runTransaction(async (transaction) => {
          // Touch the row even for a garments-only change so updated_at advances, and lock it
          // against concurrent edits for the rest of the transaction.
          const updated = await transaction.query(
            `update public.outfits set name = coalesce($3, name)
              where workspace_id = $1 and id = $2`,
            [workspaceId, id, name ?? null],
          );
          if (updated.rowCount === 0) throw new RepositoryEntityNotFoundError("Outfit", id);

          const before = garmentIds ? await selectOne(transaction, workspaceId, id) : null;
          if (garmentIds && before && !sameGarments(before.garment_ids, garmentIds)) {
            // A picture shared with friends shows the old pieces (ADR 0078); friends see the default
            // mannequin's picture of the new ones until the member shares again.
            await transaction.query(
              "update public.outfits set friend_try_on_id = null where workspace_id = $1 and id = $2",
              [workspaceId, id],
            );
          }
          if (garmentIds) {
            await transaction.query(
              "delete from public.outfit_items where workspace_id = $1 and outfit_id = $2",
              [workspaceId, id],
            );
            await insertItems(transaction, workspaceId, id, garmentIds);
          }

          const row = await selectOne(transaction, workspaceId, id);
          if (!row) throw new RepositoryEntityNotFoundError("Outfit", id);
          return toOutfit(row);
        });
      } catch (error) {
        translateWriteError(error);
      }
    },

    async remove(id: string): Promise<void> {
      await runTransaction(async (transaction) => {
        // outfit_items rows are removed by the outfit foreign key cascade.
        const result = await transaction.query(
          "delete from public.outfits where workspace_id = $1 and id = $2",
          [workspaceId, id],
        );
        if (result.rowCount === 0) throw new RepositoryEntityNotFoundError("Outfit", id);
      });
    },
  };
}
