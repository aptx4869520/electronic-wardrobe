import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { afterAll, describe, expect, it } from "vitest";
import { bootstrapPersonalWorkspace } from "@/features/auth/services/bootstrap-personal-workspace";
import { createPostgresTryOnRepository } from "@/features/try-on/repositories/postgres-try-on-repository";
import { addPurchasedPoints, readBalance, refundPoints, settleReservedPoints, spendPoints } from "./credit-ledger";
import type { TransactionRunner } from "@/lib/server/database/transaction";
const url=process.env.TEST_DATABASE_URL;
if(url&&!url.startsWith("postgresql://postgres:postgres@127.0.0.1:54322/"))throw Error("Local database only");
const pool=url?new Pool({connectionString:url,max:1}):null;
afterAll(async()=>{await pool?.end();});
(url?describe:describe.skip)("reserved points settlement (local PostgreSQL, rolled back)",()=>{
  it("returns unused paid/plan points, is idempotent, and can still refund fully",async()=>{
    const client=await pool!.connect();await client.query("begin");
    try {
      const run:TransactionRunner=async action=>action(client);
      const member=await bootstrapPersonalWorkspace(run,{provider:"supabase",providerSubject:`photo-tools-${randomUUID()}`,displayName:"Settlement test",avatarUrl:null});
      const id=member.workspaceId;const now=new Date();
      await spendPoints(client,id,28,"prepare",now);await addPurchasedPoints(client,id,10,"test-payment");
      expect((await readBalance(client,id)).total).toBe(12);
      await spendPoints(client,id,12,"tryon:test:1",now);expect((await readBalance(client,id)).total).toBe(0);
      await settleReservedPoints(client,id,"tryon:test:",2);expect(await readBalance(client,id)).toMatchObject({plan:0,paid:10,total:10});
      await settleReservedPoints(client,id,"tryon:test:",2);expect((await readBalance(client,id)).total).toBe(10);
      await refundPoints(client,id,"tryon:test:");expect((await readBalance(client,id)).total).toBe(12);
      await refundPoints(client,id,"tryon:test:");expect((await readBalance(client,id)).total).toBe(12);
      await expect(settleReservedPoints(client,id,"tryon:test:",13)).rejects.toThrow();
      const repo = createPostgresTryOnRepository(run,id);
      const claim = await repo.claim("photo-tool1|upscale|test|hash",{member:Infinity,site:Infinity,cost:12},new Date(0));
      if(claim.kind!=="claimed")throw Error("claim");
      await repo.advance(claim.record.id,null,{step:0,predictionId:"up-1",storageKey:null});
      const complete={step:1,predictionId:null,storageKey:`workspaces/${id}/test.jpg`,status:"ready" as const,settledCost:2};
      const completed=await Promise.all([repo.advance(claim.record.id,"up-1",complete),repo.advance(claim.record.id,"up-1",complete)]);
      expect(completed.filter(Boolean)).toHaveLength(1);expect((await readBalance(client,id)).total).toBe(10);
      expect(await repo.advance(claim.record.id,"up-1",{step:0,predictionId:null,storageKey:null,status:"failed"})).toBe(false);
      expect((await readBalance(client,id)).total).toBe(10);
    } finally {await client.query("rollback");client.release();}
  });
});
