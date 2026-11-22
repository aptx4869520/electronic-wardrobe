import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  bootstrapPersonalWorkspace,
  type AuthorizedPersonalWorkspaceContext,
} from "@/features/auth/services/bootstrap-personal-workspace";
import { createPostgresCurrentMemberGarmentRepository } from "@/features/garments/repositories/postgres-current-member-garment-repository";
import { createPostgresOutfitCalendarRepository } from "@/features/calendar/repositories/postgres-outfit-calendar-repository";
import { RepositoryValidationError } from "@/lib/errors/repository-error";
import {
  createTransactionRunner,
  type SqlTransaction,
  type TransactionRunner,
} from "@/lib/server/database/transaction";

// Runs against the isolated local Supabase database only. Without TEST_DATABASE_URL the
// suite is skipped, so `npm test` stays green on machines without Docker.
const connectionString = process.env.TEST_DATABASE_URL;
const testPrefix = `calendar-repo-${randomUUID()}`;

function isExpectedLocalDatabase(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "postgresql:"
      && url.hostname === "127.0.0.1"
      && url.port === "54322"
      && url.pathname === "/postgres"
      && !url.search;
  } catch {
    return false;
  }
}

if (connectionString && !isExpectedLocalDatabase(connectionString)) {
  throw new Error(
    "TEST_DATABASE_URL must target the isolated local Supabase database at 127.0.0.1:54322/postgres",
  );
}

const describeDatabase = connectionString ? describe : describe.skip;
const pool = connectionString ? new Pool({ connectionString, max: 6 }) : null;

function transactionRunner(clientPool: Pool): TransactionRunner {
  return createTransactionRunner(async () => {
    const client = await clientPool.connect();
    return client as unknown as SqlTransaction & { release(destroy?: boolean): void };
  });
}

describeDatabase("PostgreSQL outfit calendar (ADR 0043)", () => {
  const clientPool = pool as Pool;
  const runTransaction = transactionRunner(clientPool);
  let memberA: AuthorizedPersonalWorkspaceContext;
  let memberB: AuthorizedPersonalWorkspaceContext;
  let coat: string;
  let jeans: string;

  beforeAll(async () => {
    const identity = (suffix: string) => ({
      provider: "supabase" as const,
      providerSubject: `${testPrefix}-${suffix}`,
      displayName: `Member ${suffix}`,
      avatarUrl: null,
    });
    memberA = await bootstrapPersonalWorkspace(runTransaction, identity("a"));
    memberB = await bootstrapPersonalWorkspace(runTransaction, identity("b"));
    const garments = createPostgresCurrentMemberGarmentRepository(runTransaction, memberA);
    coat = (await garments.create({ name: "Coat", category: "outerwear" })).id;
    jeans = (await garments.create({ name: "Jeans", category: "bottoms" })).id;
  });

  afterAll(async () => {
    const users = await clientPool.query<{ app_user_id: string }>(
      `select app_user_id from public.auth_identities
        where provider = 'supabase' and provider_subject like $1`,
      [`${testPrefix}%`],
    );
    const appUserIds = users.rows.map((row) => row.app_user_id);
    if (appUserIds.length > 0) {
      await clientPool.query("delete from public.workspaces where created_by_app_user_id = any($1::text[])", [appUserIds]);
      await clientPool.query("delete from public.app_users where id = any($1::text[])", [appUserIds]);
    }
    await clientPool.end();
  });

  it("puts one look on a day, replaces it, lists a range and clears it", async () => {
    const calendar = createPostgresOutfitCalendarRepository(runTransaction, memberA);
    await calendar.setDay({ day: "2026-10-05", garmentIds: [coat, jeans], outfitId: "outfit_x", lookName: "Monday", note: null });
    await calendar.setDay({ day: "2026-10-05", garmentIds: [coat], outfitId: null, lookName: "Changed", note: "Rain" });
    await calendar.setDay({ day: "2026-10-31", garmentIds: [jeans], outfitId: null, lookName: "Halloween", note: null });
    await calendar.setDay({ day: "2026-11-01", garmentIds: [jeans], outfitId: null, lookName: "November", note: null });

    expect(await calendar.listBetween("2026-10-01", "2026-10-31")).toEqual([
      { day: "2026-10-05", garmentIds: [coat], outfitId: null, lookName: "Changed", note: "Rain" },
      { day: "2026-10-31", garmentIds: [jeans], outfitId: null, lookName: "Halloween", note: null },
    ]);
    expect(await calendar.clearDay("2026-10-05")).toBe(true);
    expect(await calendar.clearDay("2026-10-05")).toBe(false);
    expect((await calendar.listBetween("2026-10-01", "2026-10-31")).map((day) => day.day)).toEqual(["2026-10-31"]);
  });

  it("marks one piece worn on a day: a new day named after it, then added to the day, once (ADR 0099)", async () => {
    const calendar = createPostgresOutfitCalendarRepository(runTransaction, memberA);
    expect(await calendar.addPiece("2026-09-01", coat)).toEqual({ day: "2026-09-01", garmentIds: [coat], outfitId: null, lookName: "Coat", note: null });
    await calendar.setDay({ day: "2026-09-02", garmentIds: [coat], outfitId: "outfit_y", lookName: "Errands", note: "Wind" });
    // A piece outside the day's look makes the day its own mix: the look's link goes, the rest stays.
    expect(await calendar.addPiece("2026-09-02", jeans)).toEqual({ day: "2026-09-02", garmentIds: [coat, jeans], outfitId: null, lookName: "Errands", note: "Wind" });
    expect((await calendar.addPiece("2026-09-02", jeans)).garmentIds).toEqual([coat, jeans]);
    await expect(createPostgresOutfitCalendarRepository(runTransaction, memberB).addPiece("2026-09-03", coat))
      .rejects.toBeInstanceOf(RepositoryValidationError);
  });

  it("refuses pieces from another wardrobe and impossible dates, and keeps members apart", async () => {
    const calendarB = createPostgresOutfitCalendarRepository(runTransaction, memberB);
    await expect(calendarB.setDay({ day: "2026-10-06", garmentIds: [coat], outfitId: null, lookName: "Stolen", note: null }))
      .rejects.toBeInstanceOf(RepositoryValidationError);
    await expect(calendarB.listBetween("2026-02-30", "2026-03-01")).rejects.toBeInstanceOf(RepositoryValidationError);
    expect(await calendarB.listBetween("2026-10-01", "2026-12-31")).toEqual([]);
  });
});
