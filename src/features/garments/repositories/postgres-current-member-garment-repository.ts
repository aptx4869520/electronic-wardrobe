import { randomUUID } from "node:crypto";
import type { DatabaseError } from "pg";
import type { AuthorizedPersonalWorkspaceContext } from "@/features/auth/services/bootstrap-personal-workspace";
import type {
  CreateCurrentMemberGarmentInput,
  CurrentMemberGarment,
  CurrentMemberGarmentPage,
  CurrentMemberGarmentPageOptions,
  CurrentMemberGarmentRepository,
  UpdateCurrentMemberGarmentMetadataInput,
} from "@/features/garments/repositories/current-member-garment-repository";
import type { GarmentCategory, GarmentSeason } from "@/features/garments/types";
import {
  RepositoryConflictError,
  RepositoryEntityNotFoundError,
  RepositoryValidationError,
} from "@/lib/errors/repository-error";
import type { SqlTransaction, TransactionRunner } from "@/lib/server/database/transaction";

const DEFAULT_PAGE_SIZE = 24;
const MAX_PAGE_SIZE = 100;

// Columns callers may change through updateMetadata, mapped to their table columns.
const METADATA_COLUMNS = {
  name: "name",
  brand: "brand",
  category: "category",
  color: "color",
  material: "material",
  season: "season",
  notes: "notes",
} as const satisfies Record<keyof UpdateCurrentMemberGarmentMetadataInput, string>;

interface GarmentRow {
  readonly id: string;
  readonly name: string;
  readonly brand: string | null;
  readonly category: GarmentCategory;
  readonly color: string | null;
  readonly material: string | null;
  readonly season: GarmentSeason | null;
  readonly notes: string | null;
  readonly primary_media_id: string | null;
  readonly created_at: Date;
  readonly updated_at: Date;
  // Microsecond-precision UTC text of created_at; JS Dates keep only milliseconds, so the
  // cursor must carry the database's exact value to compare rows correctly.
  readonly created_at_exact: string;
}

// Every read goes through this select, scoped by `g.workspace_id = $1`. The cover is the
// garment's front image whose upload has finished; a pending or failed image is not a cover.
const SELECT_GARMENTS = `
  select g.id, g.name, g.brand, g.category, g.color, g.material, g.season, g.notes,
         g.created_at, g.updated_at,
         to_char(g.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') as created_at_exact,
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
    color: row.color,
    material: row.material,
    season: row.season,
    notes: row.notes,
    primaryMediaId: row.primary_media_id,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  };
}

interface Cursor {
  readonly createdAt: string;
  readonly id: string;
}

const CURSOR_TIMESTAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}Z$/;

function encodeCursor(row: GarmentRow): string {
  return Buffer.from(JSON.stringify([row.created_at_exact, row.id])).toString("base64url");
}

function decodeCursor(value: string): Cursor {
  try {
    const parsed: unknown = JSON.parse(Buffer.from(value, "base64url").toString("utf8"));
    if (
      Array.isArray(parsed)
      && parsed.length === 2
      && typeof parsed[0] === "string"
      && CURSOR_TIMESTAMP.test(parsed[0])
      && typeof parsed[1] === "string"
      && parsed[1].trim() !== ""
    ) {
      return { createdAt: parsed[0], id: parsed[1] };
    }
  } catch {
    // Fall through to the validation error below.
  }
  throw new RepositoryValidationError("Invalid garment page cursor");
}

function pageSize(limit: number | undefined): number {
  if (limit === undefined) return DEFAULT_PAGE_SIZE;
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_PAGE_SIZE) {
    throw new RepositoryValidationError(`Page size must be an integer from 1 to ${MAX_PAGE_SIZE}`);
  }
  return limit;
}

// PostgreSQL error classes for rejected input: check/not-null violations, bad text
// representation, and values too long for a column.
const VALIDATION_CODES = new Set(["23514", "23502", "22P02", "22001"]);
const FOREIGN_KEY_VIOLATION = "23503";

function isDatabaseError(error: unknown): error is DatabaseError {
  return typeof error === "object" && error !== null && typeof (error as DatabaseError).code === "string";
}

function translateWriteError(error: unknown): never {
  if (isDatabaseError(error) && error.code && VALIDATION_CODES.has(error.code)) {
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
      const cursor = options.after === undefined ? null : decodeCursor(options.after);

      return runTransaction(async (transaction) => {
        const values: unknown[] = [workspaceId];
        let text = SELECT_GARMENTS;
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
          nextCursor: rows.length > limit && last ? encodeCursor(last) : null,
        };
      });
    },

    async getById(id: string): Promise<CurrentMemberGarment | null> {
      return runTransaction(async (transaction) => {
        const row = await selectOne(transaction, workspaceId, id);
        return row ? toGarment(row) : null;
      });
    },

    async create(input: CreateCurrentMemberGarmentInput): Promise<CurrentMemberGarment> {
      const id = `garment_${randomUUID()}`;
      try {
        return await runTransaction(async (transaction) => {
          await transaction.query(
            `insert into public.garments
               (id, workspace_id, name, brand, category, color, material, season, notes)
             values ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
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

    async remove(id: string): Promise<void> {
      try {
        await runTransaction(async (transaction) => {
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
