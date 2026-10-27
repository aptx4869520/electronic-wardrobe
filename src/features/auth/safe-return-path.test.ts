import { describe, expect, it } from "vitest";
import { AFTER_SIGN_IN, getSafeReturnPath } from "@/features/auth/safe-return-path";

describe("getSafeReturnPath", () => {
  it("leads to the closet when nothing, or nothing safe, is asked", () => {
    expect(AFTER_SIGN_IN).toBe("/closet");
    for (const value of [undefined, "", "https://example.com/", "//example.com", "/\\\\evil", "/%5Cevil", "closet"]) {
      expect(getSafeReturnPath(value)).toBe("/closet");
    }
  });

  it("keeps a path on this site, with its query", () => {
    expect(getSafeReturnPath("/friends?user=u1")).toBe("/friends?user=u1");
    expect(getSafeReturnPath(["/calendar", "/profile"])).toBe("/calendar");
  });
});
