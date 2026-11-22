import { describe, expect, it } from "vitest";
import { currencySymbol, formatMoney, isPriceCurrency } from "@/features/preferences/money";

describe("prices in the member's currency", () => {
  it("keeps NT$ for New Taiwan dollars and whole units for all", () => {
    expect(formatMoney(6000)).toBe("NT$6,000");
    expect(formatMoney(6000, "TWD")).toBe("NT$6,000");
    expect(formatMoney(120, "USD")).toBe("US$120");
    expect(formatMoney(29.6, "USD")).toBe("US$30");
    expect(formatMoney(12000, "JPY")).toBe("JP¥12,000");
  });

  it("names the symbol for a price field", () => {
    expect(currencySymbol("TWD")).toBe("NT$");
    expect(currencySymbol("USD")).toBe("US$");
  });

  it("accepts only the listed currencies", () => {
    expect(isPriceCurrency("USD")).toBe(true);
    expect(isPriceCurrency("XYZ")).toBe(false);
    expect(isPriceCurrency(null)).toBe(false);
  });
});
