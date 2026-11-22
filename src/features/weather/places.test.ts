import { describe, expect, it } from "vitest";
import { isWeatherPlace, nearestWeatherPlace, WEATHER_PLACES } from "@/features/weather/places";

describe("weather places", () => {
  it("lists the CWA's 22 counties and cities, written with 臺", () => {
    expect(WEATHER_PLACES).toHaveLength(22);
    expect(isWeatherPlace("臺北市")).toBe(true);
    expect(isWeatherPlace("台北市")).toBe(false);
  });

  it("finds the nearest county to a location in Taiwan", () => {
    expect(nearestWeatherPlace(25.033, 121.565)?.name).toBe("臺北市"); // Taipei 101
    expect(nearestWeatherPlace(22.62, 120.31)?.name).toBe("高雄市"); // Kaohsiung harbour
    expect(nearestWeatherPlace(23.57, 119.58)?.name).toBe("澎湖縣"); // Magong
  });

  it("has nothing for a place far from Taiwan", () => {
    expect(nearestWeatherPlace(35.68, 139.76)).toBeNull(); // Tokyo
  });
});
