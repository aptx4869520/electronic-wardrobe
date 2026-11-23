import { describe, expect, it } from "vitest";
import { isFull, limitOf, priceFor } from "@/features/credits/pricing";

describe("what each tier keeps (ADR 0102)", () => {
  it("lets a free member keep 100 pieces, 3 packing lists and 20 wishes", () => {
    expect(isFull("free", "pieces", 99)).toBe(false);
    expect(isFull("free", "pieces", 100)).toBe(true);
    expect(isFull("free", "packingLists", 3)).toBe(true);
    expect(isFull("free", "wishes", 19)).toBe(false);
  });

  it("gives Standard 300 pieces, and Plus and Pro no limit", () => {
    expect(limitOf("standard", "pieces")).toBe(300);
    expect(isFull("standard", "pieces", 300)).toBe(true);
    expect(isFull("plus", "pieces", 100_000)).toBe(false);
    expect(isFull("pro", "wishes", 100_000)).toBe(false);
  });

  it("keeps one body for everyone but Pro, which keeps five (ADR 0103)", () => {
    expect(isFull("plus", "bodies", 1)).toBe(true);
    expect(isFull("free", "bodies", 0)).toBe(false);
    expect(isFull("pro", "bodies", 4)).toBe(false);
    expect(isFull("pro", "bodies", 5)).toBe(true);
  });
});

describe("the first-month offer (ADR 0102)", () => {
  it("prices only the Standard month at NT$99, and only before a first pass", () => {
    expect(priceFor("monthly", true)).toBe(99);
    expect(priceFor("monthly", false)).toBe(199);
    expect(priceFor("yearly", true)).toBe(1990);
    expect(priceFor("plus_monthly", true)).toBe(399);
    expect(priceFor("pack50", true)).toBe(350);
  });
});
