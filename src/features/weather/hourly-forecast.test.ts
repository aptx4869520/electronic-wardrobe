import { describe, expect, it } from "vitest";
import { groupDayparts, upcomingDayparts } from "./daypart-advice";
import type { ForecastPeriod } from "./forecast";
import { hourlyUrl, readDayparts } from "./hourly-forecast";

// The shape of a real F-D0047-089 answer (2026-12-10): times with +08:00, values as strings.
const point = (at: string, field: string, value: string) => ({ DataTime: `${at}:00:00+08:00`, ElementValue: [{ [field]: value }] });
const block = (from: string, value: string) => ({ StartTime: `${from}:00:00+08:00`, EndTime: "", ElementValue: [{ ProbabilityOfPrecipitation: value }] });
const answer = (air: readonly [string, string][], feels: readonly [string, string][], rain: readonly [string, string][]) => ({
  success: "true",
  records: { Locations: [{ LocationsName: "台灣", Location: [{
    LocationName: "澎湖縣",
    WeatherElement: [
      { ElementName: "溫度", Time: air.map(([at, value]) => point(at, "Temperature", value)) },
      { ElementName: "體感溫度", Time: feels.map(([at, value]) => point(at, "ApparentTemperature", value)) },
      { ElementName: "3小時降雨機率", Time: rain.map(([at, value]) => block(at, value)) },
    ],
  }] }] },
});
const PENGHU = answer(
  [["2026-12-11T05", "15"], ["2026-12-11T06", "21"], ["2026-12-11T11", "23"], ["2026-12-11T12", "23"], ["2026-12-11T17", "22"], ["2026-12-11T18", "22"], ["2026-12-11T23", "22"], ["2026-12-12T06", "21"]],
  [["2026-12-11T06", "16"], ["2026-12-11T11", "19"], ["2026-12-11T12", "19"], ["2026-12-11T17", "17"], ["2026-12-11T18", "17"], ["2026-12-11T23", "17"]],
  [["2026-12-11T06", "30"], ["2026-12-11T09", "10"], ["2026-12-11T12", "10"], ["2026-12-11T18", "40"]],
);
const at = (time: string) => Date.parse(`${time}+08:00`);

describe("the parts of the day from the CWA's hourly county forecast", () => {
  it("asks for one county and only what the advice needs", () => {
    const url = new URL(hourlyUrl("KEY", "臺北市"));
    expect(url.pathname).toBe("/api/v1/rest/datastore/F-D0047-089");
    expect(url.searchParams.get("LocationName")).toBe("臺北市");
    expect(url.searchParams.get("ElementName")).toBe("溫度,體感溫度,3小時降雨機率");
  });

  it("gives each part its own hours, the next part's first hour left out", () => {
    const parts = readDayparts(PENGHU, "澎湖縣");
    expect(parts.map((part) => part.key)).toEqual(["morning", "midday", "evening", "morning"]);
    expect(parts[0]).toMatchObject({ start: at("2026-12-11T06:00:00"), end: at("2026-12-11T12:00:00"), minC: 21, maxC: 23, feelsMinC: 16, feelsMaxC: 19, rainChance: 30 });
    expect(parts[1]).toMatchObject({ minC: 22, maxC: 23, rainChance: 10 });
    // No apparent temperature or rain that far: unknown, not zero.
    expect(parts[3]).toMatchObject({ minC: 21, feelsMinC: null, rainChance: null });
  });

  it("is empty for another place or an answer it cannot read", () => {
    expect(readDayparts(PENGHU, "臺北市")).toEqual([]);
    expect(readDayparts({ records: { Locations: "?" } }, "澎湖縣")).toEqual([]);
    expect(readDayparts(null, "澎湖縣")).toEqual([]);
  });

  const period: ForecastPeriod = { start: "2026-12-11 06:00:00", end: "2026-12-11 18:00:00", sky: null, skyCode: null, minC: 21, maxC: 23, rainChance: 0, feel: null };
  const forecast = { place: "澎湖縣", periods: [period], dayparts: readDayparts(PENGHU, "澎湖縣") };

  it("dresses for how it feels, and says umbrella from 40% of a three-hour block", () => {
    const rows = groupDayparts(upcomingDayparts(forecast, at("2026-12-11T05:00:00")), "zh-TW");
    expect(rows.map((row) => row.parts.map((part) => part.key))).toEqual([["morning"], ["midday"], ["evening"]]);
    expect(rows[0].advice?.wear).toContain("針織衫或外套");
    expect(rows[1].advice?.wear).toContain("薄外套");
    expect(rows[1].advice?.umbrella).toBe(false);
    expect(rows[2].advice?.wear).toContain("帶傘");
    expect(rows[0]).toMatchObject({ hourly: true, feelsMinC: 16, feelsMaxC: 19, rainChance: 30 });
  });

  it("keeps a part until it is over, then shows the next day's", () => {
    const rows = upcomingDayparts({ ...forecast, dayparts: readDayparts(PENGHU, "澎湖縣") }, at("2026-12-11T11:30:00"));
    expect(rows[0]).toMatchObject({ key: "morning", at: at("2026-12-11T06:00:00") });
  });

  it("falls back to the 12-hour forecast when a part is missing", () => {
    // At noon the morning is tomorrow's, but tomorrow has no midday or evening left after tonight.
    const rows = upcomingDayparts(forecast, at("2026-12-11T18:30:00"));
    expect(rows.every((row) => !row.hourly)).toBe(true);
    expect(upcomingDayparts({ ...forecast, dayparts: undefined }, at("2026-12-11T07:00:00"))[0].period).toBe(period);
  });
});
