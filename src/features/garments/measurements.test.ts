import { describe, expect, it } from "vitest";

import { hasRequiredSizes, layeringKindOf, parseMeasurements } from "@/features/garments/measurements";

describe("a piece's flat sizes (ADR 0052)", () => {
  it("lays tops, outerwear and trousers on by code, everything else by the image models", () => {
    expect(layeringKindOf("tops", null)).toBe("top");
    expect(layeringKindOf("outerwear", "sleeveless")).toBe("sleeveless");
    expect(layeringKindOf("bottoms", "trousers")).toBe("trousers");
    expect(layeringKindOf("bottoms", "skirt")).toBeNull();
    expect(layeringKindOf("bottoms", null)).toBeNull();
    expect(layeringKindOf("dresses", null)).toBeNull();
  });

  it("keeps typed sizes as numbers and drops empty ones", () => {
    expect(parseMeasurements("top", { shoulder: "48", length: " 88.5 ", sleeve: "" })).toEqual({ measurements: { shoulder: 48, length: 88.5 } });
    expect(parseMeasurements("top", { shoulder: "", length: "" })).toEqual({ measurements: null });
    expect(parseMeasurements("trousers", null)).toEqual({ measurements: null });
    expect(parseMeasurements("top", { chest: "56.3" })).toEqual({ measurements: { chest: 56.3 } });
  });

  it("refuses a size of another kind, out of range, not a number, or finer than a millimetre", () => {
    expect(parseMeasurements("trousers", { shoulder: 48 })).toHaveProperty("error");
    expect(parseMeasurements("sleeveless", { sleeve: 60 })).toHaveProperty("error");
    expect(parseMeasurements("top", { shoulder: 300 })).toHaveProperty("error");
    expect(parseMeasurements("top", { length: "long" })).toHaveProperty("error");
    expect(parseMeasurements("top", { length: 88.25 })).toHaveProperty("error");
    expect(parseMeasurements("top", [48])).toHaveProperty("error");
  });

  it("needs a width and a length; trousers may give rise and inseam for the length", () => {
    expect(hasRequiredSizes("top", { shoulder: 48, length: 88.5 })).toBe(true);
    expect(hasRequiredSizes("top", { shoulder: 48, sleeve: 66 })).toBe(false);
    expect(hasRequiredSizes("trousers", { waist: 92, total: 103 })).toBe(true);
    expect(hasRequiredSizes("trousers", { waist: 92, rise: 31, inseam: 72 })).toBe(true);
    expect(hasRequiredSizes("trousers", { waist: 92, rise: 31 })).toBe(false);
    expect(hasRequiredSizes("trousers", null)).toBe(false);
  });
});
