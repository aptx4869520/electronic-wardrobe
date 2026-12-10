import { describe, expect, it } from "vitest";
import type { Forecast } from "./forecast";
import type { Daypart, DaypartForecast } from "./hourly-forecast";
import { dressingDay, pickDay } from "./pick-day";

const at = (time: string) => Date.parse(`${time}:00+08:00`);
const part = (key: Daypart, day: string, from: string, to: number, air: [number, number], feels: [number, number] | null, rainChance: number): DaypartForecast => {
  const start = at(`${day}T${from}:00`);
  return { key, start, end: start + to * 3_600_000, minC: air[0], maxC: air[1], feelsMinC: feels?.[0] ?? null, feelsMaxC: feels?.[1] ?? null, rainChance, rainFrom: 40 };
};
const FORECAST: Forecast = {
  place: "澎湖縣",
  periods: [{ start: "2026-12-11 06:00:00", end: "2026-12-11 18:00:00", sky: null, skyCode: null, minC: 20, maxC: 25, rainChance: 60, feel: null }],
  dayparts: [
    part("morning", "2026-12-11", "06", 6, [21, 23], [16, 19], 30),
    part("midday", "2026-12-11", "12", 6, [22, 23], [17, 19], 10),
    part("evening", "2026-12-11", "18", 6, [22, 22], [17, 17], 40),
    part("morning", "2026-12-12", "06", 6, [12, 14], [8, 9], 0),
  ],
};

describe("the day an outfit is picked for", () => {
  it("covers what is left of today, never tomorrow", () => {
    expect(pickDay(FORECAST, at("2026-12-11T07:00"))).toEqual({ minC: 21, maxC: 23, rainChance: 40, feelsMinC: 16, feelsMaxC: 19, rainFrom: 40 });
    expect(pickDay(FORECAST, at("2026-12-11T19:00"))).toMatchObject({ minC: 22, maxC: 22, feelsMinC: 17, feelsMaxC: 17 });
    // Before dawn the whole day is still to come.
    expect(pickDay(FORECAST, at("2026-12-11T01:00"))).toMatchObject({ minC: 21, maxC: 23 });
  });

  it("uses the 12-hour period when today has no hourly forecast left", () => {
    expect(pickDay({ ...FORECAST, dayparts: undefined }, at("2026-12-11T07:00"))).toEqual({ minC: 20, maxC: 25, rainChance: 60 });
    expect(pickDay({ ...FORECAST, dayparts: FORECAST.dayparts?.slice(3) }, at("2026-12-11T23:40"))).toEqual({ minC: 20, maxC: 25, rainChance: 60 });
    expect(pickDay({ place: "澎湖縣", periods: [{ ...FORECAST.periods[0], minC: null, maxC: null }] }, at("2026-12-11T07:00"))).toBeNull();
  });

  it("dresses for the colder low and the warmer high, the swing the air's own", () => {
    expect(dressingDay({ minC: 21, maxC: 23, rainChance: 40, feelsMinC: 16, feelsMaxC: 19, rainFrom: 40 })).toEqual({ minC: 16, maxC: 23, swingC: 2, rainChance: 40, wet: true });
    expect(dressingDay({ minC: 27, maxC: 29, rainChance: 40, feelsMinC: 29, feelsMaxC: 31 })).toEqual({ minC: 27, maxC: 31, swingC: 2, rainChance: 40, wet: false });
    expect(dressingDay({ minC: 14, maxC: 23, rainChance: null })).toEqual({ minC: 14, maxC: 23, swingC: 9, rainChance: null, wet: false });
  });
});
