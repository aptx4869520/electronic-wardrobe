# ADR 0112 — Clothing advice by the hour, and by how it feels

Date: 2026-12-10. The owner asked why morning, midday and evening so often say the same, and chose B of four ways compared on a real forecast in [weather-hourly-advice.html](../proposals/weather-hourly-advice.html). Replaces the source of the advice in ADR 0107; the panel and how it opens stay.

## Cause
F-C0032-001 has one 12-hour period for 06:00–18:00, so morning and midday could never differ, and it gives no apparent temperature.

## Decision
- The advice reads F-D0047-089: the 22 counties themselves, in the CWA's township series. No new key, no setting, no place to choose again. Code: `src/features/weather/hourly-forecast.ts`.
- Morning is 06–12, midday 12–18, evening 18–24, each from its own hours. A part stays until it is over, then the next day's takes its place.
- Layers follow the colder of air and apparent temperature, hot-weather clothes the warmer. The "wide range" remark is the air's alone.
- The umbrella comes from 40% of a three-hour block (`RAIN_FROM_3H`), not 50%: shorter blocks run lower. This is our own choice, not a CWA figure.
- When the hourly answer is missing, late (4 seconds) or lacks one of the three parts, the advice uses the 12-hour forecast as before, and its footnote says so.
- The weather pill, the calendar and the outfit picks still read F-C0032-001, air temperature only.

## Checked on 2026-12-10
- Temperatures come hourly at first and every three hours later, rain in three-hour blocks, for about three days. Issued 05:30, 11:30, 17:30 and 23:30 ([CWA specification](https://opendata.cwa.gov.tw/opendatadoc/Forecast/F-D0047-001_093.pdf)).
- `LocationName` and `ElementName` are case-sensitive: `locationName` is ignored and returns all 22 counties (about 1 MB).
- For 2026-12-11, clothes differed between the parts in 3 of 22 counties before and 14 now. One winter day only.

## Not now
Townships (option C). They differ within a county (臺中 大甲 felt 16–19°C, 大里 22–27°C) but need a shared browser location and a file per county.
