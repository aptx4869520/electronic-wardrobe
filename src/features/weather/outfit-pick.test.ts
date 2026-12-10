import { describe, expect, it } from "vitest";
import { NO_PREFERENCES } from "@/features/preferences/outfit-preferences";
import { pickOutfits, type PickInput, type PickPiece, type PickedLook } from "@/features/weather/outfit-pick";

const p = (id: string, name: string, category: PickPiece["category"], extra: Partial<PickPiece> = {}): PickPiece => ({ id, name, category, ...extra });

const CLOSET: PickPiece[] = [
  p("coat", "Long wool coat", "outerwear", { color: "black", material: "wool" }),
  p("trench", "Camel trench", "outerwear", { color: "camel", material: "cotton" }),
  p("denimjk", "Denim jacket", "outerwear", { color: "mid blue", material: "denim", subcategory: "jacket" }),
  p("shirt", "Oversized poplin shirt", "tops", { color: "white", subcategory: "long-sleeve", styles: ["minimal"] }),
  p("tee", "Black tee", "tops", { color: "black", subcategory: "short-sleeve", styles: ["casual"] }),
  p("knit", "Cream turtleneck", "tops", { color: "cream", material: "merino", season: "winter" }),
  p("cami", "Silk camisole", "tops", { color: "champagne", material: "silk", subcategory: "sleeveless", season: "summer", styles: ["romantic"] }),
  p("trousers", "Graphite pleated trousers", "bottoms", { color: "graphite", material: "wool", subcategory: "trousers", styles: ["formal"] }),
  p("jeans", "Wide ink denim", "bottoms", { color: "ink blue", material: "denim", subcategory: "trousers", styles: ["casual"] }),
  p("shorts", "Black wide shorts", "bottoms", { color: "black", subcategory: "shorts", season: "summer" }),
  p("mini", "Leather mini skirt", "bottoms", { color: "black", subcategory: "mini-skirt" }),
  p("dress", "Linen shirt dress", "dresses", { color: "sage", material: "linen", subcategory: "short-sleeve", season: "summer" }),
  p("boots", "Square-toe boots", "footwear", { color: "black", material: "leather", subcategory: "ankle-boots" }),
  p("loafers", "Suede loafers", "footwear", { color: "tan", material: "suede", subcategory: "loafers" }),
  p("sneakers", "White canvas sneakers", "footwear", { color: "white", material: "canvas", subcategory: "sneakers" }),
  p("rain", "Rubber rain boots", "footwear", { color: "dark green", material: "rubber", subcategory: "knee-boots" }),
  p("scarf", "Wool scarf", "accessories", { color: "charcoal", material: "wool", subcategory: "scarf" }),
];

const base = (extra: Partial<PickInput> = {}): PickInput => ({
  pieces: CLOSET,
  day: { minC: 14, maxC: 20, rainChance: 10 },
  preferences: NO_PREFERENCES,
  occasion: "everyday",
  ...extra,
});

const byId = new Map(CLOSET.map((piece) => [piece.id, piece]));
const categories = (look: PickedLook) => look.pieceIds.map((id) => byId.get(id)?.category);
const looksOf = (input: PickInput) => {
  const result = pickOutfits(input);
  if (result.status !== "ready") throw new Error("no looks");
  return result.looks;
};

