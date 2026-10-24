import { describe, expect, it } from "vitest";
import { formatInviteCode, inviteCodeFrom, INVITE_CODE_PATTERN, newInviteCode } from "@/features/friends/invite-code";

describe("friend codes", () => {
  const code = "K7QM2XPA";

  it("makes eight readable characters, never I or O", () => {
    for (let index = 0; index < 200; index += 1) expect(newInviteCode()).toMatch(INVITE_CODE_PATTERN);
    expect(formatInviteCode(code)).toBe("K7QM-2XPA");
  });

  it("reads the code from a whole invite link, from any copy of the site", () => {
    expect(inviteCodeFrom(`https://electronic-wardrobe-01.vercel.app/invite?code=${code}`)).toBe(code);
    expect(inviteCodeFrom(`  http://localhost:3000/invite?code=${code} `)).toBe(code);
  });

  it("takes a typed code in any case, with or without the dash", () => {
    expect(inviteCodeFrom("k7qm-2xpa")).toBe(code);
    expect(inviteCodeFrom(" K7QM 2XPA ")).toBe(code);
  });

  it("refuses anything else, old long codes included", () => {
    expect(inviteCodeFrom("hello")).toBeNull();
    expect(inviteCodeFrom("K7QM-2XP0")).toBeNull();
    expect(inviteCodeFrom("https://example.com/invite")).toBeNull();
    expect(inviteCodeFrom("https://example.com/invite?code=Ab3_xY9-kLm2Qr7z")).toBeNull();
  });
});
