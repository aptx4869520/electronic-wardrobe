import { describe, expect, it } from "vitest";
import { paymentReceipt } from "@/features/payments/payment-receipt";

const PAID = { workspaceId: "w", merchantTradeNo: "EWABC123", amountNtd: 900, points: null, paidAt: new Date("2026-11-19T04:00:00Z"), planUntil: null };

describe("payment receipt", () => {
  it("names a pack, its price, the day in Taiwan and the order, with a link to the points", () => {
    const receipt = paymentReceipt({ ...PAID, product: "pack150" }, { siteUrl: "https://wardrobe.test", test: false });
    expect(receipt.subject).toBe("Payment received: 150 points");
    for (const part of ["150 points", "NT$900", "19 November 2026", "EWABC123", "https://wardrobe.test/plans", "never expire"]) {
      expect(receipt.text).toContain(part);
      expect(receipt.html).toContain(part);
    }
  });

  it("names the points the order was made with, such as a VIP's (ADR 0110)", () => {
    expect(paymentReceipt({ ...PAID, product: "pack150", points: 305 }, { siteUrl: null, test: false }).subject).toBe("Payment received: 305 points");
  });

  it("gives a plan's end, says it does not renew, and marks a test payment", () => {
    const receipt = paymentReceipt(
      { ...PAID, product: "monthly", amountNtd: 199, planUntil: new Date("2026-12-19T04:00:00Z") },
      { siteUrl: null, test: true },
    );
    expect(receipt.subject).toBe("[Test] Payment received: Standard pass · a month");
    expect(receipt.text).toContain("Plan points until: 19 December 2026");
    expect(receipt.text).toContain("does not renew");
    expect(receipt.text).toContain("no card was charged");
    expect(receipt.text).not.toContain("See your points");
  });
});