describe("the free weather outfit", () => {
  it("gives three complete, different looks with shoes", () => {
    const looks = looksOf(base());
    expect(looks).toHaveLength(3);
    for (const look of looks) {
      const kinds = categories(look);
      expect(kinds.includes("dresses") || (kinds.includes("tops") && kinds.includes("bottoms"))).toBe(true);
      expect(kinds).toContain("footwear");
    }
    expect(new Set(looks.map((look) => look.pieceIds.join())).size).toBe(3);
  });

  it("adds outerwear below 17 °C and a scarf below 12 °C", () => {
    for (const look of looksOf(base({ day: { minC: 9, maxC: 14, rainChance: 0 } }))) {
      expect(categories(look)).toContain("outerwear");
      expect(look.pieceIds).toContain("scarf");
    }
  });

  it("keeps suede and canvas off wet days", () => {
    for (const look of looksOf(base({ day: { minC: 18, maxC: 23, rainChance: 80 } }))) {
      expect(look.pieceIds).not.toContain("loafers");
      expect(look.pieceIds).not.toContain("sneakers");
    }
  });

  it("leaves out what was worn in the last three days", () => {
    const recentlyWorn = new Set(["shirt", "jeans", "boots"]);
    for (const look of looksOf(base({ recentlyWorn }))) {
      for (const id of recentlyWorn) expect(look.pieceIds).not.toContain(id);
    }
  });

  it("dresses light on a hot day and warm on a cold one", () => {
    const hot = looksOf(base({ day: { minC: 27, maxC: 33, rainChance: 10 } }));
    expect(hot[0].pieceIds).not.toContain("coat");
    expect(hot[0].pieceIds).not.toContain("knit");
    expect(hot[0].warmth.verdict).not.toBe("too-warm");
    const cold = looksOf(base({ day: { minC: 8, maxC: 12, rainChance: 0 } }));
    expect(cold[0].pieceIds).toContain("coat");
  });

  it("dresses for how it feels, not for the air alone (ADR 0112)", () => {
    // Penghu on 2026-12-11: 21–23 °C in the air, 16–19 °C on the skin.
    const windy = looksOf(base({ day: { minC: 21, maxC: 23, rainChance: 10, feelsMinC: 16, feelsMaxC: 19 } }));
    for (const look of windy) {
      expect(categories(look)).toContain("outerwear");
      expect(look.warmth.swing).toBe(false);
    }
    // The same as a day whose air is that cold and that range.
    expect(windy[0].warmth.needAtLow).toBe(looksOf(base({ day: { minC: 16, maxC: 23, rainChance: 10 } }))[0].warmth.needAtLow);
  });

  it("counts a day as wet from the chance its forecast asks for", () => {
    const suedeOrCanvas = (extra: object) => looksOf(base({ day: { minC: 20, maxC: 24, rainChance: 40, ...extra } })).some((look) => look.pieceIds.includes("loafers") || look.pieceIds.includes("sneakers"));
    expect(suedeOrCanvas({ rainFrom: 40 })).toBe(false);
    expect(suedeOrCanvas({})).toBe(true);
  });

  it("names the layer that comes off on a day that swings", () => {
    const [look] = looksOf(base({ day: { minC: 13, maxC: 24, rainChance: 0 } }));
    expect(look.notes.some((note) => note.kind === "layer-off")).toBe(true);
  });

  it("keeps a short skirt off the scooter", () => {
    const looks = looksOf(base({ day: { minC: 22, maxC: 28, rainChance: 0 }, preferences: { ...NO_PREFERENCES, commute: "scooter" } }));
    for (const look of looks) expect(look.pieceIds).not.toContain("mini");
  });

  it("leans to the occasion's styles", () => {
    const [work] = looksOf(base({ occasion: "work", day: { minC: 18, maxC: 24, rainChance: 0 } }));
    expect(work.pieceIds).toContain("trousers");
    expect(work.notes.some((note) => note.kind === "occasion")).toBe(true);
  });

  it("brings forward a piece not worn for a while when the member rotates", () => {
    const wear = new Map([
      ["shirt", { wears: 20, lastWorn: "2026-11-19" }],
      ["tee", { wears: 1, lastWorn: "2026-09-01" }],
    ]);
    const day = { minC: 22, maxC: 27, rainChance: 0 };
    const rotate = looksOf(base({ day, wear, today: "2026-11-23", preferences: { ...NO_PREFERENCES, rotation: "rotate" } }));
    const favourites = looksOf(base({ day, wear, today: "2026-11-23", preferences: { ...NO_PREFERENCES, rotation: "favourites" } }));
    expect(rotate[0].pieceIds).toContain("tee");
    expect(favourites[0].pieceIds).toContain("shirt");
  });

  it("gives three new looks when asked for another three", () => {
    const first = looksOf(base());
    const next = looksOf(base({ skip: first.map((look) => look.pieceIds.join(",")) }));
    const seen = new Set(first.map((look) => [...look.pieceIds].sort().join()));
    for (const look of next) expect(seen.has([...look.pieceIds].sort().join())).toBe(false);
  });

  it("says so when the closet cannot make a look", () => {
    expect(pickOutfits(base({ pieces: [byId.get("coat")!, byId.get("boots")!] })).status).toBe("not-enough");
  });

  it("still dresses a small closet, noting what it could not keep", () => {
    const small = [byId.get("tee")!, byId.get("jeans")!];
    const looks = looksOf(base({ pieces: small, day: { minC: 10, maxC: 15, rainChance: 0 } }));
    expect(looks).toHaveLength(1);
    expect(looks[0].notes.map((note) => note.kind)).toEqual(expect.arrayContaining(["no-shoes", "no-outerwear", "too-light"]));
  });
});

describe("three more", () => {
  it("ends when the good looks are seen instead of offering poor ones", () => {
    const small = ["shirt", "trousers", "boots", "coat"].map((id) => byId.get(id)!);
    const day = { minC: 24, maxC: 27, rainChance: 10 };
    const first = looksOf(base({ pieces: small, day }));
    expect(first.every((look) => !look.pieceIds.includes("coat"))).toBe(true);
    const next = pickOutfits(base({ pieces: small, day, skip: first.map((look) => look.pieceIds.join(",")) }));
    expect(next.status === "ready" && next.looks).toEqual([]);
  });
});
