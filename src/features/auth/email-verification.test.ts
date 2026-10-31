import { describe, expect, it } from "vitest";

import { awaitsEmailVerification } from "@/features/auth/email-verification";

describe("awaitsEmailVerification", () => {
  it("holds back a password account until its address is confirmed", () => {
    expect(awaitsEmailVerification({ email_verified: false, firebase: { sign_in_provider: "password" } })).toBe(true);
    expect(awaitsEmailVerification({ firebase: { sign_in_provider: "password" } })).toBe(true);
    expect(awaitsEmailVerification({ email_verified: true, firebase: { sign_in_provider: "password" } })).toBe(false);
  });

  it("lets the other ways in, GitHub's unverified address included", () => {
    expect(awaitsEmailVerification({ email_verified: false, firebase: { sign_in_provider: "github.com" } })).toBe(false);
    expect(awaitsEmailVerification({ email_verified: true, firebase: { sign_in_provider: "google.com" } })).toBe(false);
    expect(awaitsEmailVerification({ email_verified: true, firebase: { sign_in_provider: "emailLink" } })).toBe(false);
    expect(awaitsEmailVerification({})).toBe(false);
  });
});
