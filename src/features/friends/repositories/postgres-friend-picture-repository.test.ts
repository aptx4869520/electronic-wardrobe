import { describe, expect, it } from "vitest";
import { createPostgresFriendPictureRepository } from "@/features/friends/repositories/postgres-friend-picture-repository";
import type { TransactionRunner } from "@/lib/server/database/transaction";

// Records each query and answers with the given rows / row count.
function fakeRun(answer: { rows?: unknown[]; rowCount?: number }) {
  const calls: { text: string; values: unknown[] }[] = [];
  const run = (async (work: (transaction: unknown) => Promise<unknown>) => work({
    query: async (text: string, values: unknown[]) => {
      calls.push({ text, values });
      return { rows: answer.rows ?? [], rowCount: answer.rowCount ?? 0 };
    },
  })) as unknown as TransactionRunner;
  return { run, calls };
}

const TRY_ON = "tryon_00000000-0000-4000-8000-000000000001";

describe("friend picture repository", () => {
  it("pins only inside its own workspace, to a finished picture that was not set aside", async () => {
    const { run, calls } = fakeRun({ rowCount: 1 });
    expect(await createPostgresFriendPictureRepository(run, "ws_a").pin("outfit_x", TRY_ON)).toBe(true);
    expect(calls[0].values).toEqual(["ws_a", "outfit_x", TRY_ON]);
    expect(calls[0].text).toContain("t.workspace_id = $1");
    expect(calls[0].text).toContain("t.status = 'ready'");
    expect(calls[0].text).toContain("'retired:'");
  });

  it("reports a look or picture it could not find", async () => {
    const { run } = fakeRun({ rowCount: 0 });
    expect(await createPostgresFriendPictureRepository(run, "ws_a").pin("outfit_x", TRY_ON)).toBe(false);
  });

  it("unpins with null", async () => {
    const { run, calls } = fakeRun({ rowCount: 1 });
    expect(await createPostgresFriendPictureRepository(run, "ws_a").pin("outfit_x", null)).toBe(true);
    expect(calls[0].values).toEqual(["ws_a", "outfit_x", null]);
  });

  it("reads stored pictures by try-on ID, without a query for none", async () => {
    const { run, calls } = fakeRun({ rows: [{ id: TRY_ON, storage_key: "ws_a/tryon/a.webp" }] });
    const repository = createPostgresFriendPictureRepository(run, "ws_a");
    expect(await repository.storageKeys([])).toEqual(new Map());
    expect(calls).toHaveLength(0);
    expect(await repository.storageKeys([TRY_ON])).toEqual(new Map([[TRY_ON, "ws_a/tryon/a.webp"]]));
    expect(calls[0].values).toEqual(["ws_a", [TRY_ON]]);
    expect(calls[0].text).toContain("'retired:'");
  });
});
