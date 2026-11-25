import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  bootstrapPersonalWorkspace,
  type AuthorizedPersonalWorkspaceContext,
} from "@/features/auth/services/bootstrap-personal-workspace";
import { createPostgresCurrentMemberGarmentRepository } from "@/features/garments/repositories/postgres-current-member-garment-repository";
import { createTransactionRunner, type SqlTransaction, type TransactionRunner } from "@/lib/server/database/transaction";

// The archive (owner, 2026-11-26). Runs against the isolated local Supabase database only.
const connectionString = process.env.TEST_DATABASE_URL;
const testPrefix = `garment-archive-${randomUUID()}`;

if (connectionString) {
  const url = new URL(connectionString);
  if (url.hostname !== "127.0.0.1" || url.port !== "54322" || url.pathname !== "/postgres" || url.search) {
    throw new Error("TEST_DATABASE_URL must target the isolated local Supabase database at 127.0.0.1:54322/postgres");
  }
}

const describeDatabase = connectionString ? describe : describe.skip;
const pool = connectionString ? new Pool({ connectionString, max: 4 }) : null;

function transactionRunner(clientPool: Pool): TransactionRunner {
  return createTransactionRunner(async () => (await clientPool.connect()) as unknown as SqlTransaction & { release(destroy?: boolean): void });
}

describeDatabase("garment archive", () => {
  const clientPool = pool as Pool;
  const run = transactionRunner(clientPool);
  let member: AuthorizedPersonalWorkspaceContext;
  let other: AuthorizedPersonalWorkspaceContext;

  beforeAll(async () => {
    const identity = (suffix: string) => ({ provider: "supabase" as const, providerSubject: `${testPrefix}-${suffix}`, displayName: suffix, avatarUrl: null });
    member = await bootstrapPersonalWorkspace(run, identity("member"));
    other = await bootstrapPersonalWorkspace(run, identity("other"));
  });

  afterAll(async () => {
    const users = await clientPool.query<{ app_user_id: string }>(
      "select app_user_id from public.auth_identities where provider = 'supabase' and provider_subject like $1",
      [`${testPrefix}%`],
    );
    const ids = users.rows.map((row) => row.app_user_id);
    if (ids.length > 0) {
      await clientPool.query("delete from public.workspaces where created_by_app_user_id = any($1::text[])", [ids]);
      await clientPool.query("delete from public.app_users where id = any($1::text[])", [ids]);
    }
    await clientPool.end();
  });

  it("moves a piece out of the wardrobe into the archive and back", async () => {
    const pieces = createPostgresCurrentMemberGarmentRepository(run, member);
    const coat = await pieces.create({ name: "Camel coat", category: "outerwear", purchasePrice: 6000 });
    const saved = await pieces.archive(coat.id, { reason: "sold", on: "2026-11-20", soldPrice: 2800, soldChannel: "marketplace", note: " to Ana " });
    expect(saved?.archive).toEqual({ reason: "sold", on: "2026-11-20", soldPrice: 2800, soldChannel: "marketplace", note: "to Ana" });

    const wardrobe = await pieces.listPage();
    const archive = await pieces.listPage({ archived: true });
    expect(wardrobe.items.map((piece) => piece.id)).not.toContain(coat.id);
    expect(archive.items.map((piece) => piece.id)).toEqual([coat.id]);

    // Not a sale: the price and channel are dropped.
    const given = await pieces.archive(coat.id, { reason: "given", on: "2026-11-21", soldPrice: 100, soldChannel: "friend", note: null });
    expect(given?.archive).toEqual({ reason: "given", on: "2026-11-21", soldPrice: null, soldChannel: null, note: null });

    expect(await pieces.unarchive(coat.id)).toBe(true);
    const back = await pieces.getById(coat.id);
    expect(back?.archive).toBeNull();
    expect((await pieces.listPage()).items.map((piece) => piece.id)).toContain(coat.id);
    expect(await pieces.unarchive(coat.id)).toBe(false);
  });

  it("only touches the member's own pieces", async () => {
    const mine = await createPostgresCurrentMemberGarmentRepository(run, member).create({ name: "Scarf", category: "accessories" });
    const theirs = createPostgresCurrentMemberGarmentRepository(run, other);
    expect(await theirs.archive(mine.id, { reason: "stored", on: "2026-11-20", soldPrice: null, soldChannel: null, note: null })).toBeNull();
    expect(await theirs.unarchive(mine.id)).toBe(false);
  });

  it("leaves archived pieces out of the plan's piece count", async () => {
    const pieces = createPostgresCurrentMemberGarmentRepository(run, member);
    const count = async () => Number((await clientPool.query<{ n: number }>(
      "select count(*)::int as n from public.garments where workspace_id = $1 and not is_sample and archived_at is null",
      [member.workspaceId],
    )).rows[0].n);
    const before = await count();
    const tee = await pieces.create({ name: "Tee", category: "tops" });
    expect(await count()).toBe(before + 1);
    await pieces.archive(tee.id, { reason: "donated", on: "2026-11-22", soldPrice: null, soldChannel: null, note: null });
    expect(await count()).toBe(before);
  });
});
