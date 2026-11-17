-- Points, payments and subscriptions (ADR 0080, 0082). One point is one FASHN credit.
-- Reached only through the server, like the other application tables: RLS on, no API grants.

-- Append-only ledger: a member's balance is the sum of `delta`. Never updated or deleted by the app.
-- `pool`: 'plan' points (the free grants and a plan's monthly points, capped when topped up) are
-- spent before 'paid' ones (bought packs, which do not expire).
-- (workspace_id, reason, reference) is unique, so a retried request or a repeated payment
-- notification never counts twice.
create table public.credit_entries (
  id text primary key check (btrim(id) <> ''),
  workspace_id text not null references public.workspaces (id) on delete cascade,
  pool text not null check (pool in ('plan', 'paid')),
  delta integer not null check (delta <> 0),
  reason text not null check (reason in (
    'signup_grant', 'monthly_grant', 'subscription_grant', 'purchase', 'spend', 'refund', 'adjustment'
  )),
  -- What the entry is for: a try-on look, an upload, a payment or a month.
  reference text not null check (btrim(reference) <> ''),
  created_at timestamptz not null default now()
);

create unique index credit_entries_once on public.credit_entries (workspace_id, reason, reference, pool);
create index credit_entries_workspace_idx on public.credit_entries (workspace_id, created_at desc);

-- One row per checkout sent to the payment provider. No card data is ever stored.
create table public.payments (
  id text primary key check (btrim(id) <> ''),
  -- Financial records outlive nothing by accident: a workspace with payments cannot be deleted.
  workspace_id text not null references public.workspaces (id) on delete restrict,
  provider text not null check (provider in ('ecpay')),
  -- The order number sent to the provider (ECPay: up to 20 letters and digits).
  merchant_trade_no text not null unique check (merchant_trade_no ~ '^[A-Za-z0-9]{1,20}$'),
  product text not null check (product in ('pack50', 'pack150', 'pack400', 'monthly', 'yearly')),
  amount_ntd integer not null check (amount_ntd > 0),
  status text not null default 'pending' check (status in ('pending', 'paid', 'failed')),
  -- The provider's own trade number and result, for reconciling.
  provider_trade_no text,
  provider_message text,
  simulated boolean not null default false,
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index payments_workspace_idx on public.payments (workspace_id, created_at desc);

-- A plan bought with recurring card payments (ECPay 定期定額). One live subscription per member.
create table public.subscriptions (
  id text primary key check (btrim(id) <> ''),
  workspace_id text not null references public.workspaces (id) on delete cascade,
  plan text not null check (plan in ('monthly', 'yearly')),
  -- active: renewing; canceled: no more charges, its points continue until current_period_end.
  status text not null check (status in ('active', 'canceled')),
  -- The payment whose order the recurring charges belong to.
  payment_id text not null unique references public.payments (id) on delete restrict,
  current_period_end timestamptz not null,
  -- Charges made so far, from the provider's notifications (TotalSuccessTimes).
  charges integer not null default 1 check (charges >= 1),
  canceled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index subscriptions_one_live on public.subscriptions (workspace_id) where status = 'active';
create index subscriptions_workspace_idx on public.subscriptions (workspace_id, current_period_end desc);

alter table public.credit_entries enable row level security;
alter table public.payments enable row level security;
alter table public.subscriptions enable row level security;

do $$
declare
  exposed_role text;
  exposed_table text;
begin
  foreach exposed_role in array array['anon', 'authenticated']
  loop
    if exists (select 1 from pg_roles where rolname = exposed_role) then
      foreach exposed_table in array array['credit_entries', 'payments', 'subscriptions']
      loop
        execute format('revoke all privileges on table public.%I from %I', exposed_table, exposed_role);
      end loop;
    end if;
  end loop;
end;
$$;
