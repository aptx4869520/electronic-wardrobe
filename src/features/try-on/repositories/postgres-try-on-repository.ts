import { randomUUID } from "node:crypto";
import { refundPoints, settleReservedPoints, spendPoints } from "@/features/credits/credit-ledger";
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
  // The wardrobe pieces a photo try-on wore (ADR 0072): null when not recorded, [] for an uploaded
  // product photo.
  readonly garmentIds?: readonly string[] | null;
}

export type ClaimResult =
  | { readonly kind: "claimed"; readonly record: TryOnRecord }
  | { readonly kind: "existing"; readonly record: TryOnRecord }
  | { readonly kind: "quota-exceeded" }
  // The member's points do not cover the look (ADR 0082); `balance` is what they have.
  | { readonly kind: "points-short"; readonly balance: number }
  // The whole site has made its new pictures for the day (TRY_ON_POLICY.siteDailyLimit).
  | { readonly kind: "site-closed" };

// The daily limits a claim checks: the member's own and the whole site's (Infinity for none).
export interface ClaimLimits {
  readonly member: number;
  readonly site: number;
  // Points the look costs (ADR 0082), spent in the same transaction as the claim; none when left out
  // (a member the owner lets try on freely).
  readonly cost?: number;
  // The time the points are spent at (the service's clock); now when left out.
  readonly at?: Date;
}

// A look's spends are referenced "tryon:<id>:<attempt>", so a failed look's points come back and a
// retry of it is paid for again.
const spendPrefix = (id: string) => `tryon:${id}:`;

