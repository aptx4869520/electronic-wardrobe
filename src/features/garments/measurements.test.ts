import { describe, expect, it } from "vitest";

import { keepsSize, noKindLabel, normalizeSize, sizeChoicesFor, sizeLabel, subcategoryLabel } from "@/features/garments/constants";
import { hasRequiredSizes, layeringKindOf, parseMeasurements, sizeKindOf, sizesSummary, drawingCutOf } from "@/features/garments/measurements";
import { en, zhTW } from "@/i18n/messages/parts/closet";

const words = en.sizes;

describe("a piece's flat sizes (ADR 0052)", () => {
  it("lays tops, outerwear, trousers and skirts on by code, everything else by the image models", () => {
    expect(layeringKindOf("tops", null)).toBe("top");
    expect(layeringKindOf("outerwear", "sleeveless")).toBe("sleeveless");
    expect(layeringKindOf("bottoms", "trousers")).toBe("trousers");
    expect(layeringKindOf("bottoms", "mini-skirt")).toBe("skirt");
    expect(layeringKindOf("bottoms", "maxi-skirt")).toBe("skirt");
    expect(layeringKindOf("bottoms", "skirt")).toBeNull();
    expect(layeringKindOf("bottoms", "shorts")).toBeNull();
    expect(layeringKindOf("bottoms", null)).toBeNull();
    expect(layeringKindOf("dresses", null)).toBeNull();
  });

  it("keeps a dress's shoulder, chest and length, while the image models still lay it on", () => {
    expect(sizeKindOf("dresses", null)).toBe("dress");
    expect(sizeKindOf("dresses", "long-sleeve")).toBe("dress");
    expect(sizeKindOf("dresses", "sleeveless")).toBe("sleeveless-dress");
    expect(parseMeasurements("dress", { sleeve: "58" }, words)).toEqual({ measurements: { sleeve: 58 } });
    expect(parseMeasurements("sleeveless-dress", { sleeve: "58" }, words)).toHaveProperty("error");
    expect(drawingCutOf("maxi-skirt")).toBe("maxi-skirt");
    expect(drawingCutOf("long-sleeve")).toBe("long-sleeve");
    expect(layeringKindOf("dresses", null)).toBeNull();
    expect(sizeKindOf("tops", "sleeveless")).toBe("sleeveless");
    expect(sizeKindOf("bottoms", "shorts")).toBe("shorts");
    expect(layeringKindOf("bottoms", "shorts")).toBeNull();
    expect(sizeKindOf("bottoms", null)).toBeNull();
    expect(hasRequiredSizes("shorts", { waist: 80, rise: 28, inseam: 14 })).toBe(true);
    expect(parseMeasurements("shorts", { shoulder: 40 }, words)).toHaveProperty("error");
    expect(parseMeasurements("dress", { shoulder: "38", chest: "45", length: "112" }, words)).toEqual({ measurements: { shoulder: 38, chest: 45, length: 112 } });
    expect(parseMeasurements("dress", { waist: 70 }, words)).toHaveProperty("error");
    expect(hasRequiredSizes("dress", { shoulder: 38, length: 112 })).toBe(true);
    expect(sizesSummary("dress", { shoulder: 38, chest: 45, length: 112 }, words)).toBe("C 45 Sh 38 L 112");
  });

  it("tidies the size on a tag: listed spellings, F for one size, EU for a shoe's number (ADR 0091)", () => {
    expect(normalizeSize(" m ", "tops")).toBe("M");
    expect(normalizeSize("xl", "outerwear")).toBe("XL");
    expect(normalizeSize("One size", "accessories")).toBe("F");
    expect(normalizeSize("os", "tops")).toBe("F");
    expect(normalizeSize("38.5", "footwear")).toBe("EU 38.5");
    expect(normalizeSize("eu 38", "footwear")).toBe("EU 38");
    expect(normalizeSize("36", "bottoms")).toBe("36");
    expect(normalizeSize("UK 6", "footwear")).toBe("UK 6");
    expect(normalizeSize("", "tops")).toBeNull();
    expect(normalizeSize("x".repeat(21), "tops")).toBeNull();
    expect(sizeChoicesFor("footwear")[0]).toBe("EU 34");
    expect(sizeChoicesFor("tops")).toContain("F");
    expect(sizeChoicesFor("tops").slice(-9)).toEqual(["36", "38", "40", "42", "44", "46", "48", "50", "F"]);
    expect(normalizeSize(" 42 ", "bottoms")).toBe("42");
    expect(sizeLabel("F")).toBe("F / OS");
    expect(keepsSize("bags")).toBe(false);
  });

  it("names a sleeveless piece for its category: a tank top or a vest", () => {
    expect(subcategoryLabel("tops", "sleeveless")).toBe("Tank top");
    expect(subcategoryLabel("outerwear", "sleeveless")).toBe("Vest");
    expect(subcategoryLabel("outerwear", "blazer")).toBe("Blazer");
    expect(subcategoryLabel("tops", "short-sleeve")).toBe("Short sleeve");
    expect(subcategoryLabel("dresses", "sleeveless")).toBe("Sleeveless");
    expect(subcategoryLabel("bottoms", "midi-skirt")).toBe("Midi skirt");
    expect(noKindLabel("outerwear")).toBe("Coat");
    expect(noKindLabel("tops")).toBeNull();
  });

  it("lays blazers, jackets and short or long sleeves on as tops, drawn by their kind (ADR 0088)", () => {
    expect(layeringKindOf("outerwear", "blazer")).toBe("top");
    expect(layeringKindOf("outerwear", "jacket")).toBe("top");
    expect(layeringKindOf("tops", "short-sleeve")).toBe("top");
    expect(drawingCutOf("blazer")).toBe("blazer");
    expect(drawingCutOf("short-sleeve")).toBe("short-sleeve");
    expect(drawingCutOf(null)).toBeNull();
  });

  it("keeps typed sizes as numbers and drops empty ones", () => {
    expect(parseMeasurements("top", { shoulder: "48", length: " 88.5 ", sleeve: "" }, words)).toEqual({ measurements: { shoulder: 48, length: 88.5 } });
    expect(parseMeasurements("top", { shoulder: "", length: "" }, words)).toEqual({ measurements: null });
    expect(parseMeasurements("trousers", null, words)).toEqual({ measurements: null });
    expect(parseMeasurements("top", { chest: "56.3" }, words)).toEqual({ measurements: { chest: 56.3 } });
  });

  it("refuses a size of another kind, out of range, not a number, or finer than a millimetre", () => {
    expect(parseMeasurements("trousers", { shoulder: 48 }, words)).toHaveProperty("error");
    expect(parseMeasurements("sleeveless", { sleeve: 60 }, words)).toHaveProperty("error");
    expect(parseMeasurements("top", { shoulder: 300 }, words)).toHaveProperty("error");
    expect(parseMeasurements("top", { length: "long" }, words)).toHaveProperty("error");
    expect(parseMeasurements("top", { length: 88.25 }, words)).toHaveProperty("error");
    expect(parseMeasurements("top", [48], words)).toHaveProperty("error");
  });

  it("needs a width and a length; trousers may give rise and inseam for the length", () => {
    expect(hasRequiredSizes("top", { shoulder: 48, length: 88.5 })).toBe(true);
    expect(hasRequiredSizes("top", { shoulder: 48, sleeve: 66 })).toBe(false);
    expect(hasRequiredSizes("trousers", { waist: 92, total: 103 })).toBe(true);
    expect(hasRequiredSizes("trousers", { waist: 92, rise: 31, inseam: 72 })).toBe(true);
    expect(hasRequiredSizes("trousers", { waist: 92, rise: 31 })).toBe(false);
    expect(hasRequiredSizes("trousers", null)).toBe(false);
  });
  it("shows compact top and sleeveless sizes while retaining full names and units", () => {
    expect(sizesSummary("top", { shoulder: 49, length: 141, sleeve: 66 }, words)).toBe("Sh 49 Sl 66 L 141");
    expect(sizesSummary("top", { shoulder: 49, length: 141, sleeve: 66, chest: 52 }, words)).toBe("C 52 Sh 49 Sl 66 L 141");
    expect(sizesSummary("sleeveless", { shoulder: 42, length: 70, chest: 52.5, sleeve: 66 }, words)).toBe("C 52.5 Sh 42 L 70");
    expect(sizesSummary("top", { shoulder: 49, length: 141, sleeve: 66 }, words, "full")).toBe("Shoulder 49 · Sleeve 66 · Length 141 cm");
    expect(sizesSummary("top", { shoulder: 49, length: 141 }, zhTW.sizes, "full")).toBe("肩寬 49 · 衣長 141 公分");
    expect(sizesSummary("top", { shoulder: 49, length: 141 }, zhTW.sizes)).toBe("肩 49 長 141");
    expect(parseMeasurements("top", { shoulder: 300 }, zhTW.sizes)).toEqual({ error: "肩寬要在 20 到 90 公分之間" });
  });

  it("covers every trousers measurement and omits missing or unrelated sizes", () => {
    expect(sizesSummary("trousers", { waist: 80, total: 105, rise: 30, inseam: 75, hem: 22, thigh: 32, shoulder: 49 }, words)).toBe("W 80 R 30 T 32 I 75 H 22 L 105");
    expect(sizesSummary("trousers", { waist: 80, inseam: 75.5 }, words)).toBe("W 80 I 75.5");
    expect(sizesSummary("top", undefined, words)).toBe("");
    expect(sizesSummary("trousers", {}, words)).toBe("");
  });

});
