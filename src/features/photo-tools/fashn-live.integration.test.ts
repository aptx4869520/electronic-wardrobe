// Opt-in PAID smoke test. Never runs in npm test; explicit per-run authorization required.
import { loadEnvConfig } from "@next/env";
import { randomUUID, createHash, randomBytes } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { Pool } from "pg";
import sharp from "sharp";
import { createClient } from "@supabase/supabase-js";
import { expect, it } from "vitest";
import { createTransactionRunner } from "@/lib/server/database/transaction";
import { bootstrapPersonalWorkspace } from "@/features/auth/services/bootstrap-personal-workspace";
import { addPurchasedPoints, readBalance, grantDue, lockWorkspace } from "@/features/credits/credit-ledger";
import { memberTier } from "@/features/credits/member-room";
import { createPostgresTryOnRepository } from "@/features/try-on/repositories/postgres-try-on-repository";
import { createSupabaseMediaObjectStore, readSupabaseStorageConfig } from "@/lib/server/media/supabase-media-object-store";
import { createFashnPredictions } from "@/lib/server/media/fashn-predictions";
import { createFashnImageAgent } from "@/lib/server/media/fashn-image-agent";
import { createFashnUpscaler } from "@/lib/server/media/fashn-upscaler";
import { createPhotoToolService } from "./service";
import { toolCost, usesAgent, type ToolRequest } from "./options";
const enabled = process.env.FASHN_LIVE_SMOKE === "1";
(enabled ? it : it.skip)("paid FASHN generation + local ledger/storage smoke (40 credit ceiling)", async () => {
  loadEnvConfig(process.cwd());
  for (const name of ["DATABASE_URL","SUPABASE_URL","NEXT_PUBLIC_SUPABASE_URL"]) if (new URL(process.env[name]!).hostname !== "127.0.0.1") throw Error("Local environment required");
  const apiKey=process.env.FASHN_API_KEY?.trim(); if(!apiKey)throw Error("FASHN key missing");
  const out=path.join(process.cwd(),"docs/qa/fashn-2026-11-27");await mkdir(out,{recursive:true});
  const statePath="/private/tmp/wardrobe-fashn-smoke-20261127.json";
  const report:{createdAt:string;workspaceId?:string;appUserId?:string;authId?:string;budget:number;observedUsage:number;results:Record<string,unknown>[];events:Record<string,unknown>[];done?:boolean}={createdAt:new Date().toISOString(),budget:40,observedUsage:0,results:[],events:[]};
  const save=()=>writeFile(statePath,JSON.stringify(report,null,2),{mode:0o600});
  const credits=async()=>{const r=await fetch("https://api.fashn.ai/v1/credits",{headers:{Authorization:`Bearer ${apiKey}`},signal:AbortSignal.timeout(20000)});if(!r.ok)throw Error("Credits unavailable");return Number((await r.json()).credits.total);};
  const previous=await readFile(statePath,"utf8").then(JSON.parse).catch(()=>null);
  if(previous?.workspaceId && !previous.done){report.workspaceId=previous.workspaceId;report.appUserId=previous.appUserId;report.authId=previous.authId;}
  const initialCredits=await credits();expect(initialCredits).toBeGreaterThanOrEqual(40);
  const pool=new Pool({connectionString:process.env.DATABASE_URL,max:2});
  const run=createTransactionRunner(async()=>await pool.connect());
  let reservedApi=0;
  const request:typeof fetch=async(input,init)=>{
    const url=String(input);
    if(url.startsWith("https://api.fashn.ai/v1/")&&init?.method==="POST"){
      const body=JSON.parse(String(init.body));const anticipated=url.includes("/agent/")?8:body.model_name==="background-remove"?1:(body.inputs.resolution==="2k"?3:2)+(body.inputs.face_reference?3:0);
      if(reservedApi+anticipated>40)throw Error("Smoke budget reached");reservedApi+=anticipated;
    }
    const response=await fetch(input,init);
    if(url.startsWith("https://api.fashn.ai/v1/")){
      const data=await response.clone().json().catch(()=>({}));const creditHeader=response.headers.get("x-fashn-credits-used");
      report.events.push({endpoint:new URL(url).pathname,status:response.status,state:data.status,error:typeof data.error==="string"?data.error:data.error?.name,creditsHeader:creditHeader,credits:data.credits_used});await save();
    }
    return response;
  };
  const auth=createClient(process.env.SUPABASE_URL!,process.env.SUPABASE_SERVICE_ROLE_KEY!,{auth:{persistSession:false,autoRefreshToken:false}});
  try {
    if(!report.authId){
      const email=`fashn-smoke-${randomUUID()}@example.test`,password=randomBytes(30).toString("base64url");
      const user=await auth.auth.admin.createUser({email,password,email_confirm:true,user_metadata:{name:"FASHN 實測帳戶"}});if(user.error||!user.data.user)throw Error("Local account unavailable");report.authId=user.data.user.id;await save();
    }
    const context=await bootstrapPersonalWorkspace(run,{provider:"supabase",providerSubject:report.authId,displayName:"FASHN 實測帳戶",avatarUrl:null});report.workspaceId=context.workspaceId;report.appUserId=context.appUserId;await save();
    const workspaceId=context.workspaceId;
    await run(async tx=>{await addPurchasedPoints(tx,workspaceId,100,"smoke-local-fixture");if((await tx.query("select 1 from public.subscriptions where workspace_id=$1",[workspaceId])).rows.length)return;const payment=`pay_${randomUUID()}`;await tx.query("insert into public.payments(id,workspace_id,provider,merchant_trade_no,product,amount_ntd,status,simulated) values($1,$2,'ecpay',$3,'pro_monthly',799,'paid',true)",[payment,workspaceId,randomBytes(9).toString("hex")]);await tx.query("insert into public.subscriptions(id,workspace_id,plan,status,payment_id,current_period_end) values($1,$2,'pro_monthly','active',$3,now()+interval '1 day')",[`sub_${randomUUID()}`,workspaceId,payment]);});
    expect(await run(tx=>memberTier(tx,workspaceId))).toBe("pro");
    report.events.push({browserAuth:"not-verified",reason:"local captcha requires manual interaction; no bypass attempted"});
    const records=createPostgresTryOnRepository(run,workspaceId),store=createSupabaseMediaObjectStore(readSupabaseStorageConfig());
    const predictions=createFashnPredictions({apiKey,fetch:request}),agent=createFashnImageAgent(apiKey,request),upscaler=createFashnUpscaler(apiKey,request);
    const service=createPhotoToolService({workspaceId,records,store,predictions,agent,upscaler,allowed:true,charge:true});
    const balance=async()=>await run(async tx=>{await lockWorkspace(tx,workspaceId);await grantDue(tx,workspaceId,new Date());return (await readBalance(tx,workspaceId)).total;});
    async function keepFixture(file:string){const bytes=new Uint8Array(await sharp(await readFile(file)).flatten({background:"#fff"}).jpeg().toBuffer());const claim=await records.claim(`own1|${createHash("sha256").update(bytes).digest("hex")}`,{member:Infinity,site:Infinity},new Date(0));if(claim.kind==="existing"&&claim.record.status==="ready")return claim.record.id;if(claim.kind!=="claimed")throw Error("Source fixture claim failed");const key=`workspaces/${workspaceId}/try-on/${claim.record.id}/photo/result.jpg`;await store.write(key,bytes,"image/jpeg");await records.advance(claim.record.id,null,{step:1,predictionId:null,storageKey:key,status:"ready"});return claim.record.id;}
    async function exercise(name:string,source:string|null,params:ToolRequest){
      console.log(`實測開始：${name}`);const before=await balance(),providerBefore=await credits();const original=source?await records.getById(source):null;const originalHash=original?.storageKey?createHash("sha256").update(await store.read(original.storageKey)).digest("hex"):null;
      let result=await service.start(source,params);const afterReserve=await balance();expect(before-afterReserve).toBe(toolCost(params));
      if(result.status!=="processing")throw Error(`${name}: start ${result.status}`);
      const id=result.id;expect(await service.start(source,params)).toEqual(result);expect(await balance()).toBe(afterReserve);
      const deadline=Date.now()+12*60000;
      while(result.status==="processing"&&Date.now()<deadline){await new Promise(r=>setTimeout(r,5000));result=await service.advance(id)??result;}
      const finalBalance=await balance(),providerAfter=await credits();report.observedUsage+=providerBefore-providerAfter;
      const row=await records.getById(id);const entry={name,request:params,id,status:result.status,reserved:before-afterReserve,charged:before-finalBalance,providerCredits:providerBefore-providerAfter,format:null as string|null,width:0,height:0,output:null as string|null,originalUnchanged:true};
      if(row?.storageKey){const bytes=await store.read(row.storageKey),meta=await sharp(bytes).metadata();entry.format=meta.format??null;entry.width=meta.width??0;entry.height=meta.height??0;entry.output=`${name}.${meta.format==="png"?"png":"jpg"}`;await writeFile(path.join(out,entry.output),bytes);if(params.kind==="background-remove"){expect(meta.hasAlpha).toBe(true);const stats=await sharp(bytes).stats();expect(stats.isOpaque).toBe(false);}expect(row.storageKey).not.toBe(original?.storageKey);const urls=await store.createSignedReadUrls([row.storageKey],60);expect((await fetch(urls.get(row.storageKey)!)).ok).toBe(true);}
      if(original?.storageKey)entry.originalUnchanged=originalHash===createHash("sha256").update(await store.read(original.storageKey)).digest("hex");expect(entry.originalUnchanged).toBe(true);
      await service.advance(id);expect(await balance()).toBe(finalBalance);
      report.results.push(entry);await save();console.log(JSON.stringify({name,status:entry.status,reserved:entry.reserved,charged:entry.charged,providerCredits:entry.providerCredits}));
      if(result.status!=="ready")throw Error(`${name}: ${result.status}`);expect(entry.charged).toBe(usesAgent(params.kind)?Math.max(2,Math.ceil(entry.providerCredits*1.5)):toolCost(params));return id;
    }
    const shirt=await keepFixture(path.join(process.cwd(),"public/photo-guides/shirt-straight.webp"));
    const model=await exercise("model-create",null,{kind:"model-create",prompt:"Photorealistic full body studio photo of a fictional adult 28-year-old East Asian female fashion model, straight black shoulder-length hair, plain navy t-shirt and beige trousers, neutral front pose, visible face and hands",ratio:"3:4",resolution:"1k"});
    const face=await exercise("reference-model",null,{kind:"model-create",prompt:"Photorealistic waist-up portrait of a different fictional adult 32-year-old woman with curly auburn hair, freckles, green eyes, plain grey top, directly facing camera, natural soft light",ratio:"3:4",resolution:"1k"});
    await exercise("model-swap",model,{kind:"model-swap",prompt:"Use the reference woman's identity, preserve the navy t-shirt, beige trousers, body pose, framing and studio background",resolution:"1k",referenceId:face});
    await exercise("face-swap",model,{kind:"face-swap",referenceId:face});
    const product=await exercise("packshot",shirt,{kind:"packshot"});await exercise("background-remove",product,{kind:"background-remove"});
    await exercise("edit",model,{kind:"edit",prompt:"Change only the background to pale grey. Preserve the person and clothing exactly.",resolution:"1k"});
    await exercise("reframe",model,{kind:"reframe",ratio:"9:16",resolution:"1k"});
    await exercise("upscale",model,{kind:"upscale"});
    // Controlled provider terminal failure: real DB + private Storage; no paid generation.
    const failing=createPhotoToolService({workspaceId,records,store,predictions:{...predictions,start:async()=>"controlled-terminal-failure",check:async()=>({status:"failed"})},agent,upscaler,allowed:true,charge:true});
    const before=await balance();const failed=await failing.start(model,{kind:"edit",prompt:"Controlled refund verification only",resolution:"1k"});expect(failed.status).toBe("processing");expect(await balance()).toBe(before-4);if(failed.status!=="processing")throw Error("Failure fixture unavailable");expect((await failing.advance(failed.id))?.status).toBe("failed");expect(await balance()).toBe(before);await failing.advance(failed.id);expect(await balance()).toBe(before);report.results.push({name:"controlled-failure",status:"failed-as-expected",reserved:4,charged:0,refund:4,providerCall:false});
    report.observedUsage=initialCredits-await credits();report.done=true;await save();await writeFile(path.join(out,"results.json"),JSON.stringify({createdAt:report.createdAt,budget:report.budget,observedUsage:report.observedUsage,results:report.results},null,2));console.log(`實測完成：供應商共使用 ${report.observedUsage} credits`);
  } finally {await save();await pool.end();}
},30*60000);
