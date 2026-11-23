import { describe, expect, it, vi } from "vitest";
import { isAdmin } from "@/features/admin/admin-access";
import { joinMembers } from "@/features/admin/members";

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

describe("joinMembers (ADR 0097)", () => {
  const accounts = [
    { id: "a", email: "old@example.test", createdAt: "2026-11-01T00:00:00Z", lastSignInAt: null, providers: ["email"] },
    { id: "b", email: "new@example.test", createdAt: "2026-11-20T00:00:00Z", lastSignInAt: "2026-11-21T00:00:00Z", providers: ["email", "github"] },
  ];

  it("joins each account with its closet, newest first", () => {
    const rows = joinMembers(accounts, [{ authId: "b", appUserId: "usr_b", displayName: "Bea", avatarUrl: null, pieces: 3, points: 12 }], () => false);
    expect(rows.map((row) => row.id)).toEqual(["b", "a"]);
    expect(rows[0]).toMatchObject({ displayName: "Bea", pieces: 3, points: 12, providers: ["email", "github"] });
  });

  it("keeps an account that has not opened Ordrobe yet, and marks the no-charge list", () => {
    const rows = joinMembers(accounts, [], (email) => email === "old@example.test");
    expect(rows[1]).toMatchObject({ id: "a", displayName: null, pieces: null, points: null, unlimited: true });
  });
});
