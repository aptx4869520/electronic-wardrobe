import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/server", () => ({ connection: async () => {} }));
vi.mock("@/lib/supabase-auth/server", () => ({ createSupabaseServerAuthClient: async () => ({}) }));

const { describeSession } = await import("@/features/auth/verified-session");

describe("describeSession (ADR 0094)", () => {
  it("treats a password or email-link session as a confirmed address", () => {
    expect(describeSession({ email: "a@example.test", amr: [{ method: "password" }] }))
      .toMatchObject({ email: "a@example.test", emailVerified: true, signInMethod: "password" });
    expect(describeSession({ email: "a@example.test", amr: [{ method: "otp" }] }))
      .toMatchObject({ email: "a@example.test", emailVerified: true, signInMethod: "email-link" });
  });

  it("treats the links Supabase mails (sign-up confirmation, password reset) as a confirmed address", () => {
    expect(describeSession({ email: "a@example.test", amr: [{ method: "email/signup", timestamp: 1 }] }))
      .toMatchObject({ email: "a@example.test", emailVerified: true, signInMethod: "password" });
    expect(describeSession({ email: "a@example.test", amr: [{ method: "recovery", timestamp: 1 }] }))
      .toMatchObject({ email: "a@example.test", emailVerified: true, signInMethod: "password" });
    expect(describeSession({ email: "a@example.test", amr: [{ method: "invite", timestamp: 1 }] }).emailVerified).toBe(true);
  });

  it("takes Google's or GitHub's word on the address", () => {
    expect(describeSession({ email: "a@example.test", amr: [{ method: "oauth" }], app_metadata: { provider: "google" }, user_metadata: { email_verified: true } }))
      .toMatchObject({ email: "a@example.test", emailVerified: true, signInMethod: "google" });
    expect(describeSession({ email: "a@example.test", amr: [{ method: "oauth" }], app_metadata: { provider: "github" }, user_metadata: { email_verified: false } }))
      .toMatchObject({ email: "a@example.test", emailVerified: false, signInMethod: "github" });
  });

  it("trusts nothing it does not recognise", () => {
    expect(describeSession({ email: "a@example.test", amr: [{ method: "anonymous" }], user_metadata: { email_verified: true } }))
      .toMatchObject({ email: "a@example.test", emailVerified: false, signInMethod: "other" });
    expect(describeSession({})).toEqual({ email: null, emailVerified: false, signInMethod: "other", linkedMethods: [] });
  });

  it("uses the latest way the member signed in, by time rather than list order", () => {
    expect(describeSession({ amr: [{ method: "password", timestamp: 200 }, { method: "oauth", timestamp: 100 }], app_metadata: { provider: "github" } }).signInMethod).toBe("password");
    expect(describeSession({ amr: [{ method: "password", timestamp: 100 }, { method: "oauth", timestamp: 200 }], app_metadata: { provider: "github" } }).signInMethod).toBe("github");
  });

  // Found 2026-11-22 on Preview: an email account that later added GitHub showed "other" and lost its
  // confirmed address when signed in with GitHub, since app_metadata.provider names only the first way in.
  it("works out Google or GitHub from the account's linked ways in", () => {
    const linkedAccount = { email: "a@example.test", amr: [{ method: "oauth", timestamp: 1 }], app_metadata: { provider: "email", providers: ["email", "github"] } };
    expect(describeSession(linkedAccount)).toEqual({ email: "a@example.test", emailVerified: true, signInMethod: "github", linkedMethods: ["email", "github"] });
    const both = { ...linkedAccount, app_metadata: { provider: "email", providers: ["email", "github", "google"] } };
    expect(describeSession(both)).toMatchObject({ emailVerified: true, signInMethod: "google-or-github", linkedMethods: ["email", "github", "google"] });
  });

  it("does not take an unconfirmed provider address on trust when there is no email identity", () => {
    expect(describeSession({ amr: [{ method: "oauth" }], app_metadata: { provider: "github", providers: ["github"] }, user_metadata: { email_verified: false } }))
      .toMatchObject({ emailVerified: false, signInMethod: "github", linkedMethods: ["github"] });
  });
});
