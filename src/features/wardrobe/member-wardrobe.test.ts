import { describe, expect, it } from "vitest";
import type { CurrentMemberGarment } from "@/features/garments/repositories/current-member-garment-repository";
import type { CurrentMemberOutfit } from "@/features/outfits/repositories/current-member-outfit-repository";
import {
  GARMENT_IMAGE_PLACEHOLDER,
  loadMemberWardrobe,
  MEMBER_WARDROBE_MAX_ITEMS,
} from "@/features/wardrobe/member-wardrobe";

function garment(id: string, overrides: Partial<CurrentMemberGarment> = {}): CurrentMemberGarment {
  return {
    id,
    name: `Piece ${id}`,
    brand: null,
    category: "tops",
    subcategory: null,
    color: null,
    material: null,
    size: null,
    season: null,
    collection: null,
    styleNumber: null,
    notes: null,
    primaryMediaId: null,
    hiddenFromFriends: false,
    isSample: false,
    archive: null,
    purchasePrice: null,
    purchasedOn: null,
    styles: [],
    measurements: null,
    createdAt: "2026-10-15T00:00:00.000Z",
    updatedAt: "2026-10-15T00:00:00.000Z",
    ...overrides,
  };
}

function outfit(id: string, garmentIds: string[]): CurrentMemberOutfit {
  return {
    id,
    name: `Look ${id}`,
    garmentIds,
    createdAt: "2026-10-15T00:00:00.000Z",
    updatedAt: "2026-10-15T00:00:00.000Z",
  };
}

// A fake repository that serves `items` in pages of the requested size.
function paged<Item>(items: Item[]) {
  const calls: { limit: number; after?: string }[] = [];
  return {
    calls,
    async listPage(options: { limit?: number; after?: string } = {}) {
      const limit = options.limit ?? 24;
      calls.push({ limit, after: options.after });
      const start = options.after ? Number(options.after) : 0;
      const end = start + limit;
      return { items: items.slice(start, end), nextCursor: end < items.length ? String(end) : null };
    },
  };
}

describe("loadMemberWardrobe", () => {
  it("maps database records to the UI shape with a placeholder image and no nulls", async () => {
    const wardrobe = await loadMemberWardrobe({
      ownerId: "wsp_1",
      garments: paged([garment("g1", { brand: "Form", season: "winter" })]),
      outfits: paged<CurrentMemberOutfit>([]),
    });

    expect(wardrobe.garments).toEqual([{
      id: "g1",
      ownerId: "wsp_1",
      name: "Piece g1",
      brand: "Form",
      category: "tops",
      color: undefined,
      material: undefined,
      size: undefined,
      season: "winter",
      notes: undefined,
      imageUrl: GARMENT_IMAGE_PLACEHOLDER,
      hiddenFromFriends: false,
      isSample: false,
      styles: [],
      backImageUrl: undefined,
      createdAt: "2026-10-15T00:00:00.000Z",
      updatedAt: "2026-10-15T00:00:00.000Z",
    }]);
  });

  it("uses resolved front and back images when they exist", async () => {
    const wardrobe = await loadMemberWardrobe({
      ownerId: "wsp_1",
      garments: paged([garment("g1"), garment("g2")]),
      outfits: paged<CurrentMemberOutfit>([]),
      resolveImages: async () => new Map([["g1", { front: "https://cdn/f.webp", back: "https://cdn/b.webp" }]]),
    });

    expect(wardrobe.garments.map((item) => [item.imageUrl, item.backImageUrl])).toEqual([
      ["https://cdn/f.webp", "https://cdn/b.webp"],
      [GARMENT_IMAGE_PLACEHOLDER, undefined],
    ]);
  });

  it("follows cursors across pages and stops at the wardrobe cap", async () => {
    const many = Array.from({ length: MEMBER_WARDROBE_MAX_ITEMS + 50 }, (_, index) => garment(`g${index}`));
    const garments = paged(many);
    const wardrobe = await loadMemberWardrobe({
      ownerId: "wsp_1",
      garments,
      outfits: paged<CurrentMemberOutfit>([]),
    });

    expect(wardrobe.garments).toHaveLength(MEMBER_WARDROBE_MAX_ITEMS);
    expect(garments.calls.map((call) => call.after)).toEqual([undefined, "100", "200", "300", "400"]);
  });

  it("drops garments a look references but the loaded wardrobe does not contain", async () => {
    const wardrobe = await loadMemberWardrobe({
      ownerId: "wsp_1",
      garments: paged([garment("g1")]),
      outfits: paged([outfit("o1", ["g1", "g-missing"])]),
    });

    expect(wardrobe.outfits[0]?.garmentIds).toEqual(["g1"]);
  });
});
