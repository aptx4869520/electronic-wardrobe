-- The member's own body for the mannequin try-on (ADR 0077), saved when they apply the sliders.
-- body: the applied measurements in cm, e.g. {"height": 160, "shoulders": 38, "chest": 88, "waist": 74,
-- "hips": 100} with an optional body template. The app checks keys and ranges (body-key.ts readBody);
-- the database only keeps it an object, like garments.measurements. Null is the default mannequin.
-- Only the member's own session reads it: friends' views never select it.

alter table public.workspaces add column body jsonb;
alter table public.workspaces add constraint workspaces_body_check check (
  body is null or jsonb_typeof(body) = 'object'
);
