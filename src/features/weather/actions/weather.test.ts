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
    vi.stubGlobal("fetch", vi.fn(async (url: string) => { const place = new URL(url).searchParams.get("locationName"); if (place) asked.push(place); return new Response("", { status: 503 }); }));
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

  it("still gives the weather when the hourly forecast fails, and adds it when it answers", async () => {
    const period = (value: string) => [{ startTime: "2099-12-11 06:00:00", endTime: "2099-12-11 18:00:00", parameter: { parameterName: value } }];
    const daily = { records: { location: [{ locationName: "臺北市", weatherElement: [{ elementName: "MinT", time: period("19") }, { elementName: "MaxT", time: period("21") }] }] } };
    const hourly = { records: { Locations: [{ Location: [{ LocationName: "臺北市", WeatherElement: [{ ElementName: "溫度", Time: [{ DataTime: "2099-12-11T06:00:00+08:00", ElementValue: [{ Temperature: "19" }] }] }] }] }] } };
    let up = false;
    vi.stubGlobal("fetch", vi.fn(async (url: string) => {
      if (!new URL(url).pathname.endsWith("F-D0047-089")) return Response.json(daily);
      if (!up) throw new Error("down");
      return Response.json(hourly);
    }));
    const without = await todayWeather({ lat: 25.04, lon: 121.56 });
    expect(without.status === "ready" && without.forecast).toMatchObject({ place: "臺北市", periods: [{ minC: 19, maxC: 21 }] });
    expect(without.status === "ready" && without.forecast.dayparts).toBeUndefined();
    up = true;
    const withHourly = await todayWeather({ lat: 25.04, lon: 121.56 });
    expect(withHourly.status === "ready" && withHourly.forecast.dayparts).toMatchObject([{ key: "morning", minC: 19, rainChance: null }]);
  });
});
