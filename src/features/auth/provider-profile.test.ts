import { describe, expect, it } from "vitest";
import { profileFromIdentities } from "@/features/auth/provider-profile";

describe("profileFromIdentities (ADR 0094)", () => {
  it("takes the name and picture Google vouched for, before GitHub's", () => {
    expect(profileFromIdentities([
      { provider: "github", identity_data: { user_name: "octo", avatar_url: "https://github.example/a.png" } },
      { provider: "google", identity_data: { full_name: "Mina Chen", picture: "https://google.example/m.png" } },
    ])).toEqual({ displayName: "Mina Chen", avatarUrl: "https://google.example/m.png" });
  });

  it("falls back to GitHub's login name when no full name is given", () => {
    expect(profileFromIdentities([{ provider: "github", identity_data: { user_name: "octo" } }]))
      .toEqual({ displayName: "octo", avatarUrl: null });
  });

  it("ignores an email identity, so nothing a sign-up form typed is used", () => {
    expect(profileFromIdentities([{ provider: "email", identity_data: { full_name: "Typed by anyone", avatar_url: "https://evil.example/x.png" } }]))
      .toEqual({ displayName: null, avatarUrl: null });
  });

  it("copes with no identities and blank values", () => {
    expect(profileFromIdentities(undefined)).toEqual({ displayName: null, avatarUrl: null });
    expect(profileFromIdentities([{ provider: "google", identity_data: { full_name: "  " } }])).toEqual({ displayName: null, avatarUrl: null });
  });
});
