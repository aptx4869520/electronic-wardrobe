import { readBody } from "@/features/try-on/body/body-key";
import type { BodySpec } from "@/features/try-on/body/body-model";
import type { TransactionRunner } from "@/lib/server/database/transaction";

// The member's own body (ADR 0077), kept on their workspace. Bound to the verified workspace: the
// browser never names one. Null is the default mannequin.

export interface MemberBodyRepository {
  read(): Promise<BodySpec | null>;
  save(body: BodySpec | null): Promise<void>;
}

export function createPostgresMemberBodyRepository(run: TransactionRunner, workspaceId: string): MemberBodyRepository {
  return {
    async read() {
      return run(async (transaction) => {
        const result = await transaction.query<{ body: unknown }>(
          "select body from public.workspaces where id = $1",
          [workspaceId],
        );
        // A stored value the app no longer accepts falls back to the default mannequin.
        return readBody(result.rows[0]?.body ?? null);
      });
    },

    async save(body) {
      await run(async (transaction) => {
        await transaction.query(
          "update public.workspaces set body = $2::jsonb where id = $1",
          [workspaceId, body === null ? null : JSON.stringify(body)],
        );
      });
    },
  };
}
