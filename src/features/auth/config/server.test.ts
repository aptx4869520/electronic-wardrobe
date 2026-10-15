import { describe, expect, it } from "vitest";
import { normalizePrivateKey } from "@/features/auth/config/server";

const PEM = "-----BEGIN PRIVATE KEY-----\nMIIEabc\ndef==\n-----END PRIVATE KEY-----";

describe("normalizePrivateKey", () => {
  it("accepts the shapes dashboards store a service-account key in", () => {
    const escaped = PEM.replace(/\n/g, "\\n");
    expect(normalizePrivateKey(escaped)).toBe(PEM);
    expect(normalizePrivateKey(`"${escaped}"`)).toBe(PEM);
    expect(normalizePrivateKey(`'${escaped}'`)).toBe(PEM);
    expect(normalizePrivateKey(PEM)).toBe(PEM);
    expect(normalizePrivateKey(PEM.replace(/\n/g, "\r\n"))).toBe(PEM);
    expect(normalizePrivateKey(`  ${escaped}\n`)).toBe(PEM);
  });

  it("treats a missing or blank value as not configured", () => {
    expect(normalizePrivateKey(undefined)).toBeUndefined();
    expect(normalizePrivateKey("   ")).toBeUndefined();
  });
});
