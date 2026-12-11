import { randomUUID } from "node:crypto";
import type { AuthorizedPersonalWorkspaceContext } from "@/features/auth/services/bootstrap-personal-workspace";
import type {
  CreateCurrentMemberGarmentInput,
  CurrentMemberGarment,
  CurrentMemberGarmentPage,
  CurrentMemberGarmentPageOptions,
  CurrentMemberGarmentRepository,
  GarmentArchive,
  UpdateCurrentMemberGarmentMetadataInput,
} from "@/features/garments/repositories/current-member-garment-repository";
import type { GarmentMeasurements } from "@/features/garments/measurements";
import type { GarmentCategory, GarmentSeason, GarmentStyle } from "@/features/garments/types";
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

// Columns callers may change through updateMetadata, mapped to their table columns.
const METADATA_COLUMNS = {
  name: "name",
  brand: "brand",
  category: "category",
  subcategory: "subcategory",
  color: "color",
  material: "material",
  size: "size",
  season: "season",
  collection: "collection",
  styleNumber: "style_number",
  notes: "notes",
  purchasePrice: "purchase_price",
  purchasedOn: "purchased_on",
  styles: "styles",
  measurements: "measurements",
} as const satisfies Record<keyof UpdateCurrentMemberGarmentMetadataInput, string>;

interface GarmentRow {
  readonly id: string;
  readonly name: string;
  readonly brand: string | null;
  readonly category: GarmentCategory;
  readonly subcategory: string | null;
  readonly color: string | null;
  readonly material: string | null;
  readonly size: string | null;
  readonly season: GarmentSeason | null;
  readonly collection: string | null;
  readonly style_number: string | null;
  readonly notes: string | null;
  readonly purchase_price: number | null;
  readonly purchased_on: string | null;
  readonly styles: GarmentStyle[];
  readonly measurements: GarmentMeasurements | null;
  readonly primary_media_id: string | null;
  readonly hidden_from_friends: boolean;
  readonly is_sample: boolean;
  readonly archived_at: Date | null;
  readonly archive_reason: GarmentArchive["reason"] | null;
  readonly archived_on: string | null;
  readonly sold_price: number | null;
  readonly sold_channel: GarmentArchive["soldChannel"];
  readonly archive_note: string | null;
  readonly created_at: Date;
  readonly updated_at: Date;
  // Microsecond-precision UTC text of created_at; JS Dates keep only milliseconds, so the
  // cursor must carry the database's exact value to compare rows correctly.
  readonly created_at_exact: string;
}

// Every read goes through this select, scoped by `g.workspace_id = $1`. The cover is the
// garment's front image whose upload has finished; a pending or failed image is not a cover.
const SELECT_GARMENTS = `
  select g.id, g.name, g.brand, g.category, g.subcategory, g.color, g.material, g.size, g.season, g.collection, g.style_number, g.notes, g.purchase_price, g.purchased_on::text as purchased_on, g.styles, g.measurements,
         g.hidden_from_friends, g.is_sample, g.created_at, g.updated_at,
         g.archived_at, g.archive_reason, g.archived_on::text as archived_on, g.sold_price, g.sold_channel, g.archive_note,
         ${exactCreatedAtSql("g")} as created_at_exact,
         (select ga.asset_id
            from public.garment_assets ga
            join public.assets a on a.workspace_id = ga.workspace_id and a.id = ga.asset_id
           where ga.workspace_id = g.workspace_id
             and ga.garment_id = g.id
             and ga.role = 'front'
             and a.lifecycle_state = 'ready'
           order by ga.display_order, ga.asset_id
           limit 1) as primary_media_id
    from public.garments g
   where g.workspace_id = $1`;

function toGarment(row: GarmentRow): CurrentMemberGarment {
  return {
    id: row.id,
    name: row.name,
    brand: row.brand,
    category: row.category,
    subcategory: row.subcategory,
    color: row.color,
    material: row.material,
    size: row.size,
    season: row.season,
    collection: row.collection,
    styleNumber: row.style_number,
    notes: row.notes,
    purchasePrice: row.purchase_price,
    purchasedOn: row.purchased_on,
    styles: row.styles ?? [],
    measurements: row.measurements,
    primaryMediaId: row.primary_media_id,
    hiddenFromFriends: row.hidden_from_friends,
    isSample: row.is_sample,
    archive: row.archived_at && row.archive_reason && row.archived_on
      ? { reason: row.archive_reason, on: row.archived_on, soldPrice: row.sold_price, soldChannel: row.sold_channel, note: row.archive_note }
      : null,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  };
}

function translateWriteError(error: unknown): never {
  if (isValidationDatabaseError(error)) {
    throw new RepositoryValidationError("Garment data was rejected by the data store");
  }
  throw error;
}

