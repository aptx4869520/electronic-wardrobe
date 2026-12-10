import { beforeEach, describe, expect, it, vi } from "vitest";

// Who may give VIP, and what terms are taken (ADR 0110).
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
const session = vi.fn();
vi.mock("@/features/auth/personal-workspace-session", () => ({ getPersonalWorkspaceSession: () => session() }));
vi.mock("@/lib/server/database/postgres", () => ({ runPostgresTransaction: (act: (transaction: unknown) => unknown) => act({}) }));
const grantVip = vi.fn();
const revokeVip = vi.fn();
vi.mock("@/features/credits/vip-grants", () => ({ grantVip: (...all: unknown[]) => grantVip(...all), revokeVip: (...all: unknown[]) => revokeVip(...all) }));
const { giveVip, takeVipBack } = await import("@/features/admin/actions/vip");

const as = (email: string, emailVerified = true) =>
  session.mockResolvedValue({ kind: "authenticated", viewer: { email, emailVerified }, context: { appUserId: "usr_admin" } });
const TERMS = { days: 30, feePercent: 10, monthlyCapNtd: 3000, note: " tester " };

describe("giving VIP (ADR 0110)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("ADMIN_EMAILS", "owner@example.test");
    grantVip.mockResolvedValue(true);
    revokeVip.mockResolvedValue(true);
  });

  it("lets an administrator give it and take it back", async () => {
    as("owner@example.test");
    expect(await giveVip("usr_1", TERMS)).toEqual({ ok: true });
    expect(grantVip.mock.calls[0]?.slice(1, 4)).toEqual(["usr_1", { ...TERMS, note: "tester" }, "usr_admin"]);
    expect(await giveVip("usr_1", { ...TERMS, days: null })).toEqual({ ok: true });
    expect(await takeVipBack("usr_1")).toEqual({ ok: true });
  });

  it("refuses everyone else before anything is written", async () => {
    for (const who of [() => as("member@example.test"), () => as("owner@example.test", false), () => session.mockResolvedValue({ kind: "unauthenticated" })]) {
      who();
      expect(await giveVip("usr_1", TERMS)).toEqual({ ok: false });
      expect(await takeVipBack("usr_1")).toEqual({ ok: false });
    }
    expect(grantVip).not.toHaveBeenCalled();
    expect(revokeVip).not.toHaveBeenCalled();
  });

  it("refuses terms outside the limits", async () => {
    as("owner@example.test");
    const bad = [null, {}, { ...TERMS, days: 0 }, { ...TERMS, days: 366 }, { ...TERMS, days: 1.5 }, { ...TERMS, feePercent: -5 }, { ...TERMS, feePercent: 51 },
      { ...TERMS, monthlyCapNtd: 0 }, { ...TERMS, monthlyCapNtd: 20_001 }, { ...TERMS, note: "x".repeat(81) }, { ...TERMS, note: 1 }];
    for (const terms of bad) expect(await giveVip("usr_1", terms)).toEqual({ ok: false });
    expect(await giveVip("usr 1; drop", TERMS)).toEqual({ ok: false });
    expect(grantVip).not.toHaveBeenCalled();
  });
});
