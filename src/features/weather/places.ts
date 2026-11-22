// The places the day's weather is for (owner, 2026-11-23): the Central Weather Administration's
// counties and cities, by the names its forecasts use (F-C0032-001 locationName), with an English
// name for the page and a point near each seat, so a browser location finds the nearest one.

export interface WeatherPlace {
  readonly name: string; // as the CWA writes it, e.g. 臺北市
  readonly english: string;
  readonly lat: number;
  readonly lon: number;
}

export const WEATHER_PLACES: readonly WeatherPlace[] = [
  { name: "基隆市", english: "Keelung", lat: 25.128, lon: 121.741 },
  { name: "臺北市", english: "Taipei", lat: 25.038, lon: 121.564 },
  { name: "新北市", english: "New Taipei", lat: 25.012, lon: 121.466 },
  { name: "桃園市", english: "Taoyuan", lat: 24.994, lon: 121.301 },
  { name: "新竹市", english: "Hsinchu City", lat: 24.804, lon: 120.969 },
  { name: "新竹縣", english: "Hsinchu County", lat: 24.827, lon: 121.013 },
  { name: "苗栗縣", english: "Miaoli", lat: 24.560, lon: 120.821 },
  { name: "臺中市", english: "Taichung", lat: 24.148, lon: 120.674 },
  { name: "彰化縣", english: "Changhua", lat: 24.075, lon: 120.544 },
  { name: "南投縣", english: "Nantou", lat: 23.910, lon: 120.684 },
  { name: "雲林縣", english: "Yunlin", lat: 23.709, lon: 120.431 },
  { name: "嘉義市", english: "Chiayi City", lat: 23.480, lon: 120.449 },
  { name: "嘉義縣", english: "Chiayi County", lat: 23.459, lon: 120.293 },
  { name: "臺南市", english: "Tainan", lat: 22.999, lon: 120.227 },
  { name: "高雄市", english: "Kaohsiung", lat: 22.627, lon: 120.301 },
  { name: "屏東縣", english: "Pingtung", lat: 22.676, lon: 120.494 },
  { name: "宜蘭縣", english: "Yilan", lat: 24.702, lon: 121.738 },
  { name: "花蓮縣", english: "Hualien", lat: 23.992, lon: 121.601 },
  { name: "臺東縣", english: "Taitung", lat: 22.758, lon: 121.144 },
  { name: "澎湖縣", english: "Penghu", lat: 23.571, lon: 119.579 },
  { name: "金門縣", english: "Kinmen", lat: 24.436, lon: 118.318 },
  { name: "連江縣", english: "Lienchiang (Matsu)", lat: 26.160, lon: 119.951 },
];

export const isWeatherPlace = (value: unknown): value is string =>
  typeof value === "string" && WEATHER_PLACES.some((place) => place.name === value);

export const weatherPlaceOf = (name: string | null | undefined) => WEATHER_PLACES.find((place) => place.name === name) ?? null;

// The nearest place to a location, or null when it is far from all of them (outside Taiwan): the
// CWA forecasts cover Taiwan, Penghu, Kinmen and Matsu only.
export const MAX_DISTANCE_KM = 120;
export function nearestWeatherPlace(lat: number, lon: number): WeatherPlace | null {
  let best: WeatherPlace | null = null;
  let bestKm = Infinity;
  for (const place of WEATHER_PLACES) {
    const km = distanceKm(lat, lon, place.lat, place.lon);
    if (km < bestKm) { best = place; bestKm = km; }
  }
  return bestKm <= MAX_DISTANCE_KM ? best : null;
}

function distanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const rad = Math.PI / 180;
  const dLat = (lat2 - lat1) * rad;
  const dLon = (lon2 - lon1) * rad;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(a));
}
