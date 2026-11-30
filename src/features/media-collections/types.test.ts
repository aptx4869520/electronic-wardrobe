import { describe,it,expect } from "vitest";
import { CollectionName,CollectionId,collectionHref } from "./types";
describe("collection inputs and navigation",()=>{
 it("trims names and rejects empty/oversized names",()=>{expect(CollectionName.parse("  旅行  ")).toBe("旅行");expect(CollectionName.safeParse(" ").success).toBe(false);expect(CollectionName.safeParse("字".repeat(61)).success).toBe(false);});
 it("keeps shared collection identity across filters",()=>{const id="collection_12345678-1234-1234-1234-123456789abc";expect(CollectionId.safeParse(id).success).toBe(true);expect(collectionHref("photos",id)).toContain(`collection=${id}`);expect(collectionHref("videos",id)).toContain(`collection=${id}`);expect(CollectionId.safeParse("../other").success).toBe(false);});
});
