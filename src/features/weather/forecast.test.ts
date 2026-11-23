import { describe, expect, it } from "vitest";
import { currentPeriods, dressHint, forecastUrl, readForecast, skyKind } from "@/features/weather/forecast";

// The answer's shape as the CWA's F-C0032-001 sends it (its OpenAPI document gives no schema; checked
// against a real answer for 臺北市 on 2026-11-23: success, records.location[].weatherElement[].time[]).
const period = (start: string, end: string, value: string, unit?: string) => ({
  startTime: start, endTime: end, parameter: { parameterName: value, ...(unit ? { parameterUnit: unit } : {}) },
});
const ANSWER = {
  success: "true",
  records: {
    datasetDescription: "三十六小時天氣預報",
    location: [{
      locationName: "臺北市",
      weatherElement: [
        { elementName: "Wx", time: [{ ...period("2026-11-23 18:00:00", "2026-11-24 06:00:00", "多雲時陰"), parameter: { parameterName: "多雲時陰", parameterValue: "5" } }] },
        { elementName: "PoP", time: [period("2026-11-23 18:00:00", "2026-11-24 06:00:00", "60", "百分比")] },
        { elementName: "MinT", time: [period("2026-11-23 18:00:00", "2026-11-24 06:00:00", "16", "C")] },
        { elementName: "CI", time: [period("2026-11-23 18:00:00", "2026-11-24 06:00:00", "稍有寒意")] },
        { elementName: "MaxT", time: [period("2026-11-23 18:00:00", "2026-11-24 06:00:00", "21", "C")] },
      ],
    }],
  },
};

describe("the day's weather from the CWA", () => {
  it("asks for one county with the key as a query parameter", () => {
    const url = new URL(forecastUrl("KEY", "臺北市"));
    expect(url.pathname).toBe("/api/v1/rest/datastore/F-C0032-001");
    expect(url.searchParams.get("Authorization")).toBe("KEY");
    expect(url.searchParams.get("locationName")).toBe("臺北市");
  });

  it("reads each period's sky, rain, temperatures and feel", () => {
    expect(readForecast(ANSWER, "臺北市")).toEqual({
      place: "臺北市",
      periods: [{ start: "2026-11-23 18:00:00", end: "2026-11-24 06:00:00", sky: "多雲時陰", skyCode: 5, rainChance: 60, minC: 16, maxC: 21, feel: "稍有寒意" }],
    });
  });

  it("is null for another place or an answer it cannot read", () => {
    expect(readForecast(ANSWER, "高雄市")).toBeNull();
    expect(readForecast({ success: "false" }, "臺北市")).toBeNull();
    expect(readForecast(null, "臺北市")).toBeNull();
  });

  it("suggests layers from the range and an umbrella from the rain", () => {
    expect(dressHint({ minC: 16, maxC: 21, rainChance: 60 })).toBe("A jacket · take an umbrella");
    expect(dressHint({ minC: 9, maxC: 19, rainChance: 10 })).toBe("A warm coat, it swings through the day");
    expect(dressHint({ minC: 27, maxC: 32, rainChance: 0 })).toBe("Light and airy");
    expect(dressHint({ minC: null, maxC: null, rainChance: 20 })).toBeNull();
  });
  it("gives the sky a picture from the CWA's number, or from the rain without one", () => {
    expect(skyKind(1, 0)).toBe("sun");
    expect(skyKind(2, 10)).toBe("partly");
    expect(skyKind(5, 20)).toBe("cloud");
    expect(skyKind(26, 20)).toBe("cloud");
    expect(skyKind(8, 70)).toBe("rain");
    expect(skyKind(15, 80)).toBe("storm");
    expect(skyKind(null, 70)).toBe("rain");
    expect(skyKind(null, 10)).toBe("partly");
  });
});

describe("periods still to come", () => {
  it("drops the periods already over, Taiwan time", () => {
    const period = (start: string, end: string) => ({ start, end, sky: null, skyCode: null, rainChance: null, minC: 20, maxC: 25, feel: null });
    const periods = [period("2026-11-23 06:00:00", "2026-11-23 18:00:00"), period("2026-11-23 18:00:00", "2026-11-24 06:00:00")];
    // 18:30 in Taipei is 10:30 UTC.
    expect(currentPeriods(periods, Date.parse("2026-11-23T10:30:00Z")).map((entry) => entry.start)).toEqual(["2026-11-23 18:00:00"]);
    expect(currentPeriods(periods, Date.parse("2026-11-24T00:00:00Z"))).toHaveLength(0);
  });
});
