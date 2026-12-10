-- VIP and referral codes (ADR 0110, owner 2026-12-10).
-- Reached only through the server, like the other application tables: RLS on, no API grants.

-- VIP, given by an administrator until a date: point packs at cost plus a fee, and Pro's features.
-- Not a subscription (no payment stands behind it) and not the no-charge list (TRY_ON_UNLIMITED_EMAILS).
-- A change closes the open row and adds another, so every grant that was ever given can be read back.
create table public.vip_grants (
  id text primary key check (btrim(id) <> ''),
  workspace_id text not null references public.workspaces (id) on delete cascade,
  -- Added to the cost of a point, in percent.
  fee_percent integer not null check (fee_percent between 0 and 100),
  -- The most NT$ of VIP packs paid for in one month (Asia/Taipei).
  monthly_cap_ntd integer not null check (monthly_cap_ntd > 0),
  note text not null default '' check (char_length(note) <= 80),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  granted_by text references public.app_users (id) on delete set null,
  -- Closed early, or replaced by a newer grant.
  revoked_at timestamptz,
  revoked_by text references public.app_users (id) on delete set null,
  created_at timestamptz not null default now(),
  check (ends_at > starts_at)
);

-- One open grant a member; one past its end stays open until the next grant closes it.
create unique index vip_grants_one_open on public.vip_grants (workspace_id) where revoked_at is null;
create index vip_grants_workspace_idx on public.vip_grants (workspace_id, created_at desc);

-- An order keeps the points it was made with, as it keeps its price: a grant that ends or changes before
-- the payment arrives does not change it. Null: the offer's own points (and every order before this).
alter table public.payments
  add column points integer check (points > 0),
  add column vip_grant_id text references public.vip_grants (id) on delete restrict;

-- A member's own referral code. Apart from the friend code, which can be reset and makes friends.
create table public.referral_codes (
  app_user_id text primary key references public.app_users (id) on delete cascade,
  code text not null unique check (code ~ '^[2-9A-HJ-NP-Z]{8}$'),
  created_at timestamptz not null default now()
);

-- Who came in with whose code: one row a new account, written once and never changed. The referrer's
-- account may go; the row stays.
create table public.referrals (
  referee_app_user_id text primary key references public.app_users (id) on delete cascade,
  referrer_app_user_id text references public.app_users (id) on delete set null,
  code text not null,
  created_at timestamptz not null default now(),
  check (referee_app_user_id <> referrer_app_user_id)
);
create index referrals_referrer_idx on public.referrals (referrer_app_user_id, created_at desc);

alter table public.credit_entries drop constraint credit_entries_reason_check;
alter table public.credit_entries add constraint credit_entries_reason_check check (reason in (
  'signup_grant', 'monthly_grant', 'subscription_grant', 'purchase', 'spend', 'refund', 'adjustment', 'referral_bonus'
));

alter table public.vip_grants enable row level security;
alter table public.referral_codes enable row level security;
alter table public.referrals enable row level security;

do $$
declare
  exposed_role text;
  exposed_table text;
begin
  foreach exposed_role in array array['anon', 'authenticated']
  loop
    if exists (select 1 from pg_roles where rolname = exposed_role) then
      foreach exposed_table in array array['vip_grants', 'referral_codes', 'referrals']
      loop
        execute format('revoke all privileges on table public.%I from %I', exposed_table, exposed_role);
      end loop;
    end if;
  end loop;
end;
$$;
