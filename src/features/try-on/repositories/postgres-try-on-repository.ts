import { randomUUID } from "node:crypto";
import type { TransactionRunner } from "@/lib/server/database/transaction";

// Try-on pictures of one member's workspace (ADR 0026). Every call is bound to the verified
// workspace; ids from the browser only find rows inside it.

export interface TryOnRecord {
  readonly id: string;
  readonly lookKey: string;
  readonly status: "processing" | "ready" | "failed";
  readonly step: number;
  readonly predictionId: string | null;
  readonly storageKey: string | null;
  readonly updatedAt: Date;
}

export type ClaimResult =
  | { readonly kind: "claimed"; readonly record: TryOnRecord }
  | { readonly kind: "existing"; readonly record: TryOnRecord }
  | { readonly kind: "quota-exceeded" };

export interface TryOnRepository {
  findByKey(lookKey: string): Promise<TryOnRecord | null>;
  getById(id: string): Promise<TryOnRecord | null>;
  // Finished pictures for these looks (to show without starting anything).
  findReadyByKeys(lookKeys: readonly string[]): Promise<readonly TryOnRecord[]>;
  // Requests from the past day that count toward the limit (not failed).
  countSince(since: Date): Promise<number>;
  // Records a new request for this look (or restarts a failed one) unless the member already has
  // `dailyLimit` requests from the past day that did not fail. A look already processing or ready is returned as is.
  claim(lookKey: string, dailyLimit: number, since: Date): Promise<ClaimResult>;
  // Moves a look on from the prediction it was waiting for; false if another request already did.
  advance(id: string, fromPredictionId: string | null, next: {
    readonly step: number;
    readonly predictionId: string | null;
    readonly storageKey: string | null;
    readonly status?: "ready";
  }): Promise<boolean>;
  fail(id: string): Promise<void>;
  // Sets a finished (or failed) picture aside so the look can be made again. The row stays, under a
  // key nothing looks up, so it still counts toward the day's limit. Returns its picture's key.
  retire(lookKey: string): Promise<string | null>;
}

interface Row {
  readonly id: string;
  readonly look_key: string;
  readonly status: TryOnRecord["status"];
  readonly step: number;
  readonly prediction_id: string | null;
  readonly storage_key: string | null;
  readonly updated_at: Date;
}

const COLUMNS = "id, look_key, status, step, prediction_id, storage_key, updated_at";
const toRecord = (row: Row): TryOnRecord => ({
  id: row.id,
  lookKey: row.look_key,
  status: row.status,
  step: row.step,
  predictionId: row.prediction_id,
  storageKey: row.storage_key,
  updatedAt: row.updated_at,
});

export function createPostgresTryOnRepository(run: TransactionRunner, workspaceId: string): TryOnRepository {
  return {
    async findByKey(lookKey) {
      return run(async (transaction) => {
        const result = await transaction.query<Row>(
          `select ${COLUMNS} from public.try_on_looks where workspace_id = $1 and look_key = $2`,
          [workspaceId, lookKey],
        );
        return result.rows[0] ? toRecord(result.rows[0]) : null;
      });
    },

    async getById(id) {
      return run(async (transaction) => {
        const result = await transaction.query<Row>(
          `select ${COLUMNS} from public.try_on_looks where workspace_id = $1 and id = $2`,
          [workspaceId, id],
        );
        return result.rows[0] ? toRecord(result.rows[0]) : null;
      });
    },

    async findReadyByKeys(lookKeys) {
      if (lookKeys.length === 0) return [];
      return run(async (transaction) => {
        const result = await transaction.query<Row>(
          `select ${COLUMNS} from public.try_on_looks
            where workspace_id = $1 and look_key = any($2) and status = 'ready'`,
          [workspaceId, [...lookKeys]],
        );
        return result.rows.map(toRecord);
      });
    },

    async countSince(since) {
      return run(async (transaction) => {
        const result = await transaction.query<{ count: string }>(
          "select count(*) from public.try_on_looks where workspace_id = $1 and created_at > $2 and status <> 'failed'",
          [workspaceId, since],
        );
        return Number(result.rows[0]?.count ?? 0);
      });
    },

    async claim(lookKey, dailyLimit, since) {
      return run(async (transaction) => {
        // One member's requests are counted one at a time, so two tabs cannot both slip under the limit.
        await transaction.query("select id from public.workspaces where id = $1 for update", [workspaceId]);
        const existing = await transaction.query<Row>(
          `select ${COLUMNS} from public.try_on_looks where workspace_id = $1 and look_key = $2`,
          [workspaceId, lookKey],
        );
        const found = existing.rows[0];
        if (found && found.status !== "failed") return { kind: "existing" as const, record: toRecord(found) };

        const recent = await transaction.query<{ count: string }>(
          // Failed attempts do not count: the failure was the service's, not the member's.
          "select count(*) from public.try_on_looks where workspace_id = $1 and created_at > $2 and status <> 'failed'",
          [workspaceId, since],
        );
        if (Number(recent.rows[0]?.count ?? 0) >= dailyLimit) return { kind: "quota-exceeded" as const };

        const result = found
          // A retry reuses the failed row and counts from now.
          ? await transaction.query<Row>(
              `update public.try_on_looks
                  set status = 'processing', step = 0, prediction_id = null, storage_key = null,
                      created_at = now(), updated_at = now()
                where id = $1 and workspace_id = $2
            returning ${COLUMNS}`,
              [found.id, workspaceId],
            )
          : await transaction.query<Row>(
              `insert into public.try_on_looks (id, workspace_id, look_key)
               values ($1, $2, $3)
            returning ${COLUMNS}`,
              [`tryon_${randomUUID()}`, workspaceId, lookKey],
            );
        return { kind: "claimed" as const, record: toRecord(result.rows[0]) };
      });
    },

    async advance(id, fromPredictionId, next) {
      return run(async (transaction) => {
        const result = await transaction.query(
          `update public.try_on_looks
              set step = $4, prediction_id = $5, storage_key = $6, status = $7, updated_at = now()
            where id = $1 and workspace_id = $2 and status = 'processing'
              and prediction_id is not distinct from $3`,
          [id, workspaceId, fromPredictionId, next.step, next.predictionId, next.storageKey, next.status ?? "processing"],
        );
        return (result.rowCount ?? 0) > 0;
      });
    },

    async retire(lookKey) {
      return run(async (transaction) => {
        const result = await transaction.query<{ storage_key: string | null }>(
          `update public.try_on_looks
              set look_key = 'retired:' || id || '|' || look_key, updated_at = now()
            where workspace_id = $1 and look_key = $2 and status <> 'processing'
        returning storage_key`,
          [workspaceId, lookKey],
        );
        return result.rows[0]?.storage_key ?? null;
      });
    },

    async fail(id) {
      await run(async (transaction) => {
        await transaction.query(
          "update public.try_on_looks set status = 'failed', prediction_id = null, updated_at = now() where id = $1 and workspace_id = $2",
          [id, workspaceId],
        );
      });
    },
  };
}
