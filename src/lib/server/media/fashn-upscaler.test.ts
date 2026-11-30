import { describe, expect, it, vi } from "vitest";
import { createFashnUpscaler } from "./fashn-upscaler";
describe("FASHN upscale Agent adapter",()=>{
  it("uses async Agent, a fixed upscale-only prompt and the budgeted fast mode",async()=>{
    const fetcher=vi.fn(async()=>Response.json({id:"abc"}));await createFashnUpscaler("private-key",fetcher as typeof fetch).start("data:image/jpeg;base64,AA");
    const call=fetcher.mock.calls[0] as unknown as [string,RequestInit];expect(call[0]).toBe("https://api.fashn.ai/v1/agent/images/run");expect(JSON.parse(call[1].body as string)).toMatchObject({generation_mode:"fast",resolution:"4k",images:["data:image/jpeg;base64,AA"]});
  });
  it("selects only an actual upscale output and reports the entire run's cost",async()=>{
    const request=async()=>Response.json({status:"completed",credits_used:3,predictions:[{tool:"image-upscale",status:"completed",results:["https://cdn.fashn.ai/up.png"]},{tool:"generate-image",status:"completed",results:["https://cdn.fashn.ai/edit.png"]}]});
    expect(await createFashnUpscaler("key",request as typeof fetch).check("abc")).toEqual({status:"succeeded",output:"https://cdn.fashn.ai/up.png",credits:3});
  });
  it("rejects missing usage, excess costs, non-upscale images and unexpected hosts",async()=>{
    for(const data of [{status:"completed",credits_used:9},{status:"completed"},{status:"completed",credits_used:1,predictions:[{tool:"generate-image",status:"completed",results:["https://cdn.fashn.ai/out.png"]}]},{status:"completed",credits_used:1,predictions:[{tool:"image-upscale",status:"completed",results:["https://other.example/out.png"]}]}]) expect((await createFashnUpscaler("key",(async()=>Response.json(data)) as typeof fetch).check("abc")).status).toBe("failed");
  });
});
