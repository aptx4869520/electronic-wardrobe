import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  bootstrapPersonalWorkspace,
  type AuthorizedPersonalWorkspaceContext,
} from "@/features/auth/services/bootstrap-personal-workspace";
import {
  createPostgresFriendRepository,
  type FriendRepository,
} from "@/features/friends/repositories/postgres-friend-repository";
import {
  createTransactionRunner,
  type SqlTransaction,
  type TransactionRunner,
} from "@/lib/server/database/transaction";

// Runs against the isolated local Supabase database only; skipped without TEST_DATABASE_URL.
const connectionString = process.env.TEST_DATABASE_URL;
const testPrefix = `friend-repo-${randomUUID()}`;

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

describeDatabase("PostgreSQL FriendRepository", () => {
  const clientPool = pool as Pool;
  const runTransaction = transactionRunner(clientPool);
  let ana: AuthorizedPersonalWorkspaceContext;
  let ben: AuthorizedPersonalWorkspaceContext;
  let cai: AuthorizedPersonalWorkspaceContext;
  let asAna: FriendRepository;
  let asBen: FriendRepository;
  let asCai: FriendRepository;

  beforeAll(async () => {
    const identity = (suffix: string) => ({
      provider: "firebase" as const,
      providerSubject: `${testPrefix}-${suffix}`,
      displayName: `Member ${suffix}`,
      avatarUrl: null,
    });
    ana = await bootstrapPersonalWorkspace(runTransaction, identity("ana"));
    ben = await bootstrapPersonalWorkspace(runTransaction, identity("ben"));
    cai = await bootstrapPersonalWorkspace(runTransaction, identity("cai"));
    asAna = createPostgresFriendRepository(runTransaction, ana.appUserId);
    asBen = createPostgresFriendRepository(runTransaction, ben.appUserId);
    asCai = createPostgresFriendRepository(runTransaction, cai.appUserId);
  });

  afterAll(async () => {
    const users = await clientPool.query<{ app_user_id: string }>(
      `select app_user_id from public.auth_identities
        where provider = 'firebase' and provider_subject like $1`,
      [`${testPrefix}%`],
    );
    const appUserIds = users.rows.map((row) => row.app_user_id);
    if (appUserIds.length > 0) {
      await clientPool.query(
        "delete from public.workspaces where created_by_app_user_id = any($1::text[])",
        [appUserIds],
      );
      await clientPool.query("delete from public.app_users where id = any($1::text[])", [appUserIds]);
    }
    await clientPool.end();
  });

  it("gives each member one stable invite code that finds them", async () => {
    const code = await asAna.inviteCode();
    expect(await asAna.inviteCode()).toBe(code);
    expect(await asBen.findByInviteCode(code)).toMatchObject({ id: ana.appUserId, displayName: "Member ana" });
    expect(await asBen.findByInviteCode("not a code")).toBeNull();
    expect(await asBen.findByInviteCode("A".repeat(24))).toBeNull();
  });

  it("makes friends only when the person invited accepts", async () => {
    expect(await asBen.sendRequest(ana.appUserId)).toBe("sent");
    expect(await asBen.sendRequest(ana.appUserId)).toBe("already-pending");
    expect(await asBen.sharedWorkspaceOf(ana.appUserId)).toBeNull();

    const [request] = (await asAna.list()).incoming;
    expect(request.user.id).toBe(ben.appUserId);
    expect((await asBen.list()).outgoing.map((item) => item.user.id)).toEqual([ana.appUserId]);

    // Only the person invited can accept; a stranger cannot touch the request.
    expect(await asBen.accept(request.friendshipId)).toBe(false);
    expect(await asCai.accept(request.friendshipId)).toBe(false);
    expect(await asCai.remove(request.friendshipId)).toBe(false);
    expect(await asAna.accept(request.friendshipId)).toBe(true);

    expect(await asBen.sendRequest(ana.appUserId)).toBe("already-friends");
    expect((await asAna.list()).friends).toEqual([
      expect.objectContaining({ user: expect.objectContaining({ id: ben.appUserId }), iShare: true, theyShare: true }),
    ]);
    expect(await asBen.sharedWorkspaceOf(ana.appUserId)).toMatchObject({ workspaceId: ana.workspaceId });
    expect(await asAna.sharedWorkspaceOf(ben.appUserId)).toMatchObject({ workspaceId: ben.workspaceId });
  });

  it("lets each friend stop sharing with one friend without affecting the other side", async () => {
    const friendship = (await asAna.list()).friends[0];
    expect(await asAna.setSharing(friendship.friendshipId, false)).toBe(true);
    expect(await asBen.sharedWorkspaceOf(ana.appUserId)).toBeNull();
    expect(await asAna.sharedWorkspaceOf(ben.appUserId)).toMatchObject({ workspaceId: ben.workspaceId });
    expect((await asBen.list()).friends[0]).toMatchObject({ iShare: true, theyShare: false });
    expect(await asCai.setSharing(friendship.friendshipId, true)).toBe(false);

    expect(await asAna.setSharing(friendship.friendshipId, true)).toBe(true);
    expect(await asBen.sharedWorkspaceOf(ana.appUserId)).toMatchObject({ workspaceId: ana.workspaceId });
  });

  it("accepts when asking someone who already asked, and ends friendships from either side", async () => {
    expect(await asCai.sendRequest(ana.appUserId)).toBe("sent");
    expect(await asAna.sendRequest(cai.appUserId)).toBe("accepted");
    expect(await asCai.sharedWorkspaceOf(ana.appUserId)).toMatchObject({ workspaceId: ana.workspaceId });

    const withCai = (await asAna.list()).friends.find((friend) => friend.user.id === cai.appUserId);
    expect(await asCai.remove(withCai!.friendshipId)).toBe(true);
    expect(await asCai.sharedWorkspaceOf(ana.appUserId)).toBeNull();
    expect(await asAna.sharedWorkspaceOf(cai.appUserId)).toBeNull();
  });

  it("refuses requests to oneself and to unknown members, and never shares with strangers", async () => {
    expect(await asAna.sendRequest(ana.appUserId)).toBe("self");
    expect(await asAna.sendRequest(`usr_${randomUUID()}`)).toBe("not-found");
    expect(await asCai.sharedWorkspaceOf(ben.appUserId)).toBeNull();
    expect(await asCai.sharedWorkspaceOf(cai.appUserId)).toBeNull();
  });
});
