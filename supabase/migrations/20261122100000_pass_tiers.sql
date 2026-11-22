-- Three prepaid passes (ADR 0099): Standard keeps the old plan products ("monthly", "yearly"); Plus and
-- Pro add their own. A subscription's `plan` is the product bought last, which names its pass.
-- Only widens two checks: no row changes.

alter table public.payments drop constraint payments_product_check;
alter table public.payments add constraint payments_product_check check (product in (
  'pack50', 'pack150', 'pack400',
  'monthly', 'yearly', 'plus_monthly', 'plus_yearly', 'pro_monthly', 'pro_yearly'
));

alter table public.subscriptions drop constraint subscriptions_plan_check;
alter table public.subscriptions add constraint subscriptions_plan_check check (plan in (
  'monthly', 'yearly', 'plus_monthly', 'plus_yearly', 'pro_monthly', 'pro_yearly'
));
