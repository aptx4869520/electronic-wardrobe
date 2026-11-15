import { describe, expect, it } from "vitest";
import { normalizeStyle, styleLabel } from "@/features/garments/constants";

describe("normalizeStyle", () => {
  it("turns a listed style, by key or label in any case, into its key", () => {
    expect(normalizeStyle("minimal")).toBe("minimal");
    expect(normalizeStyle("  Avant-Garde ")).toBe("avant-garde");
  });

  it("keeps the member's own words, trimmed, and refuses empty or long ones", () => {
    expect(normalizeStyle("  Y2K   street ")).toBe("Y2K street");
    expect(normalizeStyle("   ")).toBeNull();
    expect(normalizeStyle("x".repeat(31))).toBeNull();
  });
});

describe("styleLabel", () => {
  it("reads a key as its label and an own word as written", () => {
    expect(styleLabel("avant-garde")).toBe("Avant-garde");
    expect(styleLabel("Y2K")).toBe("Y2K");
  });
});

describe("normalizeBrand and normalizeColor", () => {
  it("write a listed one as the list does, whatever the case or spacing", async () => {
    const { normalizeBrand, normalizeColor } = await import("@/features/garments/constants");
    expect(normalizeBrand("h & m")).toBe("H&M");
    expect(normalizeBrand("zara")).toBe("ZARA");
    expect(normalizeBrand("levis")).toBe("Levi's");
    expect(normalizeColor("light  BLUE")).toBe("Light blue");
    expect(normalizeColor("off white")).toBe("Off-white");
  });

  it("keep other words as typed, trimmed, and refuse empty ones", async () => {
    const { normalizeBrand, normalizeColor } = await import("@/features/garments/constants");
    expect(normalizeBrand("  Our Legacy ")).toBe("Our Legacy");
    expect(normalizeColor("Ink blue")).toBe("Ink blue");
    expect(normalizeBrand("   ")).toBeNull();
  });
});

describe("ownBrands", () => {
  it("offers each written-in brand once, A–Z, without the listed ones", async () => {
    const { ownBrands } = await import("@/features/garments/constants");
    expect(ownBrands(["Yohji Yamamoto", "zara", null, "our legacy", "Yohji  Yamamoto", undefined, "  ", "Auralee", "h & m"]))
      .toEqual(["Auralee", "our legacy", "Yohji Yamamoto"]);
    expect(ownBrands([])).toEqual([]);
  });
});
