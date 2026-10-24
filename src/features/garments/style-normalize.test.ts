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
