import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  bootstrapPersonalWorkspace,
  type AuthorizedPersonalWorkspaceContext,
} from "@/features/auth/services/bootstrap-personal-workspace";
import { createPostgresFriendRepository } from "@/features/friends/repositories/postgres-friend-repository";
import { MESSAGES_PER_MINUTE } from "@/features/messages/message-limits";
import {
  cleanMessage,
  createPostgresMessageRepository,
} from "@/features/messages/repositories/postgres-message-repository";
import {
  createTransactionRunner,
  type SqlTransaction,
  type TransactionRunner,
} from "@/lib/server/database/transaction";

// Runs against the isolated local Supabase database only; skipped without TEST_DATABASE_URL.
const connectionString = process.env.TEST_DATABASE_URL;
const testPrefix = `message-repo-${randomUUID()}`;

if (connectionString) {
  const url = new URL(connectionString);
  if (url.hostname !== "127.0.0.1" || url.port !== "54322" || url.pathname !== "/postgres" || url.search) {
    throw new Error("TEST_DATABASE_URL must target the isolated local Supabase database at 127.0.0.1:54322/postgres");
  }
}

const describeDatabase = connectionString ? describe : describe.skip;
const pool = connectionString ? new Pool({ connectionString, max: 6 }) : null;

function transactionRunner(clientPool: Pool): TransactionRunner {
  return createTransactionRunner(async () => {
    const client = await clientPool.connect();
    return client as unknown as SqlTransaction & { release(destroy?: boolean): void };
  });
}

describe("cleanMessage", () => {
  it("keeps line breaks and drops other control characters", () => {
    expect(cleanMessage("  hi\r\nthere\u0007  ")).toBe("hi\nthere");
  });
});

