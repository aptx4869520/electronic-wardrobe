import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// "Automatic" weather (owner, 2026-11-26): with no place chosen and no browser location, the nearest
// county to where the connection comes from (Vercel's IP location headers).

const requestHeaders = new Map<string, string>();
vi.mock("next/headers", () => ({ headers: async () => ({ get: (name: string) => requestHeaders.get(name) ?? null }) }));
vi.mock("@/features/auth/personal-workspace-session", () => ({ getPersonalWorkspaceSession: async () => ({ kind: "unauthenticated" }) }));
vi.mock("@/lib/server/database/postgres", () => ({ runPostgresTransaction: vi.fn() }));
vi.mock("@/features/preferences/server/member-preferences", () => ({ createPostgresMemberPreferences: vi.fn() }));

const { todayWeather } = await import("@/features/weather/actions/weather");

describe("todayWeather without a chosen place", () => {
  const asked: string[] = [];
  beforeEach(() => {
    requestHeaders.clear();
    asked.length = 0;
    vi.stubEnv("CWA_API_KEY", "test-key");
    // The forecast itself is not under test: the CWA is "down", so a place that was picked gives "unavailable".
    vi.stubGlobal("fetch", vi.fn(async (url: string) => { asked.push(new URL(url).searchParams.get("locationName") ?? ""); return new Response("", { status: 503 }); }));
  });
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

  it("asks for a location when neither the browser nor the connection gives one", async () => {
    expect(await todayWeather()).toEqual({ status: "needs-location" });
    expect(asked).toEqual([]);
  });

  it("uses the connection's place when the browser gives none", async () => {
    requestHeaders.set("x-vercel-ip-latitude", "25.04");
    requestHeaders.set("x-vercel-ip-longitude", "121.56");
    expect(await todayWeather()).toEqual({ status: "unavailable" });
    expect(asked).toEqual(["臺北市"]);
  });

  it("prefers the browser's location to the connection's", async () => {
    requestHeaders.set("x-vercel-ip-latitude", "25.04");
    requestHeaders.set("x-vercel-ip-longitude", "121.56");
    await todayWeather({ lat: 24.99, lon: 121.3 });
    expect(asked).toEqual(["桃園市"]);
  });

  it("says outside for a connection far from Taiwan", async () => {
    requestHeaders.set("x-vercel-ip-latitude", "37.77");
    requestHeaders.set("x-vercel-ip-longitude", "-122.42");
    expect(await todayWeather()).toEqual({ status: "outside" });
  });
});
