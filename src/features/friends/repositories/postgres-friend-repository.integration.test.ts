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
import { createPostgresProfileRepository } from "@/features/profile/repositories/postgres-profile-repository";
import { createPostgresSuggestionRepository } from "@/features/friends/repositories/postgres-suggestion-repository";
import { createPostgresCurrentMemberGarmentRepository } from "@/features/garments/repositories/postgres-current-member-garment-repository";
import { createPostgresSavedPieceRepository } from "@/features/wishlist/repositories/postgres-saved-piece-repository";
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
      provider: "supabase" as const,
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
        where provider = 'supabase' and provider_subject like $1`,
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
    // Typed the way people type it: lower case, with the dash it is shown with.
    expect(code).toMatch(/^[2-9A-HJ-NP-Z]{8}$/);
    expect(await asBen.findByInviteCode(`${code.slice(0, 4)}-${code.slice(4)}`.toLowerCase())).toMatchObject({ id: ana.appUserId });
  });

  it("replaces a long code left by an older deployment with a short one", async () => {
    const long = "Ab3_xY9-kLm2Qr7zAb3x";
    await (pool as Pool).query("update public.app_users set invite_code = $2 where id = $1", [ana.appUserId, long]);
    const code = await asAna.inviteCode();
    expect(code).toMatch(/^[2-9A-HJ-NP-Z]{8}$/);
    expect(await asBen.findByInviteCode(long)).toBeNull();
    expect(await asBen.findByInviteCode(code)).toMatchObject({ id: ana.appUserId });
  });

  it("makes friends only when the person invited accepts", async () => {
    // The request carries the sender's pixel character (ADR 0093).
    const benCharacter = `/api/character/${ben.appUserId}?v=0123456789ab`;
    await createPostgresProfileRepository(runTransaction, ben.appUserId).setCharacterUrl(benCharacter);
    expect(await asBen.sendRequest(ana.appUserId)).toBe("sent");
    expect(await asBen.sendRequest(ana.appUserId)).toBe("already-pending");
    expect(await asBen.sharedWorkspaceOf(ana.appUserId)).toBeNull();

    const [request] = (await asAna.list()).incoming;
    expect(request.user.id).toBe(ben.appUserId);
    expect(request.characterUrl).toBe(benCharacter);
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

  it("lets a friend suggest looks from pieces the other shares, and the other answer them", async () => {
    // Ana and Ben are friends sharing both ways (earlier tests); Cai is not Ana's friend.
    const anaGarments = createPostgresCurrentMemberGarmentRepository(runTransaction, ana);
    const shirt = await anaGarments.create({ name: "Shirt", category: "tops" });
    const secret = await anaGarments.create({ name: "Secret", category: "bottoms" });
    expect(await anaGarments.setHiddenFromFriends(secret.id, true)).toBe(true);
    expect((await anaGarments.getById(secret.id))?.hiddenFromFriends).toBe(true);
    const benGarment = await createPostgresCurrentMemberGarmentRepository(runTransaction, ben)
      .create({ name: "Ben's coat", category: "outerwear" });

    const fromBen = createPostgresSuggestionRepository(runTransaction, ben.appUserId);
    const fromCai = createPostgresSuggestionRepository(runTransaction, cai.appUserId);
    const forAna = createPostgresSuggestionRepository(runTransaction, ana.appUserId);
    const look = (garmentIds: string[]) => ({ toUserId: ana.appUserId, name: "Weekend", note: "Try this", garmentIds });

    expect(await fromCai.send(look([shirt.id]))).toBe("not-found");
    expect(await fromBen.send(look([secret.id]))).toBe("invalid");
    expect(await fromBen.send(look([benGarment.id]))).toBe("invalid");
    expect(await fromBen.send({ ...look([shirt.id]), name: "  " })).toBe("invalid");
    expect(await fromBen.send(look([shirt.id]))).toBe("sent");

    const benCharacter = `/api/character/${ben.appUserId}?v=0123456789ab`;
    await createPostgresProfileRepository(runTransaction, ben.appUserId).setCharacterUrl(benCharacter);
    const [waiting] = await forAna.inbox();
    expect(waiting).toMatchObject({ fromUserId: ben.appUserId, fromName: "Member ben", name: "Weekend", note: "Try this", garmentIds: [shirt.id] });
    // The sender's picture and pixel character come with it (ADR 0093).
    expect(waiting).toMatchObject({ fromAvatarUrl: null, fromCharacterUrl: benCharacter });
    expect(await forAna.pendingCounts()).toMatchObject({ suggestions: 1 });
    // Only the recipient answers, once.
    expect(await fromBen.respond(waiting.id, true)).toBeNull();
    expect(await forAna.respond(waiting.id, true)).toMatchObject({ name: "Weekend" });
    expect(await forAna.respond(waiting.id, false)).toBeNull();
    expect(await forAna.inbox()).toEqual([]);

    // The sender sees what became of it; the recipient's list of sent looks stays their own.
    expect(await fromBen.sent()).toEqual([
      expect.objectContaining({ id: waiting.id, toName: "Member ana", name: "Weekend", status: "accepted" }),
    ]);
    expect(await forAna.sent()).toEqual([]);

    for (let index = 0; index < 10; index += 1) expect(await fromBen.send(look([shirt.id]))).toBe("sent");
    expect(await fromBen.send(look([shirt.id]))).toBe("too-many");
  });

  it("keeps a friend's piece in the Wishlist only while the friend lets them see it", async () => {
    const anaGarments = createPostgresCurrentMemberGarmentRepository(runTransaction, ana);
    const coat = await anaGarments.create({ name: "Coat to save", category: "outerwear" });
    const hidden = await anaGarments.create({ name: "Hidden piece", category: "tops" });
    await anaGarments.setHiddenFromFriends(hidden.id, true);
    const benSaves = createPostgresSavedPieceRepository(runTransaction, ben.appUserId);

    expect(await benSaves.save(coat.id)).toBe(true);
    expect(await benSaves.save(coat.id)).toBe(true);
    expect(await benSaves.save(hidden.id)).toBe(false);
    expect(await createPostgresSavedPieceRepository(runTransaction, cai.appUserId).save(coat.id)).toBe(false);
    expect(await createPostgresSavedPieceRepository(runTransaction, ana.appUserId).save(coat.id)).toBe(false);
    expect(await benSaves.savedAmong([coat.id, hidden.id])).toEqual(new Set([coat.id]));
    expect(await benSaves.list()).toEqual([
      expect.objectContaining({ garmentId: coat.id, name: "Coat to save", ownerId: ana.appUserId, ownerName: "Member ana", workspaceId: ana.workspaceId }),
    ]);

    // Hidden or no longer shared: kept, but not shown; shown again when allowed.
    await anaGarments.setHiddenFromFriends(coat.id, true);
    expect(await benSaves.list()).toEqual([]);
    await anaGarments.setHiddenFromFriends(coat.id, false);
    const friendship = (await asAna.list()).friends.find((friend) => friend.user.id === ben.appUserId);
    expect(friendship).toBeDefined();
    await asAna.setSharing(friendship!.friendshipId, false);
    expect(await benSaves.list()).toEqual([]);
    await asAna.setSharing(friendship!.friendshipId, true);
    expect(await benSaves.list()).toHaveLength(1);

    await benSaves.remove(coat.id);
    expect(await benSaves.list()).toEqual([]);
  });

  it("makes a new invite code that replaces the old one", async () => {
    const old = await asAna.inviteCode();
    const fresh = await asAna.regenerateInviteCode();
    expect(fresh).not.toBe(old);
    expect(await asBen.findByInviteCode(old)).toBeNull();
    expect(await asBen.findByInviteCode(fresh)).toMatchObject({ id: ana.appUserId });
  });

  it("blocks: ends the friendship and pending suggestions, and stops either asking until lifted", async () => {
    expect(await asAna.block(ben.appUserId)).toBe(true);
    expect(await asBen.sharedWorkspaceOf(ana.appUserId)).toBeNull();
    expect(await asAna.sharedWorkspaceOf(ben.appUserId)).toBeNull();
    expect(await createPostgresSuggestionRepository(runTransaction, ana.appUserId).inbox()).toEqual([]);
    expect((await asAna.listBlocked()).map((user) => user.id)).toEqual([ben.appUserId]);

    // Ben is not told: Ana looks like an unknown member.
    expect(await asBen.sendRequest(ana.appUserId)).toBe("not-found");
    expect(await asAna.sendRequest(ben.appUserId)).toBe("not-found");
    expect(await asBen.findByInviteCode(await asAna.inviteCode())).toBeNull();

    expect(await asBen.unblock(ana.appUserId)).toBe(false);
    expect(await asAna.unblock(ben.appUserId)).toBe(true);
    expect(await asBen.sendRequest(ana.appUserId)).toBe("sent");
  });

  it("saves a member's own name, @username and bio, and keeps usernames unique", async () => {
    const anaProfile = createPostgresProfileRepository(runTransaction, ana.appUserId);
    const benProfile = createPostgresProfileRepository(runTransaction, ben.appUserId);
    const handle = `ana_${randomUUID().slice(0, 8)}`;
    expect(await anaProfile.update({ displayName: "  Ana C  ", username: `@${handle.toUpperCase()}`, bio: "Quiet colours" })).toBe("saved");
    expect(await anaProfile.get()).toMatchObject({ displayName: "Ana C", username: handle, bio: "Quiet colours" });
    // Friends see the new name.
    expect(await asBen.findByInviteCode(await asAna.inviteCode())).toMatchObject({ displayName: "Ana C" });

    expect(await benProfile.update({ displayName: "Ben", username: handle.toUpperCase(), bio: "" })).toBe("username-taken");
    expect(await benProfile.update({ displayName: " ", username: "", bio: "" })).toBe("invalid");
    expect(await benProfile.update({ displayName: "Ben", username: "no spaces", bio: "" })).toBe("invalid");
    expect(await benProfile.update({ displayName: "Ben", username: "", bio: "x".repeat(161) })).toBe("invalid");
    expect(await benProfile.update({ displayName: "Ben", username: "", bio: "" })).toBe("saved");
    expect(await benProfile.get()).toMatchObject({ displayName: "Ben", username: null, bio: null });
  });

  it("keeps a member's pixel character and gives the free first run once (ADR 0092)", async () => {
    const caiProfile = createPostgresProfileRepository(runTransaction, cai.appUserId);
    expect(await caiProfile.get()).toMatchObject({ characterUrl: null, freeCharacter: true });
    // Two runs started at once: only one of them is free.
    const claims = await Promise.all([caiProfile.claimFreeCharacter(), caiProfile.claimFreeCharacter()]);
    expect(claims.filter(Boolean)).toHaveLength(1);
    expect(await caiProfile.claimFreeCharacter()).toBe(false);
    expect(await caiProfile.get()).toMatchObject({ freeCharacter: false });
    await caiProfile.releaseFreeCharacter();
    expect(await caiProfile.claimFreeCharacter()).toBe(true);

    const url = `/api/character/${cai.appUserId}?v=0123456789ab`;
    await caiProfile.setCharacterUrl(url);
    expect(await caiProfile.get()).toMatchObject({ characterUrl: url });
    await caiProfile.setCharacterUrl(null);
    expect(await caiProfile.get()).toMatchObject({ characterUrl: null });
  });

  describe("adding by invite (addendum 2026-10-24)", () => {
    // Members of their own, so the friendships above are left alone.
    async function member(suffix: string) {
      const context = await bootstrapPersonalWorkspace(runTransaction, {
        provider: "supabase" as const,
        providerSubject: `${testPrefix}-${suffix}`,
        displayName: `Member ${suffix}`,
        avatarUrl: null,
      });
      return { context, repo: createPostgresFriendRepository(runTransaction, context.appUserId) };
    }

    it("sends a request for a typed code, unless its owner lets codes add at once", async () => {
      const dan = await member("dan");
      const eve = await member("eve");
      const fay = await member("fay");
      const code = await dan.repo.inviteCode();
      expect(await eve.repo.findByInviteCode(code)).toMatchObject({ id: dan.context.appUserId, instant: false });
      expect(await eve.repo.addByInvite(code)).toBe("sent");
      expect(await eve.repo.addByInvite(code)).toBe("already-pending");
      expect(await dan.repo.addByInvite(code)).toBe("self");
      expect(await eve.repo.addByInvite("K7QM-2XPA")).toBe("not-found");

      expect(await dan.repo.autoAcceptByCode()).toBe(false);
      await dan.repo.setAutoAcceptByCode(true);
      expect(await dan.repo.autoAcceptByCode()).toBe(true);
      expect(await fay.repo.findByInviteCode(code)).toMatchObject({ instant: true });
      expect(await fay.repo.addByInvite(code)).toBe("accepted");
      expect(await fay.repo.sharedWorkspaceOf(dan.context.appUserId)).not.toBeNull();
      // A request already waiting goes through too once codes add at once.
      expect(await eve.repo.addByInvite(code)).toBe("accepted");
      expect((await dan.repo.list()).friends).toHaveLength(2);
    });

    it("makes friends at once with a fresh QR pass, and not with an old or wrong one", async () => {
      const gus = await member("gus");
      const hal = await member("hal");
      const ivy = await member("ivy");
      const jon = await member("jon");
      const code = await gus.repo.inviteCode();
      const first = await gus.repo.qrPass();
      expect(first.pass).toMatch(/^[A-Za-z0-9_-]{22}$/);
      expect(first.expiresAt.getTime()).toBeGreaterThan(Date.now() + 9 * 60 * 1000);
      // Shown again while fresh: the same pass, so a code on someone's screen keeps working.
      expect((await gus.repo.qrPass()).pass).toBe(first.pass);

      expect(await hal.repo.findByInviteCode(code, "x".repeat(22))).toMatchObject({ instant: false });
      expect(await hal.repo.findByInviteCode(code, first.pass)).toMatchObject({ instant: true });
      expect(await hal.repo.addByInvite(code, first.pass)).toBe("accepted");

      // A pass is good only with its own owner's code.
      const halCode = await hal.repo.inviteCode();
      expect(await ivy.repo.findByInviteCode(halCode, first.pass)).toMatchObject({ instant: false });

      // Run out: a request again, and the next QR code gets a new pass.
      await (pool as Pool).query(
        "update public.app_users set qr_pass_expires_at = now() - interval '1 minute' where id = $1",
        [gus.context.appUserId],
      );
      expect(await ivy.repo.addByInvite(code, first.pass)).toBe("sent");
      expect((await gus.repo.qrPass()).pass).not.toBe(first.pass);

      // A block still wins over a fresh pass.
      const fresh = await gus.repo.qrPass();
      expect(await gus.repo.block(jon.context.appUserId)).toBe(true);
      expect(await jon.repo.findByInviteCode(code, fresh.pass)).toBeNull();
      expect(await jon.repo.addByInvite(code, fresh.pass)).toBe("not-found");
    });
  });
});