export interface TryOnRepository {
  listProcessingByPrefix?(prefix: string, limit: number): Promise<readonly TryOnRecord[]>;
  findByKey(lookKey: string): Promise<TryOnRecord | null>;
  getById(id: string): Promise<TryOnRecord | null>;
  // Finished pictures for these looks (to show without starting anything).
  findReadyByKeys(lookKeys: readonly string[]): Promise<readonly TryOnRecord[]>;
  // Finished pictures whose key starts with one of these prefixes, newest first (Photos page).
  listReadyByPrefix(prefixes: readonly string[], limit: number): Promise<readonly TryOnRecord[]>;
  // Finished pictures whose key starts with none of these prefixes and that were not set aside,
  // newest first (the Photos page's mannequin looks).
  listReadyExcept(prefixes: readonly string[], limit: number): Promise<readonly TryOnRecord[]>;
  // Requests from the past day that count toward the limit (not failed).
  countSince(since: Date): Promise<number>;
  // The same across every member: the site's requests from the past day that count.
  countAllSince(since: Date): Promise<number>;
  // Records a new request for this look (or restarts a failed one) unless the member already has
  // `limits.member` requests from the past day that did not fail, or the whole site has `limits.site`.
  // A look already processing or ready is returned as is.
  claim(lookKey: string, limits: ClaimLimits, since: Date, garmentIds?: readonly string[] | null): Promise<ClaimResult>;
  // Moves a look on from the prediction it was waiting for; false if another request already did.
  advance(id: string, fromPredictionId: string | null, next: {
    readonly step: number;
    readonly predictionId: string | null;
    readonly storageKey: string | null;
    readonly status?: "ready" | "failed";
    readonly expectedStep?: number;
    // Complete and return unused reserved points atomically, once.
    readonly settledCost?: number;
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
  readonly garment_ids: string[] | null;
}

const COLUMNS = "id, look_key, status, step, prediction_id, storage_key, updated_at, garment_ids";
const toRecord = (row: Row): TryOnRecord => ({
  id: row.id,
  lookKey: row.look_key,
  status: row.status,
  step: row.step,
  predictionId: row.prediction_id,
  storageKey: row.storage_key,
  updatedAt: row.updated_at,
  garmentIds: row.garment_ids,
});

export function createPostgresTryOnRepository(run: TransactionRunner, workspaceId: string): TryOnRepository {
  return {
    async listProcessingByPrefix(prefix, limit) {
      return run(async transaction => {
        const result = await transaction.query<Row>(`select ${COLUMNS} from public.try_on_looks where workspace_id = $1 and status = 'processing' and starts_with(look_key, $2) order by updated_at desc limit $3`, [workspaceId, prefix, limit]);
        return result.rows.map(toRecord);
      });
    },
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

    async listReadyByPrefix(prefixes, limit) {
      if (prefixes.length === 0) return [];
      return run(async (transaction) => {
        const result = await transaction.query<Row>(
          `select ${COLUMNS} from public.try_on_looks
            where workspace_id = $1 and status = 'ready'
              and exists (select 1 from unnest($2::text[]) as prefix where starts_with(look_key, prefix))
            order by updated_at desc limit $3`,
          [workspaceId, [...prefixes], limit],
        );
        return result.rows.map(toRecord);
      });
    },

    async listReadyExcept(prefixes, limit) {
      return run(async (transaction) => {
        const result = await transaction.query<Row>(
          `select ${COLUMNS} from public.try_on_looks
            where workspace_id = $1 and status = 'ready' and not starts_with(look_key, 'retired:')
              and not exists (select 1 from unnest($2::text[]) as prefix where starts_with(look_key, prefix))
            order by updated_at desc limit $3`,
          [workspaceId, [...prefixes], limit],
        );
        return result.rows.map(toRecord);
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

    async countAllSince(since) {
      return run(async (transaction) => {
        const result = await transaction.query<{ count: string }>(
          "select count(*) from public.try_on_looks where created_at > $1 and status <> 'failed'",
          [since],
        );
        return Number(result.rows[0]?.count ?? 0);
      });
    },

    async claim(lookKey, limits, since, garmentIds = null) {
      return run(async (transaction) => {
        // While the site has a limit, every claim takes one site-wide lock first (always before the
        // member's, so two claims never wait on each other in turn): two members pressing at once
        // cannot both take the last picture of the day. It ends with the transaction.
        if (Number.isFinite(limits.site)) {
          await transaction.query("select pg_advisory_xact_lock(hashtext('try_on_site_daily_limit'))");
        }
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
        if (Number(recent.rows[0]?.count ?? 0) >= limits.member) return { kind: "quota-exceeded" as const };
        if (Number.isFinite(limits.site)) {
          const everyone = await transaction.query<{ count: string }>(
            "select count(*) from public.try_on_looks where created_at > $1 and status <> 'failed'",
            [since],
          );
          if (Number(everyone.rows[0]?.count ?? 0) >= limits.site) return { kind: "site-closed" as const };
        }

        const id = found ? found.id : `tryon_${randomUUID()}`;
        if (limits.cost !== undefined && limits.cost > 0) {
          const attempts = await transaction.query<{ count: string }>(
            "select count(distinct reference) as count from public.credit_entries where workspace_id = $1 and reason = 'spend' and starts_with(reference, $2)",
            [workspaceId, spendPrefix(id)],
          );
          const spent = await spendPoints(transaction, workspaceId, limits.cost, `${spendPrefix(id)}${Number(attempts.rows[0]?.count ?? 0) + 1}`, limits.at ?? new Date());
          if (spent.kind === "short") return { kind: "points-short" as const, balance: spent.balance.total };
        }

        const result = found
          // A retry reuses the failed row and counts from now.
          ? await transaction.query<Row>(
              `update public.try_on_looks
                  set status = 'processing', step = 0, prediction_id = null, storage_key = null,
                      garment_ids = $3, created_at = now(), updated_at = now()
                where id = $1 and workspace_id = $2
            returning ${COLUMNS}`,
              [found.id, workspaceId, garmentIds === null ? null : [...garmentIds]],
            )
          : await transaction.query<Row>(
              `insert into public.try_on_looks (id, workspace_id, look_key, garment_ids)
               values ($1, $2, $3, $4)
            returning ${COLUMNS}`,
              [id, workspaceId, lookKey, garmentIds === null ? null : [...garmentIds]],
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
              and prediction_id is not distinct from $3
              and ($8::integer is null or step = $8)`,
          [id, workspaceId, fromPredictionId, next.step, next.predictionId, next.storageKey, next.status ?? "processing", next.expectedStep ?? null],
        );
        const moved = (result.rowCount ?? 0) > 0;
        if (moved && next.status === "ready" && next.settledCost !== undefined) await settleReservedPoints(transaction, workspaceId, spendPrefix(id), next.settledCost);
        // Failed jobs return their full reservation, including any not yet settled.
        if (moved && next.status === "failed") await refundPoints(transaction, workspaceId, spendPrefix(id));
        return moved;
      });
    },

    async retire(lookKey) {
      return run(async (transaction) => {
        const result = await transaction.query<{ id: string; storage_key: string | null }>(
          `update public.try_on_looks
              set look_key = 'retired:' || id || '|' || look_key, updated_at = now()
            where workspace_id = $1 and look_key = $2 and status <> 'processing'
        returning id, storage_key`,
          [workspaceId, lookKey],
        );
        // Retirement keeps the billing row but removes its collection memberships atomically.
        if (result.rowCount) await transaction.query(
          "delete from public.media_collection_items where workspace_id=$1 and media_id=$2",
          [workspaceId, result.rows[0].id],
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
        await refundPoints(transaction, workspaceId, spendPrefix(id));
      });
    },
  };
}