describeDatabase("PostgreSQL MessageRepository (ADR 0095)", () => {
  const clientPool = pool as Pool;
  const run = transactionRunner(clientPool);
  let ana: AuthorizedPersonalWorkspaceContext;
  let ben: AuthorizedPersonalWorkspaceContext;
  let cai: AuthorizedPersonalWorkspaceContext;
  let dee: AuthorizedPersonalWorkspaceContext;

  const asMember = (member: AuthorizedPersonalWorkspaceContext, isAdmin = false) =>
    createPostgresMessageRepository(run, member.appUserId, { isAdmin });

  async function befriend(a: AuthorizedPersonalWorkspaceContext, b: AuthorizedPersonalWorkspaceContext) {
    await createPostgresFriendRepository(run, a.appUserId).sendRequest(b.appUserId);
    const asB = createPostgresFriendRepository(run, b.appUserId);
    const request = (await asB.list()).incoming.find((item) => item.user.id === a.appUserId);
    await asB.accept(request!.friendshipId);
    return request!.friendshipId;
  }

  beforeAll(async () => {
    const identity = (suffix: string) => ({
      provider: "supabase" as const,
      providerSubject: `${testPrefix}-${suffix}`,
      displayName: `Member ${suffix}`,
      avatarUrl: null,
    });
    ana = await bootstrapPersonalWorkspace(run, identity("ana"));
    ben = await bootstrapPersonalWorkspace(run, identity("ben"));
    cai = await bootstrapPersonalWorkspace(run, identity("cai"));
    dee = await bootstrapPersonalWorkspace(run, identity("dee"));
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

  it("lets friends write, counts unread, and marks read", async () => {
    await befriend(ana, ben);
    const sent = await asMember(ana).send(ben.appUserId, "  Hello\r\nBen  ");
    expect(sent).toMatchObject({ kind: "sent", message: { fromMe: true, body: "Hello\nBen" }, recipientSubject: `${testPrefix}-ben` });
    await asMember(ana).send(ben.appUserId, "Coffee?");

    expect(await asMember(ben).unreadCount()).toBe(2);
    expect(await asMember(ana).unreadCount()).toBe(0);
    const [summary] = await asMember(ben).conversations();
    expect(summary).toMatchObject({ other: { id: ana.appUserId }, unread: 2, lastMessage: { body: "Coffee?", fromMe: false } });

    const thread = await asMember(ben).thread(ana.appUserId);
    expect(thread).toMatchObject({ canSend: true, hasEarlier: false });
    expect(thread!.messages.map((message) => [message.body, message.fromMe])).toEqual([["Hello\nBen", false], ["Coffee?", false]]);
    await asMember(ben).markRead(ana.appUserId);
    expect(await asMember(ben).unreadCount()).toBe(0);
  });

  it("keeps a share as its kind and which one, with or without a line of text", async () => {
    const plain = await asMember(ana).send(ben.appUserId, "", { kind: "piece", refId: "grm_1" });
    expect(plain).toMatchObject({ kind: "sent", message: { kind: "piece", refId: "grm_1", body: "" } });
    await asMember(ana).send(ben.appUserId, "This one?", { kind: "look", refId: "out_1" });
    expect(await asMember(ana).send(ben.appUserId, "x", { kind: "nope" as "look", refId: "out_1" })).toEqual({ kind: "invalid" });
    expect(await asMember(ana).send(ben.appUserId, "x", { kind: "look", refId: "bad id!" })).toEqual({ kind: "invalid" });
    const thread = await asMember(ben).thread(ana.appUserId);
    expect(thread!.messages.slice(-2).map((m) => [m.kind, m.refId, m.body])).toEqual([["piece", "grm_1", ""], ["look", "out_1", "This one?"]]);
    const [summary] = await asMember(ben).conversations();
    expect(summary.lastMessage).toMatchObject({ kind: "look", body: "This one?" });
    await asMember(ben).markRead(ana.appUserId);
  });

  it("refuses strangers, empty and over-long messages, and writing to oneself", async () => {
    expect(await asMember(cai).send(ana.appUserId, "hi")).toEqual({ kind: "not-allowed" });
    expect(await asMember(cai).thread(ana.appUserId)).toBeNull();
    expect(await asMember(ana).send(ben.appUserId, "   ")).toEqual({ kind: "invalid" });
    expect(await asMember(ana).send(ben.appUserId, "x".repeat(2001))).toEqual({ kind: "invalid" });
    expect(await asMember(ana).send(ana.appUserId, "me")).toEqual({ kind: "invalid" });
    // A stranger cannot see a conversation they are not part of.
    expect((await asMember(cai).conversations()).length).toBe(0);
  });

  it("keeps the conversation read-only after unfriending, and after a block", async () => {
    const friendship = await befriend(cai, dee);
    await asMember(cai).send(dee.appUserId, "Before");
    await createPostgresFriendRepository(run, cai.appUserId).remove(friendship);
    expect(await asMember(dee).send(cai.appUserId, "After")).toEqual({ kind: "not-allowed" });
    const kept = await asMember(dee).thread(cai.appUserId);
    expect(kept).toMatchObject({ canSend: false, messages: [{ body: "Before" }] });

    await befriend(cai, dee);
    await createPostgresFriendRepository(run, dee.appUserId).block(cai.appUserId);
    expect(await asMember(cai).send(dee.appUserId, "Blocked")).toEqual({ kind: "not-allowed" });
    expect(await asMember(cai).thread(dee.appUserId)).toMatchObject({ canSend: false, messages: [{ body: "Before" }] });
    await createPostgresFriendRepository(run, dee.appUserId).unblock(cai.appUserId);
  });

  it("lets an administrator write to anyone, and that member answer them", async () => {
    expect(await asMember(ana).send(dee.appUserId, "No")).toEqual({ kind: "not-allowed" });
    expect(await asMember(ana, true).send(dee.appUserId, "Hello from the team")).toMatchObject({ kind: "sent" });
    expect(await asMember(dee).send(ana.appUserId, "Thanks")).toMatchObject({ kind: "sent" });
    // Not someone else the member is not friends with.
    expect(await asMember(dee).send(ben.appUserId, "Hi")).toEqual({ kind: "not-allowed" });
  });

  it("stops a member sending more than the minute's limit", async () => {
    await befriend(ben, cai);
    const asBen = asMember(ben);
    const recent = await clientPool.query<{ n: string }>(
      "select count(*) as n from public.messages where sender_id = $1 and created_at > now() - interval '1 minute'",
      [ben.appUserId],
    );
    for (let i = Number(recent.rows[0].n); i < MESSAGES_PER_MINUTE; i += 1) {
      expect(await asBen.send(cai.appUserId, `m${i}`)).toMatchObject({ kind: "sent" });
    }
    expect(await asBen.send(cai.appUserId, "one too many")).toEqual({ kind: "too-fast" });
  });

  it("pages back through earlier messages", async () => {
    const page = await asMember(cai).thread(ben.appUserId);
    expect(page!.messages).toHaveLength(MESSAGES_PER_MINUTE);
    const first = page!.messages[0];
    const earlier = await asMember(cai).thread(ben.appUserId, { at: first.createdAt, id: first.id });
    expect(earlier!.messages).toEqual([]);
  });
});
