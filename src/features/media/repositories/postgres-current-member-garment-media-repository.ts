import type { AuthorizedPersonalWorkspaceContext } from "@/features/auth/services/bootstrap-personal-workspace";
import {
  GARMENT_IMAGE_ROLES,
  type BeginGarmentImageUploadInput,
  type CompleteGarmentImageUploadInput,
  type CurrentMemberGarmentMediaRepository,
  type GarmentImageRole,
  type GarmentImageSet,
  type PendingGarmentImage,
  type StoredObjectLocator,
} from "@/features/media/repositories/current-member-garment-media-repository";
import {
  RepositoryConflictError,
  RepositoryEntityNotFoundError,
  RepositoryValidationError,
} from "@/lib/errors/repository-error";
import { isDatabaseError, isValidationDatabaseError } from "@/lib/server/database/page-cursor";
import type { SqlTransaction, TransactionRunner } from "@/lib/server/database/transaction";

const UNIQUE_VIOLATION = "23505";
const MAX_LIST_GARMENTS = 500;

interface AssetRow {
  readonly id: string;
  readonly storage_provider: string;
  readonly storage_key: string;
  readonly mime_type: string;
  readonly byte_size: string; // bigint arrives as text
  readonly lifecycle_state: string;
}

const toLocator = (row: Pick<AssetRow, "id" | "storage_provider" | "storage_key">): StoredObjectLocator => ({
  assetId: row.id,
  storageProvider: row.storage_provider,
  storageKey: row.storage_key,
});

const toPending = (row: AssetRow): PendingGarmentImage => ({
  ...toLocator(row),
  mimeType: row.mime_type,
  byteSize: Number(row.byte_size),
});

function rethrow(error: unknown, entity: string): never {
  if (isDatabaseError(error) && error.code === UNIQUE_VIOLATION) {
    throw new RepositoryConflictError(`${entity} conflicts with an existing record`);
  }
  if (isValidationDatabaseError(error)) {
    throw new RepositoryValidationError(`${entity} data was rejected by the data store`);
  }
  throw error;
}

async function requireGarment(transaction: SqlTransaction, workspaceId: string, garmentId: string) {
  const result = await transaction.query(
    "select 1 from public.garments where workspace_id = $1 and id = $2 for share",
    [workspaceId, garmentId],
  );
  if (result.rowCount === 0) throw new RepositoryEntityNotFoundError("Garment", garmentId);
}

