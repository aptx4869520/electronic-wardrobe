import { describe, expect, it } from "vitest";
import { limitsFor, tryOnDailyLimit, tryOnSiteDailyLimit } from "@/features/try-on/services/try-on-service";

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

describe("tryOnSiteDailyLimit", () => {
  it("is 40 for the whole site unless set, with the same rules as the member's", () => {
    expect(tryOnSiteDailyLimit({})).toBe(40);
    expect(tryOnSiteDailyLimit({ TRY_ON_SITE_DAILY_LIMIT: "60" })).toBe(60);
    expect(tryOnSiteDailyLimit({ TRY_ON_SITE_DAILY_LIMIT: "off" })).toBeNull();
    expect(tryOnSiteDailyLimit({ TRY_ON_SITE_DAILY_LIMIT: "lots" })).toBe(40);
  });
});

describe("limitsFor", () => {
  const environment = { TRY_ON_UNLIMITED_EMAILS: " owner@example.com, Second@Example.com " };
  const limited = { daily: 3, site: 40 };

  it("lifts both limits for a listed address Firebase has verified, in any case", () => {
    expect(limitsFor({ email: "owner@example.com", emailVerified: true }, environment)).toEqual({ daily: null, site: null });
    expect(limitsFor({ email: "SECOND@example.com", emailVerified: true }, environment)).toEqual({ daily: null, site: null });
  });

  it("keeps the limits for an unverified address, even a listed one", () => {
    expect(limitsFor({ email: "owner@example.com", emailVerified: false }, environment)).toEqual(limited);
    expect(limitsFor({ email: "owner@example.com" }, environment)).toEqual(limited);
  });

  it("keeps the limits for everyone else, and when nobody is listed", () => {
    expect(limitsFor({ email: "someone@example.com", emailVerified: true }, environment)).toEqual(limited);
    expect(limitsFor({ email: null, emailVerified: true }, environment)).toEqual(limited);
    expect(limitsFor({ email: "owner@example.com", emailVerified: true }, {})).toEqual(limited);
    expect(limitsFor({ email: "a@example.com" }, { TRY_ON_DAILY_LIMIT: "5", TRY_ON_SITE_DAILY_LIMIT: "20" })).toEqual({ daily: 5, site: 20 });
  });
});
