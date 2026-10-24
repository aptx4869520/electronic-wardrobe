import { describe, expect, it } from "vitest";
import { inviteCodeFrom } from "@/features/friends/invite-code";

describe("inviteCodeFrom", () => {
  const code = "Ab3_xY9-kLm2Qr7z";
  it("reads the code from a whole invite link, from any copy of the site", () => {
    expect(inviteCodeFrom(`https://electronic-wardrobe-01.vercel.app/invite?code=${code}`)).toBe(code);
    expect(inviteCodeFrom(`  http://localhost:3000/invite?code=${code} `)).toBe(code);
  });

  it("takes a bare code, and refuses anything else", () => {
    expect(inviteCodeFrom(code)).toBe(code);
    expect(inviteCodeFrom("hello")).toBeNull();
    expect(inviteCodeFrom("https://example.com/invite")).toBeNull();
    expect(inviteCodeFrom("https://example.com/invite?code=short")).toBeNull();
  });
});
