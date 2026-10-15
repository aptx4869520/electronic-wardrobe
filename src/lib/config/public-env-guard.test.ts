import { describe, expect, it } from "vitest";
import { assertPublicEnvIsSafe, findPublicEnvProblems } from "@/lib/config/public-env-guard";

describe("public environment guard", () => {
  it("accepts ordinary single-value public settings and ignores server-only variables", () => {
    expect(findPublicEnvProblems({
      NEXT_PUBLIC_FIREBASE_API_KEY: "AIzaSyExampleExampleExampleExample123",
      NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: "example.firebaseapp.com",
      FIREBASE_PRIVATE_KEY: "-----BEGIN PRIVATE KEY-----\nabc\n-----END PRIVATE KEY-----",
      NEXT_PUBLIC_EMPTY: "",
      NEXT_PUBLIC_VERCEL_GIT_COMMIT_MESSAGE: "fix: something\n\nDetails with KEY=value",
    })).toEqual([]);
  });

  it("rejects a pasted .env block, secrets, line breaks, and oversized values", () => {
    const problems = findPublicEnvProblems({
      NEXT_PUBLIC_A: "mock\n\nNEXT_PUBLIC_B=1",
      NEXT_PUBLIC_B: "AIza REPLICATE_API_TOKEN=r8_x",
      NEXT_PUBLIC_C: "-----BEGIN PRIVATE KEY-----",
      NEXT_PUBLIC_D: "x".repeat(400),
    });
    expect(problems.map((problem) => problem.name)).toEqual(["NEXT_PUBLIC_A", "NEXT_PUBLIC_B", "NEXT_PUBLIC_C", "NEXT_PUBLIC_D"]);
  });

  it("names the variables without echoing their values", () => {
    expect(() => assertPublicEnvIsSafe({ NEXT_PUBLIC_X: "secret-value\nY=2" }))
      .toThrow(/NEXT_PUBLIC_X contains a line break/);
    try {
      assertPublicEnvIsSafe({ NEXT_PUBLIC_X: "secret-value\nY=2" });
    } catch (error) {
      expect(String(error)).not.toContain("secret-value");
    }
  });
});
