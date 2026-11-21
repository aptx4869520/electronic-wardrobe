import { describe, expect, it, vi } from "vitest";
import { fillMissingProfile, PLACEHOLDER_DISPLAY_NAME } from "@/features/auth/services/bootstrap-personal-workspace";
import type { TransactionRunner } from "@/lib/server/database/transaction";

// A database stand-in: the select returns `row`; the update is recorded and reports one row changed.
function fakeDatabase(row: { display_name: string; avatar_url: string | null } | undefined) {
  const updates: unknown[][] = [];
  const run: TransactionRunner = (operation) => operation({
    query: async (text: string, values?: unknown[]) => {
      if (text.trim().startsWith("select")) return { rows: row ? [row] : [], rowCount: row ? 1 : 0 } as never;
      updates.push(values ?? []);
      return { rows: [], rowCount: 1 } as never;
    },
  });
  return { run, updates };
}

const GITHUB = { displayName: "Cielo Yu", avatarUrl: "https://avatars.githubusercontent.com/u/1" };

describe("fillMissingProfile (2026-11-22)", () => {
  it("fills the placeholder name and the missing picture from the provider", async () => {
    const db = fakeDatabase({ display_name: PLACEHOLDER_DISPLAY_NAME, avatar_url: null });
    expect(await fillMissingProfile(db.run, "usr_1", async () => GITHUB)).toBe(true);
    expect(db.updates).toEqual([["usr_1", "Cielo Yu", "https://avatars.githubusercontent.com/u/1", PLACEHOLDER_DISPLAY_NAME]]);
  });

  it("never asks the provider when the member already has a name and a picture", async () => {
    const db = fakeDatabase({ display_name: "Cielo", avatar_url: "https://example.test/me.png" });
    const loadProfile = vi.fn(async () => GITHUB);
    expect(await fillMissingProfile(db.run, "usr_1", loadProfile)).toBe(false);
    expect(loadProfile).not.toHaveBeenCalled();
    expect(db.updates).toEqual([]);
  });

  it("keeps a chosen name and fills only the picture", async () => {
    const db = fakeDatabase({ display_name: "Cielo", avatar_url: null });
    await fillMissingProfile(db.run, "usr_1", async () => GITHUB);
    expect(db.updates).toEqual([["usr_1", null, "https://avatars.githubusercontent.com/u/1", PLACEHOLDER_DISPLAY_NAME]]);
  });

  it("changes nothing when the provider gives nothing usable", async () => {
    const db = fakeDatabase({ display_name: PLACEHOLDER_DISPLAY_NAME, avatar_url: null });
    expect(await fillMissingProfile(db.run, "usr_1", async () => ({ displayName: "  ", avatarUrl: "http://insecure.test/a.png" }))).toBe(false);
    expect(db.updates).toEqual([]);
  });
});
