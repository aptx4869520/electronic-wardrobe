// Explicit opt-in audit, dedicated local smoke workspace. One scene generation + one invalid-image rejection only.
import { loadEnvConfig } from "@next/env";
import { readFile,writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import sharp from "sharp";
import { expect,it,vi } from "vitest";
import type { PersonalWorkspaceSessionResult } from "@/features/auth/personal-workspace-session";
const session=vi.hoisted(()=>({value:null as PersonalWorkspaceSessionResult|null}));
vi.mock("server-only",()=>({}));
vi.mock("next/cache",()=>({revalidatePath:vi.fn()}));
vi.mock("@/features/auth/personal-workspace-session",()=>({getPersonalWorkspaceSession:async()=>session.value??{kind:"unauthenticated"}}));
import { keepLibraryAsset,listLibraryAssets,removeLibraryAsset } from "./actions";
import { builtinScene } from "./scene-reference";
import { createTransactionRunner } from "@/lib/server/database/transaction";
import { createPostgresTryOnRepository } from "@/features/try-on/repositories/postgres-try-on-repository";
import { readBalance } from "@/features/credits/credit-ledger";
import { createSupabaseMediaObjectStore,readSupabaseStorageConfig } from "@/lib/server/media/supabase-media-object-store";
import { createFashnPredictions } from "@/lib/server/media/fashn-predictions";
import { createFashnImageAgent } from "@/lib/server/media/fashn-image-agent";
import { createFashnUpscaler } from "@/lib/server/media/fashn-upscaler";
import { createPhotoToolService } from "@/features/photo-tools/service";
(process.env.FASHN_LIVE_AUDIT==="1"?it:it.skip)("real reusable assets + scene generation + provider rejection refund",async()=>{
 loadEnvConfig(process.cwd());if(new URL(process.env.DATABASE_URL!).hostname!=="127.0.0.1")throw Error("Local only");
 const state=JSON.parse(await readFile("/private/tmp/wardrobe-fashn-smoke-20261127.json","utf8"));if(!state.done)throw Error("Complete base smoke first");
 const workspaceId=state.workspaceId as string,apiKey=process.env.FASHN_API_KEY!.trim(),pool=new Pool({connectionString:process.env.DATABASE_URL,max:1}),run=createTransactionRunner(async()=>await pool.connect());
 session.value={kind:"authenticated",viewer:{uid:state.authId,displayName:"FASHN 實測帳戶",photoUrl:null,email:"fashn-smoke@example.test",emailVerified:true},context:{workspaceId,appUserId:state.appUserId,role:"owner"}};
 const owner=session.value;
 const results:Record<string,unknown>={};
 const balance=async()=>(await run(tx=>readBalance(tx,workspaceId))).total;
 async function upload(kind:string,bytes:Uint8Array){const form=new FormData();form.set("kind",kind);form.set("photo",new File([new Uint8Array(bytes)],"sample.jpg",{type:"image/jpeg"}));const asset=await keepLibraryAsset(form);expect(asset).not.toBeNull();return asset!;}
 try {
  const before=await balance(),base=state.results.find((r:{name:string})=>r.name==="model-create");
  const face=await upload("face",new Uint8Array(await readFile("docs/qa/fashn-2026-11-27/reference-model.jpg"))),garment=await upload("garment",new Uint8Array(await readFile("docs/qa/fashn-2026-11-27/packshot.jpg"))),scene=await upload("scene",(await builtinScene("studio:warm-beige"))!.bytes);
  expect(await balance()).toBe(before);expect((await listLibraryAssets(["face","garment"]))!.map(a=>a.id)).toEqual(expect.arrayContaining([face.id,garment.id]));expect((await listLibraryAssets(["model"]))!.some(a=>a.id===base.id)).toBe(true);
  const scenes=await listLibraryAssets(["scene"]);expect(scenes!.filter(a=>a.builtIn)).toHaveLength(7);expect(scenes!.some(a=>a.id===scene.id)).toBe(true);expect((await fetch(scene.imageUrl)).ok).toBe(true);
  session.value=null;expect(await listLibraryAssets(["face"])).toBeNull();session.value={...owner,context:{...owner.context,workspaceId:`wsp_${randomUUID()}`}};expect((await listLibraryAssets(["face"]))!.some(a=>a.id===face.id)).toBe(false);expect(await removeLibraryAsset(face.id)).toBe(false);session.value=owner;
  expect(await removeLibraryAsset(face.id)).toBe(true);expect((await listLibraryAssets(["face"]))!.some(a=>a.id===face.id)).toBe(false);
  results.assets={uploadFree:true,builtInScenes:7,sceneSaved:true,faceAndGarmentSaved:true,generatedModelsListed:true,signedRead:true,unauthenticatedDenied:true,crossWorkspaceDenied:true,deleteOwnedReference:true};
  const store=createSupabaseMediaObjectStore(readSupabaseStorageConfig()),records=createPostgresTryOnRepository(run,workspaceId);
  let starts=0;const events:Record<string,unknown>[]=[];
  const request:typeof fetch=async(input,init)=>{if(init?.method==="POST"&&String(input).startsWith("https://api.fashn.ai/")){starts++;if(starts>2)throw Error("Two-request smoke ceiling");}const r=await fetch(input,init);if(String(input).startsWith("https://api.fashn.ai/")){const b=await r.clone().json().catch(()=>({}));events.push({status:r.status,state:b.status,error:typeof b.error==="string"?b.error:b.error?.name,credits:r.headers.get("x-fashn-credits-used")});}return r;};
  const predictions=createFashnPredictions({apiKey,fetch:request}),agent=createFashnImageAgent(apiKey,request),upscaler=createFashnUpscaler(apiKey,request);
  const service=createPhotoToolService({workspaceId,records,store,predictions,agent,upscaler,allowed:true,charge:true});
  const credits=async()=>Number((await (await fetch("https://api.fashn.ai/v1/credits",{headers:{Authorization:`Bearer ${apiKey}`}})).json()).credits.total);
  const providerBefore=await credits(),pointsBefore=await balance();let next=await service.start(null,{kind:"model-create",prompt:"Fictional adult female fashion model, navy t-shirt and beige trousers, full body front pose",ratio:"3:4",resolution:"1k",backgroundId:scene.id});expect(next.status).toBe("processing");expect(await balance()).toBe(pointsBefore-4);if(next.status!=="processing")throw Error("Scene start failed");const id=next.id,deadline=Date.now()+12*60000;
  while(next.status==="processing"&&Date.now()<deadline){await new Promise(r=>setTimeout(r,5000));next=await service.advance(id)??next;}
  expect(next.status).toBe("ready");const row=await records.getById(id);const bytes=await store.read(row!.storageKey!);expect((await sharp(bytes).metadata()).width).toBeGreaterThan(128);await writeFile("docs/qa/fashn-2026-11-27/library-scene.jpg",bytes);results.sceneGeneration={status:next.status,id,websitePoints:pointsBefore-await balance(),providerCredits:providerBefore-await credits(),output:"library-scene.jpg"};
  // Fault-inject an invalid transport image into a genuine FASHN request; product schema and source remain valid.
  const failing=createPhotoToolService({workspaceId,records,store,predictions:{...predictions,start:()=>predictions.start({model:"fashn/edit",input:{image:"data:image/jpeg;base64,AA==",prompt:"Controlled invalid-image refund test",resolution:"1k",generation_mode:"balanced",num_images:1}})},agent,upscaler,allowed:true,charge:true});
  const p0=await balance(),c0=await credits();let bad=await failing.start(base.id,{kind:"edit",prompt:"Provider rejection audit only",resolution:"1k"});const failureId="id"in bad?bad.id:null;const limit=Date.now()+90000;
  while(bad.status==="processing"&&Date.now()<limit){await new Promise(r=>setTimeout(r,3000));bad=await failing.advance(bad.id)??bad;}
  expect(bad.status).toBe("failed");expect(await balance()).toBe(p0);if(failureId)await failing.advance(failureId);expect(await balance()).toBe(p0);
  const ledger=failureId?(await pool.query("select reason,sum(delta)::int as delta from public.credit_entries where workspace_id=$1 and starts_with(reference,$2) group by reason",[workspaceId,`tryon:${failureId}:`])).rows:[];
  expect(ledger).toEqual(expect.arrayContaining([{reason:"spend",delta:-4},{reason:"refund",delta:4}]));results.providerFailure={status:bad.status,websiteNet:0,providerCredits:c0-await credits(),ledger,events:events.filter(e=>e.error)};
  expect(results.providerFailure).toMatchObject({providerCredits:0});
  await writeFile("docs/qa/fashn-2026-11-27/library-audit.json",JSON.stringify(results,null,2));console.log(JSON.stringify(results));
 }finally{session.value=null;await pool.end();}
},20*60000);
