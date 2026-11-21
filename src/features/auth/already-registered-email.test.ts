import { describe, expect, it } from "vitest";
import { alreadyRegisteredEmail } from "@/features/auth/already-registered-email";

describe("alreadyRegisteredEmail (ADR 0094, option B)", () => {
  it("names each way the account signs in, once", () => {
    const mail = alreadyRegisteredEmail(["google", "email", "google"], { signInUrl: "https://wardrobe.test/login" });
    expect(mail.text).toContain("Sign in with Google, or your email and password, or an email link:");
    expect(mail.text).toContain("https://wardrobe.test/login");
    expect(mail.subject).toBe("You already have an Ordrobe account");
  });

  it("falls back to a general phrase for unknown or missing methods", () => {
    expect(alreadyRegisteredEmail([], { signInUrl: "https://wardrobe.test/login" }).text).toContain("Sign in with the way you signed up:");
    expect(alreadyRegisteredEmail(["azure"], { signInUrl: "https://wardrobe.test/login" }).text).toContain("the way you signed up");
  });

  it("escapes the link in the HTML part", () => {
    const mail = alreadyRegisteredEmail(["github"], { signInUrl: "https://wardrobe.test/login?a=1&b=<x>" });
    expect(mail.html).toContain("https://wardrobe.test/login?a=1&amp;b=&lt;x&gt;");
    expect(mail.html).not.toContain("<x>");
  });
});

describe("alreadyRegisteredEmail's look (2026-11-22)", () => {
  it("is a full branded page with a Sign in button to the link", () => {
    const mail = alreadyRegisteredEmail(["email"], { signInUrl: "https://wardrobe.test/login" });
    expect(mail.html.startsWith("<!doctype html>")).toBe(true);
    expect(mail.html).toContain(">Sign in</a>");
    expect(mail.html).toContain('href="https://wardrobe.test/login"');
  });
});
