import { beforeEach, describe, expect, it, vi } from "vitest";
import { referralCookie } from "@/features/referrals/referral-cookie";

// Which code a new account is tied to (ADR 0110); the tables themselves are covered in
// payment-service.integration.test.ts.
vi.mock("server-only", () => ({}));
const store = { get: vi.fn(), delete: vi.fn() };
vi.mock("next/headers", () => ({ cookies: async () => store }));
vi.mock("@/lib/server/database/postgres", () => ({ runPostgresTransaction: (act: (transaction: unknown) => unknown) => act({}) }));
const referralCodeOf = vi.fn();
vi.mock("@/lib/supabase-auth/admin", () => ({ referralCodeOf: (id: string) => referralCodeOf(id) }));
const canStillBeReferred = vi.fn();
const recordReferral = vi.fn();
vi.mock("@/features/referrals/referrals", async (original) => ({
  ...await original<typeof import("@/features/referrals/referrals")>(),
  canStillBeReferred: () => canStillBeReferred(),
  recordReferral: (_transaction: unknown, _member: unknown, code: string) => recordReferral(code),
}));
const { recordSignUpReferral } = await import("@/features/referrals/server/record-sign-up-referral");

const MEMBER = { appUserId: "usr_new", workspaceId: "wsp_new" };

describe("the referral code of a new account", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    canStillBeReferred.mockResolvedValue(true);
    referralCodeOf.mockResolvedValue(null);
    store.get.mockReturnValue(undefined);
  });

  it("takes the code kept with the account before this browser's, however it was typed", async () => {
    referralCodeOf.mockResolvedValue("k7qm-2xpa");
    store.get.mockReturnValue({ value: "ZZZZ2222" });
    await recordSignUpReferral(MEMBER, "auth-1");
    expect(recordReferral).toHaveBeenCalledExactlyOnceWith("K7QM2XPA");
    expect(store.delete).toHaveBeenCalledOnce();
  });

  it("falls back to the cookie, for Google and GitHub or when Supabase cannot be asked", async () => {
    referralCodeOf.mockRejectedValue(new Error("down"));
    store.get.mockReturnValue({ value: "ZZZZ2222" });
    await recordSignUpReferral(MEMBER, "auth-1");
    expect(recordReferral).toHaveBeenCalledExactlyOnceWith("ZZZZ2222");
  });

  it("records nothing for a returning member or a made-up value, and never fails the sign-in", async () => {
    canStillBeReferred.mockResolvedValue(false);
    store.get.mockReturnValue({ value: "ZZZZ2222" });
    await recordSignUpReferral(MEMBER, "auth-1");
    canStillBeReferred.mockResolvedValue(true);
    store.get.mockReturnValue({ value: "<script>" });
    referralCodeOf.mockResolvedValue({ not: "text" });
    await recordSignUpReferral(MEMBER, "auth-1");
    expect(recordReferral).not.toHaveBeenCalled();
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    canStillBeReferred.mockRejectedValue(new Error("database out of reach"));
    await expect(recordSignUpReferral(MEMBER, "auth-1")).resolves.toBeUndefined();
  });

  it("writes the cookie for an hour, and clears it when there is no code", () => {
    expect(referralCookie("k7qm-2xpa", true)).toBe("ordrobe-referral=K7QM2XPA; Path=/; Max-Age=3600; SameSite=Lax; Secure");
    expect(referralCookie(null, false)).toContain("Max-Age=0");
    expect(referralCookie("a; Domain=evil", false)).toContain("ordrobe-referral=; ");
  });
});