// Creates a repository bound to one authorized workspace. The context must come from
// server-side session verification, never from client input.
export function createPostgresCurrentMemberGarmentMediaRepository(
  runTransaction: TransactionRunner,
  context: AuthorizedPersonalWorkspaceContext,
): CurrentMemberGarmentMediaRepository {
  const { workspaceId } = context;

  return {
    async beginUpload(input: BeginGarmentImageUploadInput) {
      try {
        return await runTransaction(async (transaction) => {
          await requireGarment(transaction, workspaceId, input.garmentId);
          const inserted = await transaction.query<AssetRow>(
            `insert into public.assets
               (id, workspace_id, storage_provider, storage_key, mime_type, byte_size, lifecycle_state)
             values ($1, $2, $3, $4, $5, $6, 'pending')
             on conflict (id) do nothing
             returning id, storage_provider, storage_key, mime_type, byte_size, lifecycle_state`,
            [input.assetId, workspaceId, input.storageProvider, input.sourceKey, input.mimeType, input.byteSize],
          );
          if (inserted.rows[0]) return toPending(inserted.rows[0]);

          // The ID exists: a retry is fine only if it is this workspace's identical pending upload.
          const existing = await transaction.query<AssetRow>(
            `select id, storage_provider, storage_key, mime_type, byte_size, lifecycle_state
               from public.assets where workspace_id = $1 and id = $2`,
            [workspaceId, input.assetId],
          );
          const row = existing.rows[0];
          if (
            row
            && row.lifecycle_state === "pending"
            && row.storage_provider === input.storageProvider
            && row.storage_key === input.sourceKey
          ) {
            return toPending(row);
          }
          throw new RepositoryConflictError("Asset ID is already in use");
        });
      } catch (error) {
        return rethrow(error, "Asset");
      }
    },

    async getPending(assetId) {
      return runTransaction(async (transaction) => {
        const result = await transaction.query<AssetRow>(
          `select id, storage_provider, storage_key, mime_type, byte_size, lifecycle_state
             from public.assets
            where workspace_id = $1 and id = $2 and lifecycle_state = 'pending'`,
          [workspaceId, assetId],
        );
        return result.rows[0] ? toPending(result.rows[0]) : null;
      });
    },

    async countUploadsSince(since) {
      return runTransaction(async (transaction) => {
        const result = await transaction.query<{ count: string }>(
          "select count(*) from public.assets where workspace_id = $1 and created_at >= $2",
          [workspaceId, since],
        );
        return Number(result.rows[0]?.count ?? 0);
      });
    },

    async completeUpload(input: CompleteGarmentImageUploadInput) {
      if (!GARMENT_IMAGE_ROLES.includes(input.role)) {
        throw new RepositoryValidationError("Unknown garment image role");
      }
      try {
        return await runTransaction(async (transaction) => {
          await requireGarment(transaction, workspaceId, input.garmentId);

          const current = await transaction.query<AssetRow & { garment_asset_id: string }>(
            `select a.id, a.storage_provider, a.storage_key, a.mime_type, a.byte_size, a.lifecycle_state,
                    ga.asset_id as garment_asset_id
               from public.garment_assets ga
               join public.assets a on a.workspace_id = ga.workspace_id and a.id = ga.asset_id
              where ga.workspace_id = $1 and ga.garment_id = $2 and ga.role = $3
              for update of ga, a`,
            [workspaceId, input.garmentId, input.role],
          );
          const previous = current.rows[0];
          if (previous?.id === input.assetId) return { replaced: null };

          const updated = await transaction.query(
            `update public.assets
                set lifecycle_state = 'ready', storage_key = $3, mime_type = $4, byte_size = $5,
                    checksum = $6, width = $7, height = $8, processor_version = $9
              where workspace_id = $1 and id = $2 and lifecycle_state = 'pending'`,
            [
              workspaceId, input.assetId, input.storageKey, input.mimeType, input.byteSize,
              input.checksum, input.width, input.height, input.processorVersion,
            ],
          );
          if (updated.rowCount === 0) throw new RepositoryEntityNotFoundError("Pending asset", input.assetId);

          let replaced: StoredObjectLocator | null = null;
          if (previous) {
            await transaction.query(
              "delete from public.garment_assets where workspace_id = $1 and garment_id = $2 and role = $3",
              [workspaceId, input.garmentId, input.role],
            );
            await transaction.query(
              "update public.assets set lifecycle_state = 'deleting' where workspace_id = $1 and id = $2",
              [workspaceId, previous.id],
            );
            replaced = toLocator(previous);
          }

          await transaction.query(
            `insert into public.garment_assets (workspace_id, garment_id, asset_id, role)
             values ($1, $2, $3, $4)`,
            [workspaceId, input.garmentId, input.assetId, input.role],
          );
          return { replaced };
        });
      } catch (error) {
        return rethrow(error, "Asset");
      }
    },

    async markFailed(assetId) {
      await runTransaction((transaction) => transaction.query(
        `update public.assets set lifecycle_state = 'failed'
          where workspace_id = $1 and id = $2 and lifecycle_state = 'pending'`,
        [workspaceId, assetId],
      ));
    },

    async listGarmentImages(garmentIds) {
      if (garmentIds.length > MAX_LIST_GARMENTS) {
        throw new RepositoryValidationError(`List at most ${MAX_LIST_GARMENTS} garments at a time`);
      }
      const images = new Map<string, { front?: StoredObjectLocator; back?: StoredObjectLocator }>();
      if (garmentIds.length === 0) return images;

      const result = await runTransaction((transaction) => transaction.query<
        Pick<AssetRow, "id" | "storage_provider" | "storage_key"> & { garment_id: string; role: GarmentImageRole }
      >(
        `select ga.garment_id, ga.role, a.id, a.storage_provider, a.storage_key
           from public.garment_assets ga
           join public.assets a on a.workspace_id = ga.workspace_id and a.id = ga.asset_id
          where ga.workspace_id = $1
            and ga.garment_id = any($2::text[])
            and ga.role in ('front', 'back')
            and a.lifecycle_state = 'ready'`,
        [workspaceId, [...garmentIds]],
      ));
      for (const row of result.rows) {
        const set = images.get(row.garment_id) ?? {};
        set[row.role] = toLocator(row);
        images.set(row.garment_id, set);
      }
      return images as ReadonlyMap<string, GarmentImageSet>;
    },

    async listDeleting(limit) {
      const result = await runTransaction((transaction) => transaction.query<AssetRow>(
        `select id, storage_provider, storage_key, mime_type, byte_size, lifecycle_state
           from public.assets
          where workspace_id = $1 and lifecycle_state = 'deleting'
          order by updated_at, id
          limit $2`,
        [workspaceId, Math.max(1, Math.min(limit, 100))],
      ));
      return result.rows.map(toLocator);
    },

    async forgetDeleted(assetId) {
      await runTransaction((transaction) => transaction.query(
        "delete from public.assets where workspace_id = $1 and id = $2 and lifecycle_state = 'deleting'",
        [workspaceId, assetId],
      ));
    },
  };
}
