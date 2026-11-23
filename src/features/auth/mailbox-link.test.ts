import { describe, expect, it } from "vitest";
import { mailboxFor } from "@/features/auth/mailbox-link";

describe("mailboxFor", () => {
  it("opens Gmail on a search that includes spam", () => {
    const link = mailboxFor("someone@gmail.com");
    expect(link?.name).toBe("Gmail");
    expect(link?.url).toContain("in%3Aanywhere");
  });

  it("ignores case and spaces in the address", () => {
    expect(mailboxFor("  Someone@Outlook.COM ")?.name).toBe("Outlook");
  });

  it("knows the providers' other domains", () => {
    expect(mailboxFor("a@hotmail.com")?.name).toBe("Outlook");
    expect(mailboxFor("a@yahoo.com.tw")?.name).toBe("Yahoo Mail");
    expect(mailboxFor("a@me.com")?.name).toBe("iCloud Mail");
  });

  it("offers nothing for other domains", () => {
    expect(mailboxFor("a@ordrobe.com")).toBeNull();
    expect(mailboxFor("a@gmail.com.evil.example")).toBeNull();
    expect(mailboxFor("not an address")).toBeNull();
  });
});
