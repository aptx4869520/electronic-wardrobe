import { describe, expect, it } from "vitest";
import { tryOnDailyLimit } from "@/features/try-on/services/try-on-service";

describe("tryOnDailyLimit", () => {
  it("is 6 unless set", () => {
    expect(tryOnDailyLimit({})).toBe(6);
  });

  it("is off with 'off' and a whole number otherwise", () => {
    expect(tryOnDailyLimit({ TRY_ON_DAILY_LIMIT: "off" })).toBeNull();
    expect(tryOnDailyLimit({ TRY_ON_DAILY_LIMIT: " OFF " })).toBeNull();
    expect(tryOnDailyLimit({ TRY_ON_DAILY_LIMIT: "12" })).toBe(12);
  });

  it("keeps 6 for anything it cannot read, so a typo never removes the limit", () => {
    for (const value of ["", "0", "-3", "2.5", "unlimited", "none"]) {
      expect(tryOnDailyLimit({ TRY_ON_DAILY_LIMIT: value })).toBe(6);
    }
  });
});
