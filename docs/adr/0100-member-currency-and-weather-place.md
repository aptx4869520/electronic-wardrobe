# ADR 0100: The member's currency, and a place for the day's weather

Date: 2026-11-23

## Status

Accepted by the owner on 2026-11-23: "幣別現在做"; "天氣用中央氣象署"; "天氣也是可以在 setting 設定 預設會定位
但可以自己改變". Amends ADR 0082's addendum (prices in the visitor's currency on Plans).

## Context

Every price of a piece or a wish was written and shown as New Taiwan dollars. International members
would write their own currency's amounts and read them as NT$. Supporting many currencies costs about
the same as supporting two, as long as one wardrobe uses one currency: formatting comes from
`Intl.NumberFormat`. What does cost is mixing currencies inside a wardrobe, because totals, cost per wear
and spending by month would then need exchange rates.

## Decision

- Each member has one wardrobe currency (`workspaces.currency`, ISO 4217), chosen in Settings →
  Preferences from the currencies the site already shows on Plans (`SHOWN_CURRENCIES`, 20). Until they
  choose, their country decides (Vercel's `x-vercel-ip-country`), and NT$ where it cannot tell.
- Prices stay whole units in the same integer columns. Changing the currency converts nothing: a price is
  what the member wrote. Cents are not kept (US$29.99 is written 30); decimals would need a column change.
- Pages that show the member's prices wrap them in `PriceScope`; components read `usePrice()` /
  `useCurrencySymbol()`. Outside a scope (friends' closets, the demo) prices read as NT$, as before.
- Plans shows its NT$ approximation in the member's chosen currency (NT$ alone when they chose NT$);
  without a choice, by country as before. Payment stays NT$ through ECPay.
- `workspaces.weather_place`: a county or city from the Central Weather Administration's list
  (`features/weather/places.ts`), or null for "where I am" (the browser's location, matched to the
  nearest county within 120 km). The CWA covers Taiwan only. Its open data is free, may be used in
  products with attribution, and needs an API key the owner registers.

## Consequences

- Migration `20261123100000_member_preferences` adds both columns. Reads of them fall back (country, then
  NT$; automatic place) when they cannot be read, so a deployment ahead of the migration still renders.
- A friend's prices show as NT$ even if the friend chose another currency (not loaded with their pieces).
- Weather outside Taiwan needs another source later (MET Norway is free for commercial use under CC BY
  4.0 but its terms must be accepted by a person; Open-Meteo's free tier is non-commercial only).
