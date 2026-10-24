-- Adding friends at once (ADR 0023 addendum, 2026-10-24). A member may let anyone who types their
-- code become a friend without being asked (off by default). A QR code shown on screen carries a pass
-- that works for ten minutes: scanning it in person makes you friends at once, while a screenshot of it
-- that travels further soon stops doing so. Both columns are new, so earlier deployments ignore them.
alter table public.app_users
  add column friend_code_auto_accept boolean not null default false,
  add column qr_pass text,
  add column qr_pass_expires_at timestamptz,
  add constraint app_users_qr_pass_format check (qr_pass is null or qr_pass ~ '^[A-Za-z0-9_-]{22}$'),
  add constraint app_users_qr_pass_expiry check ((qr_pass is null) = (qr_pass_expires_at is null));
