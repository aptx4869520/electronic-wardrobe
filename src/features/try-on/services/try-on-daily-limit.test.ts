import { describe, expect, it } from "vitest";
import { dailyLimitFor, tryOnDailyLimit } from "@/features/try-on/services/try-on-service";

describe("tryOnDailyLimit", () => {
  it("is 3 unless set", () => {
    expect(tryOnDailyLimit({})).toBe(3);
  });

  it("is off with 'off' and a whole number otherwise", () => {
    expect(tryOnDailyLimit({ TRY_ON_DAILY_LIMIT: "off" })).toBeNull();
    expect(tryOnDailyLimit({ TRY_ON_DAILY_LIMIT: " OFF " })).toBeNull();
    expect(tryOnDailyLimit({ TRY_ON_DAILY_LIMIT: "12" })).toBe(12);
  });

  it("keeps 3 for anything it cannot read, so a typo never removes the limit", () => {
    for (const value of ["", "0", "-3", "2.5", "unlimited", "none"]) {
      expect(tryOnDailyLimit({ TRY_ON_DAILY_LIMIT: value })).toBe(3);
    }
  });
});

describe("dailyLimitFor", () => {
  const environment = { TRY_ON_UNLIMITED_EMAILS: " owner@example.com, Second@Example.com " };

  it("lifts the limit for a listed address Firebase has verified, in any case", () => {
    expect(dailyLimitFor({ email: "owner@example.com", emailVerified: true }, environment)).toBeNull();
    expect(dailyLimitFor({ email: "SECOND@example.com", emailVerified: true }, environment)).toBeNull();
  });

  it("keeps the limit for an unverified address, even a listed one", () => {
    expect(dailyLimitFor({ email: "owner@example.com", emailVerified: false }, environment)).toBe(3);
    expect(dailyLimitFor({ email: "owner@example.com" }, environment)).toBe(3);
  });

  it("keeps the limit for everyone else, and when nobody is listed", () => {
    expect(dailyLimitFor({ email: "someone@example.com", emailVerified: true }, environment)).toBe(3);
    expect(dailyLimitFor({ email: null, emailVerified: true }, environment)).toBe(3);
    expect(dailyLimitFor({ email: "owner@example.com", emailVerified: true }, {})).toBe(3);
    expect(dailyLimitFor({ email: "owner@example.com", emailVerified: true }, { TRY_ON_DAILY_LIMIT: "5" })).toBe(5);
  });
});
