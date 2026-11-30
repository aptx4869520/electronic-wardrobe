import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";
import { createPhotoToolService } from "./service";
import type { TryOnRecord, TryOnRepository } from "@/features/try-on/repositories/postgres-try-on-repository";
import type { MediaObjectStore } from "@/lib/server/media/media-object-store";
const sourceId = "tryon_00000000-0000-4000-8000-000000000001";
const sourceKey = `workspaces/owner/try-on/${sourceId}/photo/result.jpg`;
async function setup(options: { storeFails?: boolean; allowed?: boolean; charge?: boolean; fail?: boolean; startFails?: boolean; credits?: number; storageKey?: string; short?: boolean; transparent?: boolean; agentFail?: boolean } = {}) {
  const original = new Uint8Array(await sharp({create:{width:400,height:600,channels:3,background:"#336677"}}).jpeg().toBuffer());
  const rows = new Map<string,TryOnRecord>([[sourceId,{id:sourceId,lookKey:"own1|abc",status:"ready",step:1,predictionId:null,storageKey:options.storageKey??sourceKey,updatedAt:new Date(),garmentIds:["garment-a"]}]]);
  const objects = new Map<string,Uint8Array>([[sourceKey,original]]); const costs:number[]=[]; const settled:number[]=[]; let refunds=0;let next=2;
  const records = {
    getById: async(id:string)=>rows.get(id)??null,
    claim: async(key:string,limits:{cost?:number},_since:Date,garmentIds:readonly string[])=>{
      if(options.short)return {kind:"points-short",balance:1};
      const old=[...rows.values()].find(r=>r.lookKey===key&&r.status!=="failed");if(old)return {kind:"existing",record:old};
      costs.push(limits.cost??0);const id=`tryon_00000000-0000-4000-8000-00000000000${next++}`;
      const record:TryOnRecord={id,lookKey:key,status:"processing",step:0,predictionId:null,storageKey:null,updatedAt:new Date(),garmentIds};rows.set(id,record);return {kind:"claimed",record};
    },
    advance:async(id:string,from:string|null,change:Partial<TryOnRecord>&{settledCost?:number})=>{const row=rows.get(id);if(!row||row.status!=="processing"||row.predictionId!==from)return false;rows.set(id,{...row,...change});if(change.status==="ready")settled.push(change.settledCost??-1);if(change.status==="failed")refunds++;return true;},
  } as unknown as TryOnRepository;
  const store={provider:"memory",remove:async(keys:readonly string[])=>{for(const key of keys)objects.delete(key);},read:async(key:string)=>{const v=objects.get(key);if(!v)throw Error();return v;},write:async(key:string,v:Uint8Array)=>{if(options.storeFails&&key.endsWith("result.jpg"))throw Error("storage unavailable");objects.set(key,v);}} as unknown as MediaObjectStore;
  const start=vi.fn(async()=>{if(options.startFails)throw Error();return "p1";});
  const enlarged = new Uint8Array(await sharp(original).resize(800,1200).jpeg().toBuffer());
  const predictions={start,check:vi.fn(async()=>options.fail?{status:"failed" as const}:{status:"succeeded" as const,output:"https://cdn.fashn.ai/out.jpg"}),download:async()=>options.transparent ? new Uint8Array(await sharp({create:{width:400,height:600,channels:4,background:{r:0,g:0,b:0,alpha:0}}}).png().toBuffer()) : enlarged};
  const upscaler={start:vi.fn(async()=>"up1"),check:vi.fn(async()=>({status:"succeeded" as const,output:"https://cdn.fashn.ai/out.jpg",credits:options.credits??1}))};
  const agent={start:vi.fn(async()=>"agent1"),check:vi.fn(async()=>options.agentFail ? {status:"failed" as const} : {status:"succeeded" as const,output:"https://cdn.fashn.ai/out.jpg",credits:options.credits??1})};
  return {agent,upscaler,service:createPhotoToolService({workspaceId:"owner",records,store,predictions,upscaler,agent,allowed:options.allowed??true,charge:options.charge??true}),objects,original,rows,start,costs,settled,refunds:()=>refunds};
}
describe("private photo tools",()=>{
  it("blocks another workspace and an unentitled AI call before reserving points",async()=>{
    const f=await setup({storageKey:"workspaces/other/private.jpg"});expect(await f.service.start(sourceId,{kind:"upscale"})).toEqual({status:"no-photo"});expect(f.costs).toEqual([]);
    const pro=await setup({allowed:false});expect(await pro.service.start(sourceId,{kind:"edit",prompt:"Change light",resolution:"1k"})).toEqual({status:"not-allowed"});expect(pro.costs).toEqual([]);
  });
  it("crops without AI or points and preserves the original bytes",async()=>{
    const f=await setup({allowed:false});const done=await f.service.start(sourceId,{kind:"crop",ratio:"1:1",x:0,y:100});expect(done.status).toBe("ready");expect(f.start).not.toHaveBeenCalled();expect(f.costs).toEqual([0]);expect(f.objects.get(sourceKey)).toEqual(f.original);
    const out=[...f.objects.entries()].find(([k])=>k!==sourceKey&&k.endsWith("result.jpg"))!;const meta=await sharp(out[1]).metadata();expect(meta.width).toBe(meta.height);
  });
  it("reserves the fixed price once and passes explicit provider parameters",async()=>{
    const f=await setup();const input={kind:"edit",prompt:"Change light",resolution:"2k"};const a=await f.service.start(sourceId,input);const b=await f.service.start(sourceId,input);expect(a).toEqual(b);expect(f.costs).toEqual([6]);expect(f.start).toHaveBeenCalledOnce();expect(f.start.mock.calls[0]).toMatchObject([{model:"fashn/edit",input:{generation_mode:"balanced",resolution:"2k",num_images:1}}]);
    if(a.status!=="processing")throw Error();await f.service.advance(a.id);expect(f.settled).toEqual([6]);expect(f.rows.get(a.id)?.garmentIds).toEqual(["garment-a"]);
  });
  it("returns a failed job's reservation once, including repeated polls",async()=>{
    const f=await setup({fail:true});const a=await f.service.start(sourceId,{kind:"reframe",ratio:"9:16",resolution:"1k"});if(a.status!=="processing")throw Error();expect((await f.service.advance(a.id))?.status).toBe("failed");await f.service.advance(a.id);expect(f.refunds()).toBe(1);expect(f.objects.get(sourceKey)).toEqual(f.original);
  });
  it("refunds a start failure, and does not launch when points are short",async()=>{
    const f=await setup({startFails:true});expect((await f.service.start(sourceId,{kind:"edit",prompt:"Change light",resolution:"1k"})).status).toBe("failed");expect(f.refunds()).toBe(1);
    const short=await setup({short:true});expect((await short.service.start(sourceId,{kind:"upscale"})).status).toBe("points-short");expect(short.start).not.toHaveBeenCalled();
  });
  it("settles a 12-point upscale reserve to 2 points atomically once",async()=>{
    const f=await setup();const a=await f.service.start(sourceId,{kind:"upscale"});if(a.status!=="processing")throw Error();const results=await Promise.all([f.service.advance(a.id),f.service.advance(a.id)]);expect(results.some(r=>r?.status==="ready")).toBe(true);expect(f.costs).toEqual([12]);expect(f.settled).toEqual([2]);expect(f.objects.get(sourceKey)).toEqual(f.original);
  });
  it("fails cleanly when a local crop cannot be stored",async()=>{
    const f=await setup({storeFails:true});expect((await f.service.start(sourceId,{kind:"crop",ratio:"1:1",x:50,y:50})).status).toBe("failed");expect(f.objects.get(sourceKey)).toEqual(f.original);expect(f.refunds()).toBe(1);
  });
  it("does not charge VIP",async()=>{
    const f=await setup({charge:false});const a=await f.service.start(sourceId,{kind:"upscale"});if(a.status!=="processing")throw Error();await f.service.advance(a.id);expect(f.costs).toEqual([0]);expect(f.settled).toEqual([0]);
  });
  it("creates a model without a source, preserving explicit price and white-studio settings",async()=>{
    const f=await setup();const a=await f.service.start(null,{kind:"model-create",prompt:"Full body fashion model",ratio:"3:4",resolution:"1k"});expect(a.status).toBe("processing");expect(f.costs).toEqual([4]);
    expect(f.start.mock.calls[0]).toMatchObject([{model:"fashn/model-create",input:{aspect_ratio:"3:4",generation_mode:"balanced",resolution:"1k",num_images:1,prompt:expect.stringContaining("white seamless")}}]);
    if(a.status!=="processing")throw Error();await f.service.advance(a.id);expect(f.settled).toEqual([4]);expect(f.objects.get(sourceKey)).toEqual(f.original);
  });
  it("prices an owned face reference and rejects foreign or absent inputs before charging",async()=>{
    const f=await setup();const input={kind:"model-swap",prompt:"Short dark hair",resolution:"2k",referenceId:sourceId};const a=await f.service.start(sourceId,input);expect(a.status).toBe("processing");expect(f.costs).toEqual([12]);
    expect(f.start.mock.calls[0]).toMatchObject([{model:"fashn/model-swap",input:{model_image:expect.stringContaining("data:image/jpeg"),face_reference:expect.stringContaining("data:image/jpeg"),face_reference_mode:"match_base"}}]);
    const bad=await setup();expect((await bad.service.start(sourceId,{...input,referenceId:"tryon_00000000-0000-4000-8000-000000000099"})).status).toBe("no-photo");expect((await bad.service.start(null,{kind:"background-remove"})).status).toBe("no-photo");expect((await bad.service.start(sourceId,{kind:"face-swap"})).status).toBe("invalid-input");expect(bad.costs).toEqual([]);
  });
  it("reserves and settles face swap/packshot once, retaining the source",async()=>{
    for(const kind of ["face-swap","packshot"] as const){
      const f=await setup({credits:3});const request=kind==="face-swap"?{kind,referenceId:sourceId}:{kind};const a=await f.service.start(sourceId,request);const b=await f.service.start(sourceId,request);expect(a).toEqual(b);expect(f.agent.start).toHaveBeenCalledOnce();expect(f.costs).toEqual([12]);
      if(a.status!=="processing")throw Error();await Promise.all([f.service.advance(a.id),f.service.advance(a.id)]);expect(f.settled).toEqual([5]);expect(f.objects.get(sourceKey)).toEqual(f.original);
    }
  });
  it("refunds terminal Agent failures once without starting again",async()=>{
    const f=await setup({agentFail:true});const a=await f.service.start(sourceId,{kind:"packshot"});if(a.status!=="processing")throw Error();await f.service.advance(a.id);await f.service.advance(a.id);expect(f.refunds()).toBe(1);expect(f.agent.start).toHaveBeenCalledOnce();expect(f.settled).toEqual([]);
  });
  it("retains transparency in a separately saved PNG",async()=>{
    const f=await setup({transparent:true});const a=await f.service.start(sourceId,{kind:"background-remove"});if(a.status!=="processing")throw Error();await f.service.advance(a.id);expect(f.costs).toEqual([2]);expect(f.settled).toEqual([2]);
    const out=[...f.objects.entries()].find(([key])=>key.endsWith("result.png"))!;const meta=await sharp(out[1]).metadata();expect(meta.hasAlpha).toBe(true);expect(meta.format).toBe("png");expect(f.objects.get(sourceKey)).toEqual(f.original);
  });
  it("keeps all new AI tools behind entitlement and charges VIP zero",async()=>{
    const denied=await setup({allowed:false});expect((await denied.service.start(null,{kind:"model-create",prompt:"Full body model",ratio:"3:4",resolution:"1k"})).status).toBe("not-allowed");expect(denied.costs).toEqual([]);
    const vip=await setup({charge:false});const a=await vip.service.start(sourceId,{kind:"face-swap",referenceId:sourceId});if(a.status!=="processing")throw Error();await vip.service.advance(a.id);expect(vip.costs).toEqual([0]);expect(vip.settled).toEqual([0]);
  });

  it("uses a saved studio reference without another fee, and rejects an unrelated private photo as scene",async()=>{
    const f=await setup();const a=await f.service.start(null,{kind:"model-create",prompt:"Full body model",ratio:"3:4",resolution:"1k",backgroundId:"studio:warm-beige"});expect(a.status).toBe("processing");expect(f.costs).toEqual([4]);expect(f.start.mock.calls[0]).toMatchObject([{model:"fashn/model-create",input:{image_reference:expect.stringContaining("data:image/jpeg"),prompt:expect.stringContaining("warm beige")}}]);
    const denied=await setup();expect((await denied.service.start(null,{kind:"model-create",prompt:"Full body model",ratio:"3:4",resolution:"1k",backgroundId:sourceId})).status).toBe("no-photo");expect(denied.costs).toEqual([]);
  });

});
