import { describe, expect, it } from "vitest";
import { contentSecurityPolicy } from "@/lib/security/content-security-policy";

const directive = (policy: string, name: string) =>
  policy.split("; ").find((entry) => entry.startsWith(`${name} `))?.split(" ").slice(1) ?? [];

describe("contentSecurityPolicy (ADR 0094)", () => {
  const policy = contentSecurityPolicy("https://project.supabase.co/");

  it("lets pages talk only to this site, Supabase (HTTP and Realtime) and Turnstile", () => {
    expect(directive(policy, "connect-src")).toEqual([
      "'self'", "https://project.supabase.co", "wss://project.supabase.co", "https://challenges.cloudflare.com",
    ]);
  });

  it("shows images from this site, Supabase Storage and Google's and GitHub's account pictures only", () => {
    expect(directive(policy, "img-src")).toEqual([
      "'self'", "data:", "blob:", "https://project.supabase.co", "https://avatars.githubusercontent.com", "https://*.googleusercontent.com",
    ]);
  });

  it("sends forms only here or to ECPay, and lets no one frame the site", () => {
    expect(directive(policy, "form-action")).toEqual(["'self'", "https://payment.ecpay.com.tw", "https://payment-stage.ecpay.com.tw"]);
    expect(directive(policy, "frame-ancestors")).toEqual(["'none'"]);
    expect(directive(policy, "object-src")).toEqual(["'none'"]);
  });

  it("allows eval only in development", () => {
    expect(directive(policy, "script-src")).not.toContain("'unsafe-eval'");
    expect(directive(contentSecurityPolicy("https://project.supabase.co", { development: true }), "script-src")).toContain("'unsafe-eval'");
  });

  it("leaves Supabase out when no address is set", () => {
    expect(directive(contentSecurityPolicy(""), "connect-src")).toEqual(["'self'", "https://challenges.cloudflare.com"]);
  });
});