async function selectOne(
  transaction: SqlTransaction,
  workspaceId: string,
  id: string,
): Promise<GarmentRow | null> {
  const result = await transaction.query<GarmentRow>(`${SELECT_GARMENTS} and g.id = $2`, [workspaceId, id]);
  return result.rows[0] ?? null;
}

// Creates a repository bound to one authorized workspace. The context must come from
// server-side session verification (bootstrapPersonalWorkspace), never from client input.
export function createPostgresCurrentMemberGarmentRepository(
  runTransaction: TransactionRunner,
  context: AuthorizedPersonalWorkspaceContext,
): CurrentMemberGarmentRepository {
  const { workspaceId } = context;

  return {
    async listPage(options: CurrentMemberGarmentPageOptions = {}): Promise<CurrentMemberGarmentPage> {
      const limit = pageSize(options.limit);
      const cursor = options.after === undefined ? null : decodePageCursor(options.after);

      return runTransaction(async (transaction) => {
        const values: unknown[] = [workspaceId];
        // The wardrobe, or the archive (owner, 2026-11-26).
        let text = `${SELECT_GARMENTS} and g.archived_at is ${options.archived ? "not null" : "null"}`;
        if (cursor) {
          values.push(cursor.createdAt, cursor.id);
          text += " and (g.created_at, g.id) < ($2::timestamptz, $3)";
        }
        values.push(limit + 1);
        text += ` order by g.created_at desc, g.id desc limit $${values.length}`;

        const rows = (await transaction.query<GarmentRow>(text, values)).rows;
        const pageRows = rows.slice(0, limit);
        const last = pageRows.at(-1);
        return {
          items: pageRows.map(toGarment),
          nextCursor: rows.length > limit && last ? encodePageCursor(last.created_at_exact, last.id) : null,
        };
      });
    },

    async getById(id: string): Promise<CurrentMemberGarment | null> {
      return runTransaction(async (transaction) => {
        const row = await selectOne(transaction, workspaceId, id);
        return row ? toGarment(row) : null;
      });
    },

    async create(input: CreateCurrentMemberGarmentInput, options = {}): Promise<CurrentMemberGarment> {
      const sample = options.sample === true;
      const id = `garment_${randomUUID()}`;
      try {
        return await runTransaction(async (transaction) => {
          await transaction.query(
            `insert into public.garments
               (id, workspace_id, name, brand, category, color, material, season, notes,
                is_sample, hidden_from_friends, subcategory, purchase_price, styles, measurements, size, purchased_on, collection, style_number)
             values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $10, $11, $12, $13, $14, $15, $16::date, $17, $18)`,
            [
              id,
              workspaceId,
              input.name,
              input.brand ?? null,
              input.category,
              input.color ?? null,
              input.material ?? null,
              input.season ?? null,
              input.notes ?? null,
              sample,
              input.subcategory ?? null,
              input.purchasePrice ?? null,
              [...(input.styles ?? [])],
              input.measurements ?? null,
              input.size ?? null,
              input.purchasedOn ?? null,
              input.collection ?? null,
              input.styleNumber ?? null,
            ],
          );
          const row = await selectOne(transaction, workspaceId, id);
          if (!row) throw new Error("Created garment could not be read back");
          return toGarment(row);
        });
      } catch (error) {
        translateWriteError(error);
      }
    },

    async updateMetadata(
      id: string,
      input: UpdateCurrentMemberGarmentMetadataInput,
    ): Promise<CurrentMemberGarment> {
      // Only known metadata keys reach SQL; anything else in the object is ignored.
      const changes = (Object.keys(METADATA_COLUMNS) as (keyof typeof METADATA_COLUMNS)[])
        .filter((key) => input[key] !== undefined);

      try {
        return await runTransaction(async (transaction) => {
          if (changes.length > 0) {
            const values: unknown[] = [workspaceId, id];
            const assignments = changes.map((key) => {
              values.push(input[key] ?? null);
              return `${METADATA_COLUMNS[key]} = $${values.length}`;
            });
            const result = await transaction.query(
              `update public.garments set ${assignments.join(", ")}
                where workspace_id = $1 and id = $2`,
              values,
            );
            if (result.rowCount === 0) throw new RepositoryEntityNotFoundError("Garment", id);
          }
          const row = await selectOne(transaction, workspaceId, id);
          if (!row) throw new RepositoryEntityNotFoundError("Garment", id);
          return toGarment(row);
        });
      } catch (error) {
        translateWriteError(error);
      }
    },

    async sampleIdsByName(): Promise<ReadonlyMap<string, string>> {
      return runTransaction(async (transaction) => {
        const result = await transaction.query<{ id: string; name: string }>(
          `select id, name from public.garments
            where workspace_id = $1 and is_sample
            order by created_at desc, id desc`,
          [workspaceId],
        );
        // Later rows overwrite earlier ones, so the oldest piece of a name wins.
        return new Map(result.rows.map((row) => [row.name, row.id]));
      });
    },

    async brands(): Promise<readonly string[]> {
      return runTransaction(async (transaction) => {
        const result = await transaction.query<{ brand: string }>(
          `select distinct brand from public.garments
            where workspace_id = $1 and brand is not null and brand <> ''`,
          [workspaceId],
        );
        return result.rows.map((row) => row.brand);
      });
    },

    async hasOwnPieces(): Promise<boolean> {
      return runTransaction(async (transaction) => {
        const result = await transaction.query<{ found: boolean }>(
          `select exists(select 1 from public.garments where workspace_id = $1 and not is_sample) as found`,
          [workspaceId],
        );
        return result.rows[0]?.found === true;
      });
    },

    async setHiddenFromFriends(id: string, hidden: boolean): Promise<boolean> {
      return runTransaction(async (transaction) => {
        const result = await transaction.query(
          "update public.garments set hidden_from_friends = $3 where workspace_id = $1 and id = $2",
          [workspaceId, id, hidden],
        );
        return (result.rowCount ?? 0) > 0;
      });
    },

    async archive(id: string, archive: GarmentArchive): Promise<CurrentMemberGarment | null> {
      const sold = archive.reason === "sold";
      try {
        return await runTransaction(async (transaction) => {
          const result = await transaction.query(
            `update public.garments
                set archived_at = coalesce(archived_at, now()), archive_reason = $3, archived_on = $4::date,
                    sold_price = $5, sold_channel = $6, archive_note = $7, updated_at = now()
              where workspace_id = $1 and id = $2`,
            [workspaceId, id, archive.reason, archive.on, sold ? archive.soldPrice : null, sold ? archive.soldChannel : null, archive.note?.trim() || null],
          );
          if ((result.rowCount ?? 0) === 0) return null;
          const row = await selectOne(transaction, workspaceId, id);
          return row ? toGarment(row) : null;
        });
      } catch (error) {
        translateWriteError(error);
      }
    },

    async unarchive(id: string): Promise<boolean> {
      return runTransaction(async (transaction) => {
        const result = await transaction.query(
          `update public.garments
              set archived_at = null, archive_reason = null, archived_on = null, sold_price = null,
                  sold_channel = null, archive_note = null, updated_at = now()
            where workspace_id = $1 and id = $2 and archived_at is not null`,
          [workspaceId, id],
        );
        return (result.rowCount ?? 0) > 0;
      });
    },

    async lookNamesUsing(id: string): Promise<readonly string[]> {
      return runTransaction(async (transaction) => {
        const result = await transaction.query<{ name: string }>(
          `select o.name from public.outfits o
             join public.outfit_items i on i.workspace_id = o.workspace_id and i.outfit_id = o.id
            where o.workspace_id = $1 and i.garment_id = $2
            order by o.created_at desc, o.id desc`,
          [workspaceId, id],
        );
        return result.rows.map((row) => row.name);
      });
    },

    async remove(id: string, options: { readonly fromLooks?: boolean } = {}): Promise<void> {
      try {
        await runTransaction(async (transaction) => {
          if (options.fromLooks) {
            const left = await transaction.query<{ outfit_id: string }>(
              `delete from public.outfit_items where workspace_id = $1 and garment_id = $2
               returning outfit_id`,
              [workspaceId, id],
            );
            const touched = left.rows.map((row) => row.outfit_id);
            if (touched.length > 0) {
              // A look with nothing left in it is gone; the others now show one piece fewer.
              await transaction.query(
                `delete from public.outfits o
                  where o.workspace_id = $1 and o.id = any($2::text[])
                    and not exists (select 1 from public.outfit_items i
                                     where i.workspace_id = o.workspace_id and i.outfit_id = o.id)`,
                [workspaceId, touched],
              );
              // A picture shared with friends still shows the removed piece (ADR 0078): friends see the
              // default mannequin's picture of what is left until the member shares again.
              await transaction.query(
                `update public.outfits set updated_at = now(), friend_try_on_id = null
                  where workspace_id = $1 and id = any($2::text[])`,
                [workspaceId, touched],
              );
            }
          }
          // The cascade removes only the garment's image links. Queue its image records for
          // object cleanup in the same transaction, so a rejected delete leaves them untouched.
          await transaction.query(
            `update public.assets set lifecycle_state = 'deleting'
              where workspace_id = $1
                and id in (select asset_id from public.garment_assets
                            where workspace_id = $1 and garment_id = $2)`,
            [workspaceId, id],
          );
          const result = await transaction.query(
            "delete from public.garments where workspace_id = $1 and id = $2",
            [workspaceId, id],
          );
          if (result.rowCount === 0) throw new RepositoryEntityNotFoundError("Garment", id);
        });
      } catch (error) {
        if (isDatabaseError(error) && error.code === FOREIGN_KEY_VIOLATION) {
          throw new RepositoryConflictError("Garment is still used by an outfit");
        }
        throw error;
      }
    },
  };
}
