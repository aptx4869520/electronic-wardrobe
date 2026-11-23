import { randomUUID } from "node:crypto";
import { readBody } from "@/features/try-on/body/body-key";
import type { BodySpec } from "@/features/try-on/body/body-model";
import type { TransactionRunner } from "@/lib/server/database/transaction";

// Bodies the member keeps by name (ADR 0103), bound to the verified workspace. The body in use is
// still workspaces.body (postgres-member-body-repository); these are the ones to load into it.

export interface KeptBody {
  readonly id: string;
  readonly name: string;
  readonly body: BodySpec;
}

export interface KeptBodiesRepository {
  list(): Promise<readonly KeptBody[]>;
  has(name: string): Promise<boolean>;
  // Under a name already kept, the sizes are replaced.
  keep(name: string, body: BodySpec): Promise<KeptBody>;
  forget(id: string): Promise<boolean>;
}

export function createPostgresKeptBodies(run: TransactionRunner, workspaceId: string): KeptBodiesRepository {
  return {
    async list() {
      return run(async (transaction) => {
        const result = await transaction.query<{ id: string; name: string; body: unknown }>(
          "select id, name, body from public.member_bodies where workspace_id = $1 order by created_at",
          [workspaceId],
        );
        // A stored body the app no longer reads is left out rather than shown wrong.
        return result.rows.flatMap((row) => {
          const body = readBody(row.body);
          return body ? [{ id: row.id, name: row.name, body }] : [];
        });
      });
    },

    async has(name) {
      return run(async (transaction) => {
        const result = await transaction.query("select 1 from public.member_bodies where workspace_id = $1 and name = $2", [workspaceId, name]);
        return result.rows.length > 0;
      });
    },

    async keep(name, body) {
      return run(async (transaction) => {
        const result = await transaction.query<{ id: string }>(
          `insert into public.member_bodies (id, workspace_id, name, body) values ($1, $2, $3, $4::jsonb)
           on conflict (workspace_id, name) do update set body = excluded.body, updated_at = now()
           returning id`,
          [`body_${randomUUID()}`, workspaceId, name, JSON.stringify(body)],
        );
        return { id: result.rows[0].id, name, body };
      });
    },

    async forget(id) {
      return run(async (transaction) => {
        const result = await transaction.query("delete from public.member_bodies where id = $1 and workspace_id = $2", [id, workspaceId]);
        return (result.rowCount ?? 0) > 0;
      });
    },
  };
}
