import { describe, expect, it, vi } from "vitest";
import { createFashnImageAgent } from "./fashn-image-agent";
describe("bounded FASHN image Agent",()=>{
  it("uses fixed fast/1k instructions and positional images for face and product",async()=>{
    for(const task of ["face-swap","packshot"] as const){
      const request=vi.fn(async()=>Response.json({id:"job"}));const images=task==="face-swap"?["source","face"]:["product"];
      await createFashnImageAgent("secret",request as typeof fetch).start(task,images);
      const call=request.mock.calls[0] as unknown as [string,RequestInit];expect(call[0]).toBe("https://api.fashn.ai/v1/agent/images/run");expect(JSON.parse(call[1].body as string)).toMatchObject({generation_mode:"fast",resolution:"1k",images,prompt:expect.stringContaining("one")});
    }
  });
  it("rejects missing/excess usage, unexpected tool, host, credentials and failed jobs",async()=>{
    const prediction={tool:"generate-image",status:"completed",results:["https://cdn.fashn.ai/out.png"]};
    for(const body of [{status:"completed",predictions:[prediction]},{status:"completed",credits_used:9,predictions:[prediction]},{status:"completed",credits_used:1,predictions:[{...prediction,tool:"image-upscale"}]},{status:"completed",credits_used:1,predictions:[{...prediction,results:["https://other.example/out.png"]}]},{status:"completed",credits_used:1,predictions:[{...prediction,results:["https://user@cdn.fashn.ai/out.png"]}]},{status:"failed",credits_used:0}]) expect((await createFashnImageAgent("secret",(async()=>Response.json(body)) as typeof fetch).check("job")).status).toBe("failed");
  });
  it("uses total cost including intermediate images, not the final operation alone",async()=>{
    const body={status:"completed",credits_used:8,predictions:[{tool:"generate-image",status:"completed",credits_used:1,results:["https://cdn.fashn.ai/result.png"]}]};
    expect(await createFashnImageAgent("secret",(async()=>Response.json(body)) as typeof fetch).check("job")).toEqual({status:"succeeded",credits:8,output:"https://cdn.fashn.ai/result.png"});
  });
});
