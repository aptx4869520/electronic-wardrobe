import { describe,it,expect } from "vitest";
import { assetKind,assetSection,SceneId } from "./types";
describe("private reusable media roles",()=>{
 it("separates models/scenes/face/garments without reclassifying ordinary photos",()=>{expect(assetKind("photo-tool1|model-create|null|hash")).toBe("model");expect(assetKind("photo-tool1|model-swap|source|hash")).toBe("photo");expect(assetSection("library1|scene|hash")).toBe("scenes");expect(assetSection("library1|face|hash")).toBe("references");expect(assetSection("library1|garment|hash")).toBe("references");expect(assetSection("own1|hash")).toBeNull();});
 it("accepts only known studios or stable image IDs, never URLs or storage paths",()=>{for(const id of ["studio:bright","studio:charcoal","tryon_00000000-0000-4000-8000-000000000001"])expect(SceneId.safeParse(id).success).toBe(true);for(const id of ["https://private.example/bg.jpg","studio:unknown","workspaces/other/photo.jpg"])expect(SceneId.safeParse(id).success).toBe(false);});
});
