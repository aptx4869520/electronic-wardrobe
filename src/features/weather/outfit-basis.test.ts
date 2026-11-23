import { describe, expect, it } from "vitest";
import { checkColors, checkWarmth, garmentClo, requiredClo, type BasisPiece } from "@/features/weather/outfit-basis";

const piece = (id: string, name: string, category: BasisPiece["category"], extra: Partial<BasisPiece> = {}): BasisPiece => ({ id, name, category, ...extra });

describe("how warm a piece is", () => {
  it("takes clo from the tables by kind and weight", () => {
    expect(garmentClo(piece("a", "Black tee", "tops", { subcategory: "short-sleeve" }))).toEqual({ clo: 0.09, source: "table" });
    expect(garmentClo(piece("b", "Cream turtleneck", "tops", { material: "merino" })).clo).toBe(0.37);
    expect(garmentClo(piece("c", "Long wool coat", "outerwear", { material: "wool" })).clo).toBe(0.6);
    expect(garmentClo(piece("d", "Light puffer", "outerwear")).clo).toBe(0.45);
    expect(garmentClo(piece("e", "Wide ink denim", "bottoms", { subcategory: "trousers", material: "denim" })).clo).toBe(0.25);
    expect(garmentClo(piece("f", "Black wide shorts", "bottoms", { subcategory: "shorts" })).clo).toBe(0.08);
    expect(garmentClo(piece("g", "Square-toe boots", "footwear", { subcategory: "ankle-boots" })).clo).toBe(0.08);
  });

  it("keeps the member's own value, and marks estimates", () => {
    expect(garmentClo(piece("h", "Odd coat", "outerwear", { clo: 0.9 }))).toEqual({ clo: 0.9, source: "member" });
    expect(garmentClo(piece("i", "Wool scarf", "accessories", { subcategory: "scarf" })).source).toBe("estimate");
  });
});

describe("how warm a day asks a look to be", () => {
  it("falls as it gets warmer and moves with how the member feels it", () => {
    expect(requiredClo(24)).toBe(0.57);
    expect(requiredClo(16)).toBe(1.01);
    expect(requiredClo(8)).toBe(1.45);
    expect(requiredClo(16, "cold")).toBe(1.16);
    expect(requiredClo(16, "warm")).toBe(0.86);
    expect(requiredClo(40)).toBe(0.3);
  });

  it("finds a cold-day look warm enough, with a coat that comes off for the afternoon", () => {
    const look = [
      piece("coat", "Long wool coat", "outerwear", { material: "wool" }),
      piece("knit", "Cream turtleneck", "tops", { material: "merino" }),
      piece("trousers", "Graphite pleated trousers", "bottoms", { subcategory: "trousers", material: "wool" }),
      piece("boots", "Square-toe boots", "footwear", { subcategory: "ankle-boots" }),
    ];
    const check = checkWarmth(look, { minC: 9, maxC: 17 });
    expect(check.total).toBe(1.37);
    expect(check.needAtLow).toBe(1.4);
    expect(check.swing).toBe(true);
    expect(check.removable).toEqual({ id: "coat", clo: 0.6, withoutIt: 0.77 });
    expect(check.verdict).toBe("right");
  });

  it("calls a tee and shorts too light for a cold morning", () => {
    const look = [piece("t", "Black tee", "tops", { subcategory: "short-sleeve" }), piece("s", "Shorts", "bottoms", { subcategory: "shorts" }), piece("x", "Sneakers", "footwear")];
    expect(checkWarmth(look, { minC: 12, maxC: 18 }).verdict).toBe("too-light");
  });
});

describe("how a look's colours go together", () => {
  it("names tonal, neutral, one-accent and contrasting looks", () => {
    expect(checkColors([{ color: "Black" }, { color: "Jet black" }]).strategy).toBe("tonal");
    expect(checkColors([{ color: "Black" }, { color: "White" }, { color: "Camel" }]).strategy).toBe("neutral");
    expect(checkColors([{ color: "Black" }, { color: "Grey" }, { color: "Acid green" }]).strategy).toBe("accent");
    expect(checkColors([{ color: "Navy" }, { color: "Red" }]).strategy).toBe("contrast");
  });

  it("counts the families against the three allowed", () => {
    expect(checkColors([{ color: "Black" }, { color: "White" }, { color: "Navy" }, { color: "Red" }]).withinThree).toBe(false);
  });
});
