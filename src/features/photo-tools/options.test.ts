import { describe, expect, it } from "vitest";
import { ToolRequestSchema, toolCost, upscaleCost, photoCategory } from "./options";
import { PASSES } from "@/features/credits/pricing";
describe("photo tool pricing and classification", () => {
  it("keeps >55% generation margin at the lowest normal annual point price", () => {
    const cheapest = Math.min(...Object.values(PASSES).map(p => p.year / (p.points * 12)));
    for (let credits = 1; credits <= 8; credits++) expect(1 - credits * 2.475 / (upscaleCost(credits) * cheapest)).toBeGreaterThan(.55);
    for (const kind of ["model-create", "model-swap"] as const) for (const resolution of ["1k", "2k"] as const) for (const referenceId of [undefined, "tryon_00000000-0000-4000-8000-000000000001"]) {
      const credits = (resolution === "1k" ? 2 : 3) + (referenceId ? 3 : 0);
      const request = kind === "model-create" ? {kind,prompt:"A model",resolution,referenceId,ratio:"3:4" as const} : {kind,prompt:"A model",resolution,referenceId};
      expect(1 - credits * 2.475 / (toolCost(request) * cheapest)).toBeGreaterThan(.55);
    }
    expect(upscaleCost(1)).toBe(2); expect(upscaleCost(8)).toBe(12);
  });
  it("rejects unbounded usage instead of silently exceeding a reserve", () => { for (const n of [0,9,1.5,NaN]) expect(() => upscaleCost(n)).toThrow(); });
  it("keeps crops free and fixes explicit edit/reframe costs", () => {
    expect(toolCost({kind:"crop",ratio:"1:1",x:50,y:50})).toBe(0);
    expect(toolCost({kind:"edit",prompt:"Change lighting",resolution:"1k"})).toBe(4);
    expect(toolCost({kind:"reframe",ratio:"9:16",resolution:"2k"})).toBe(6);
  });
  it("validates prompts and crop coordinates server side", () => {
    expect(ToolRequestSchema.safeParse({kind:"edit",prompt:"  ",resolution:"1k"}).success).toBe(false);
    expect(ToolRequestSchema.safeParse({kind:"crop",ratio:"1:1",x:-1,y:50}).success).toBe(false);
  });
  it("classifies legacy photos, uploads and derived outputs without a new table", () => {
    expect(photoCategory("own1|abc")).toBe("upload"); expect(photoCategory("scene1|abc")).toBe("scene");
    expect(photoCategory("photo-tool1|upscale|abc")).toBe("upscale"); expect(photoCategory("photo1|abc")).toBe("try-on");
  });
});
