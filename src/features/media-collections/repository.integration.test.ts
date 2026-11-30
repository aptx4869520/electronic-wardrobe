import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { Pool } from "pg";
import { afterAll,describe,expect,it } from "vitest";
import { bootstrapPersonalWorkspace } from "@/features/auth/services/bootstrap-personal-workspace";
import { createPostgresTryOnRepository } from "@/features/try-on/repositories/postgres-try-on-repository";
import type { TransactionRunner } from "@/lib/server/database/transaction";
import { createCollectionRepository } from "./repository";
const url=process.env.TEST_DATABASE_URL;
if(url&&!url.startsWith("postgresql://postgres:postgres@127.0.0.1:54322/"))throw Error("Local database only");
const pool=url?new Pool({connectionString:url,max:1}):null;
afterAll(async()=>{await pool?.end();});
(url?describe:describe.skip)("media collections (local PostgreSQL, rollback)",()=>{
 it("replays the migration and enforces workspace FKs, names, uniqueness and denied client access",async()=>{
  const client=await pool!.connect();await client.query("begin");
  try{
   const schema=`collection_test_${randomUUID().replaceAll("-","")}`;
   await client.query(`create schema ${schema};create table ${schema}.workspaces(id text primary key);create table ${schema}.try_on_looks(id text primary key,workspace_id text not null references ${schema}.workspaces(id));`);
   const sql=readFileSync(new URL("../../../supabase/migrations/20261127054512_media_collections.sql",import.meta.url),"utf8").replaceAll("public.",`${schema}.`);
   await client.query(sql);
   await client.query(`insert into ${schema}.workspaces values('a'),('b');insert into ${schema}.try_on_looks values('photo-a','a'),('video-b','b')`);
   const id=`collection_${randomUUID()}`;
   await client.query(`insert into ${schema}.media_collections(id,workspace_id,name) values($1,'a','旅行')`,[id]);
   await client.query(`insert into ${schema}.media_collection_items values('a',$1,'photo-a',now())`,[id]);
   async function rejects(sql:string,values:unknown[],code:string){await client.query("savepoint negative");try{await expect(client.query(sql,values)).rejects.toMatchObject({code});}finally{await client.query("rollback to savepoint negative");}}
   await rejects(`insert into ${schema}.media_collection_items values('a',$1,'video-b',now())`,[id],"23503");
   await rejects(`insert into ${schema}.media_collection_items values('a',$1,'photo-a',now())`,[id],"23505");
   await rejects(`insert into ${schema}.media_collections(id,workspace_id,name) values($1,'a','   ')`,[`collection_${randomUUID()}`],"23514");
   await rejects(`insert into ${schema}.media_collections(id,workspace_id,name) values($1,'a','旅行')`,[`collection_${randomUUID()}`],"23505");
   const access=await client.query<{anon:boolean;member:boolean;rls:boolean}>(`select has_table_privilege('anon',$1,'select') as anon,has_table_privilege('authenticated',$1,'insert') as member,(select relrowsecurity from pg_class where oid=$1::regclass) as rls`,[`${schema}.media_collections`]);
   expect(access.rows[0]).toEqual({anon:false,member:false,rls:true});
   const itemsAccess=await client.query<{anon:boolean;rls:boolean}>(`select has_table_privilege('anon',$1,'select') as anon,(select relrowsecurity from pg_class where oid=$1::regclass) as rls`,[`${schema}.media_collection_items`]);expect(itemsAccess.rows[0]).toEqual({anon:false,rls:true});
   await client.query(`delete from ${schema}.media_collections where id=$1`,[id]);expect((await client.query(`select * from ${schema}.media_collection_items`)).rowCount).toBe(0);expect((await client.query(`select * from ${schema}.try_on_looks`)).rowCount).toBe(2);
  }finally{await client.query("rollback");client.release();}
 });
 it("shares photo/video collections, isolates owners, preserves originals and clears retirement references",async()=>{
  const client=await pool!.connect();await client.query("begin");
  try{
   const run:TransactionRunner=async action=>action(client);
   const user=async()=>bootstrapPersonalWorkspace(run,{provider:"supabase",providerSubject:`collection-${randomUUID()}`,displayName:"Collection test",avatarUrl:null});
   const a=await user(),b=await user(),repo=createCollectionRepository(run,a.workspaceId),foreign=createCollectionRepository(run,b.workspaceId);
   const media=createPostgresTryOnRepository(run,a.workspaceId),id=await repo.create("旅行穿搭"),other=await repo.create("靈感");
   const make=async(key:string)=>{const c=await media.claim(key,{member:Infinity,site:Infinity},new Date(0));if(c.kind!=="claimed")throw Error();await media.advance(c.record.id,null,{step:1,predictionId:null,status:"ready",storageKey:`workspaces/${a.workspaceId}/test/${c.record.id}`});return c.record.id;};
   const photo=await make("own1|photo"),video=await make("video1|photo|5s-720p");
   await repo.setItem(id,photo,true);await repo.setItem(id,photo,true);await repo.setItem(id,video,true);await repo.setItem(other,photo,true);
   expect((await repo.list()).find(c=>c.id===id)).toMatchObject({photoCount:1,videoCount:1});expect(await repo.media(id)).toHaveLength(2);
   expect(await foreign.list()).toEqual([]);expect(await foreign.findMedia(photo)).toBeNull();await expect(foreign.media(id)).rejects.toThrow();await expect(foreign.setItem(id,photo,true)).rejects.toThrow();await expect(foreign.rename(id,"stolen")).rejects.toThrow();await expect(foreign.remove(id)).rejects.toThrow();
   const foreignCollection=await foreign.create("另一個帳號");await expect(foreign.setItem(foreignCollection,photo,true)).rejects.toThrow();
   await repo.rename(id,"旅行");expect((await repo.list()).find(c=>c.id===id)?.name).toBe("旅行");
   await repo.setItem(id,video,false);expect(await media.getById(video)).toMatchObject({status:"ready"});
   await repo.remove(other);expect(await media.getById(photo)).toMatchObject({status:"ready"});
   await media.retire("own1|photo");expect(await repo.media(id)).toEqual([]);expect((await client.query("select * from public.media_collection_items where workspace_id=$1 and media_id=$2",[a.workspaceId,photo])).rowCount).toBe(0);
   await expect(repo.setItem(id,photo,true)).rejects.toThrow();
   const unfinished=await media.claim("own1|unfinished",{member:Infinity,site:Infinity},new Date(0));if(unfinished.kind!=="claimed")throw Error();await expect(repo.setItem(id,unfinished.record.id,true)).rejects.toThrow();
  }finally{await client.query("rollback");client.release();}
 });
});
