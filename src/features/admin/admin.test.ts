import { describe, expect, it, vi } from "vitest";
import { isAdmin } from "@/features/admin/admin-access";
import { groupMembers, joinMembers, type MemberVip, type SiteAccount } from "@/features/admin/members";

vi.mock("server-only", () => ({}));
const { limitsFor } = await import("@/features/try-on/services/try-on-service");

const ENV = { ADMIN_EMAILS: " Owner@Example.test , second@example.test" };

describe("isAdmin (ADR 0097)", () => {
  it("names the listed, confirmed addresses, ignoring case and spaces", () => {
    expect(isAdmin({ email: "owner@example.test", emailVerified: true }, ENV)).toBe(true);
    expect(isAdmin({ email: "SECOND@example.test", emailVerified: true }, ENV)).toBe(true);
  });

  it("refuses an unconfirmed address, anyone else, and no one when the list is empty", () => {
    expect(isAdmin({ email: "owner@example.test", emailVerified: false }, ENV)).toBe(false);
    expect(isAdmin({ email: "owner@example.test" }, ENV)).toBe(false);
    expect(isAdmin({ email: "someone@example.test", emailVerified: true }, ENV)).toBe(false);
    expect(isAdmin({ email: "owner@example.test", emailVerified: true }, {})).toBe(false);
    expect(isAdmin(null, ENV)).toBe(false);
  });

  it("frees an administrator from the daily limits, still charging points", () => {
    expect(limitsFor({ email: "owner@example.test", emailVerified: true }, ENV)).toEqual({ daily: null, site: null, charge: true });
    expect(limitsFor({ email: "someone@example.test", emailVerified: true }, ENV).site).not.toBeNull();
  });
});

const site = (over: Partial<SiteAccount> & Pick<SiteAccount, "authId">): SiteAccount => ({
  appUserId: `usr_${over.authId}`, displayName: over.authId.toUpperCase(), avatarUrl: null, pieces: 0, points: 0, vip: null, referredBy: null, ...over,
});
const vipUntil = (endsAt: string): MemberVip => ({ endsAt, daysLeft: 5, totalDays: 30, feePercent: 10, monthlyCapNtd: 3000, spentNtd: 0, note: "" });

describe("VIP and referrals on the members page (ADR 0110)", () => {
  const account = (id: string, createdAt: string) => ({ id, email: `${id}@example.test`, createdAt, lastSignInAt: null, providers: ["email"] });
  const accounts = [account("a", "2026-11-01"), account("b", "2026-11-02"), account("c", "2026-11-03"), account("d", "2026-11-04")];

  it("shows whose code each member used, from both sides, and keeps the code of a referrer who left", () => {
    const rows = joinMembers(accounts, [
      site({ authId: "a" }),
      site({ authId: "b", referredBy: { appUserId: "usr_a", name: "A", code: "K7QM2XPA" } }),
      site({ authId: "c", referredBy: { appUserId: "usr_a", name: "A", code: "K7QM2XPA" } }),
      site({ authId: "d", referredBy: { appUserId: null, name: null, code: "ZZZZ2222" } }),
    ], () => false);
    const by = new Map(rows.map((row) => [row.id, row]));
    expect(by.get("b")?.referredBy).toEqual({ name: "A", code: "K7QM2XPA" });
    expect(by.get("a")?.referred.map((person) => person.name)).toEqual(["C", "B"]);
    expect(by.get("a")?.referredBy).toBeNull();
    expect(by.get("d")?.referredBy).toEqual({ name: null, code: "ZZZZ2222" });
  });

  it("puts VIP first, the soonest to end on top, and leaves an unlimited account among the others", () => {
    const rows = joinMembers(accounts, [
      site({ authId: "a", vip: vipUntil("2027-02-01T00:00:00.000Z") }),
      site({ authId: "b", vip: vipUntil("2026-12-20T00:00:00.000Z") }),
      site({ authId: "c", vip: vipUntil("2026-12-15T00:00:00.000Z") }),
      site({ authId: "d" }),
    ], (email) => email === "c@example.test");
    const groups = groupMembers(rows);
    expect(groups.vip.map((row) => row.id)).toEqual(["b", "a"]);
    expect(groups.others.map((row) => row.id)).toEqual(["d", "c"]);
  });
});

describe("joinMembers (ADR 0097)", () => {
  const accounts = [
    { id: "a", email: "old@example.test", createdAt: "2026-11-01T00:00:00Z", lastSignInAt: null, providers: ["email"] },
    { id: "b", email: "new@example.test", createdAt: "2026-11-20T00:00:00Z", lastSignInAt: "2026-11-21T00:00:00Z", providers: ["email", "github"] },
  ];

  it("joins each account with its closet, newest first", () => {
    const rows = joinMembers(accounts, [site({ authId: "b", displayName: "Bea", pieces: 3, points: 12 })], () => false);
    expect(rows.map((row) => row.id)).toEqual(["b", "a"]);
    expect(rows[0]).toMatchObject({ displayName: "Bea", pieces: 3, points: 12, providers: ["email", "github"] });
  });

  it("keeps an account that has not opened Ordrobe yet, and marks the no-charge list", () => {
    const rows = joinMembers(accounts, [], (email) => email === "old@example.test");
    expect(rows[1]).toMatchObject({ id: "a", displayName: null, pieces: null, points: null, unlimited: true });
  });
});
