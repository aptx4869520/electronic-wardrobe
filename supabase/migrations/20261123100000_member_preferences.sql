-- The member's own preferences (owner, 2026-11-23), kept on their personal workspace:
-- currency: the currency their prices are written and shown in (ISO 4217). Null until they choose;
--   the app then goes by their country, and New Taiwan dollars where it cannot tell. Prices are whole
--   units and are not converted when it changes.
-- weather_place: the place the day's weather is for, a county or city from the Central Weather
--   Administration's list; null means "where I am" (the browser's location).
alter table public.workspaces
  add column currency text check (currency is null or currency ~ '^[A-Z]{3}$'),
  add column weather_place text check (weather_place is null or (char_length(weather_place) between 2 and 10));
