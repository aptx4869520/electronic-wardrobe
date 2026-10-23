import { describe, expect, it } from "vitest";
import { clientAddress, hashAddress } from "@/features/auth/services/sign-up-limit";

describe("clientAddress", () => {
  it("prefers x-real-ip, then the first x-forwarded-for entry, else null", () => {
    expect(clientAddress(new Headers({ "x-real-ip": "203.0.113.5", "x-forwarded-for": "198.51.100.1" }))).toBe("203.0.113.5");
    expect(clientAddress(new Headers({ "x-forwarded-for": " 198.51.100.1 , 10.0.0.1" }))).toBe("198.51.100.1");
    expect(clientAddress(new Headers())).toBeNull();
  });
});

describe("hashAddress", () => {
  it("is keyed: the same address gives a different hash under another secret", () => {
    expect(hashAddress("203.0.113.5", "a")).toBe(hashAddress("203.0.113.5", "a"));
    expect(hashAddress("203.0.113.5", "a")).not.toBe(hashAddress("203.0.113.5", "b"));
    expect(hashAddress("203.0.113.5", "a")).not.toContain("203.0.113.5");
  });
});
