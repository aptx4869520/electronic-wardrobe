import { describe, expect, it } from "vitest";
import { formatLocal, formatNtd, localCurrencyFor } from "@/features/payments/local-prices";

describe("prices in the visitor's currency", () => {
  it("shows NT$ alone in Taiwan, for an unknown place and for a bad code", () => {
    expect(localCurrencyFor("TW")).toBeNull();
    expect(localCurrencyFor(null)).toBeNull();
    expect(localCurrencyFor("")).toBeNull();
    expect(localCurrencyFor("taiwan")).toBeNull();
  });

  it("picks the country's currency, the euro for the euro area, and US dollars for one not listed", () => {
    expect(localCurrencyFor("jp")?.code).toBe("JPY");
    expect(localCurrencyFor("DE")?.code).toBe("EUR");
    expect(localCurrencyFor("FR")?.code).toBe("EUR");
    expect(localCurrencyFor("BR")?.code).toBe("USD");
  });

  it("writes an approximation, with whole units where prices have no cents", () => {
    expect(formatLocal(199, { code: "USD", rate: 0.03032 })).toBe("≈ $6.03");
    expect(formatLocal(350, { code: "JPY", rate: 4.841208 })).toBe("≈ ¥1,694");
    expect(formatLocal(2200, { code: "KRW", rate: 40.49657 })).toBe("≈ ₩89,092");
    expect(formatNtd(1990)).toBe("NT$1,990");
    expect(formatNtd(5.5)).toBe("NT$5.5");
  });
});
