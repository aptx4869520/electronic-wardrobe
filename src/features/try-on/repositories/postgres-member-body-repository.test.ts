import { describe, expect, it } from "vitest";

import { createPostgresMemberBodyRepository } from "@/features/try-on/repositories/postgres-member-body-repository";
import type { SqlTransaction, TransactionRunner } from "@/lib/server/database/transaction";

// A workspace row in memory, reached through the same SQL the repository sends.
function fakeDatabase(initial: unknown) {
  const calls: { text: string; values: unknown[] }[] = [];
  let stored: unknown = initial;
  const transaction = {
    async query(text: string, values: unknown[] = []) {
      calls.push({ text, values });
      if (text.startsWith("select")) return { rows: values[0] === "ws_1" ? [{ body: stored }] : [] };
      if (values[0] === "ws_1") stored = values[1] === null ? null : JSON.parse(values[1] as string);
      return { rows: [] };
    },
  } as unknown as SqlTransaction;
  const run: TransactionRunner = (operation) => operation(transaction);
  return { run, calls, stored: () => stored };
}

describe("member body repository", () => {
  it("reads a saved body, held to the sliders' ranges", async () => {
    const db = fakeDatabase({ height: 160, shoulders: 38, chest: 88, waist: 74, hips: 100 });
    const body = await createPostgresMemberBodyRepository(db.run, "ws_1").read();
    expect(body).toEqual({ height: 160, shoulders: 38, chest: 88, waist: 74, hips: 100 });
  });

  it("reads nothing saved, or a value it no longer accepts, as the default mannequin", async () => {
    expect(await createPostgresMemberBodyRepository(fakeDatabase(null).run, "ws_1").read()).toBeNull();
    expect(await createPostgresMemberBodyRepository(fakeDatabase({ height: "tall" }).run, "ws_1").read()).toBeNull();
    expect(await createPostgresMemberBodyRepository(fakeDatabase({ height: 160, shoulders: 38, chest: 88, waist: 74, hips: 100 }).run, "ws_other").read()).toBeNull();
  });

  it("saves to its own workspace only, and null for the default", async () => {
    const db = fakeDatabase(null);
    const repository = createPostgresMemberBodyRepository(db.run, "ws_1");
    await repository.save({ height: 170, shoulders: 42, chest: 96, waist: 80, hips: 98 });
    expect(db.stored()).toEqual({ height: 170, shoulders: 42, chest: 96, waist: 80, hips: 98 });
    expect(db.calls.at(-1)?.values[0]).toBe("ws_1");
    await repository.save(null);
    expect(db.stored()).toBeNull();
  });
});
