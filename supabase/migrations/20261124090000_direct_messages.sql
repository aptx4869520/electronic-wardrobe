-- Friend chat, phase 1 (ADR 0095): one conversation per pair of members, text messages, and how far
-- each side has read. Who may send (friends, or an administrator, and nobody across a block) is
-- checked by the server on every send; a conversation is never deleted when a friendship ends, so it
-- stays readable for both. Phase 2 adds shared looks, pieces and pictures as further message kinds.
create table public.conversations (
  id text primary key,
  -- The pair, smaller id first, so a pair has exactly one conversation.
  member_a text not null references public.app_users (id) on delete cascade,
  member_b text not null references public.app_users (id) on delete cascade,
  created_at timestamptz not null default now(),
  last_message_at timestamptz,
  -- Read up to here (the newest message each side has seen); null before the first look.
  a_read_at timestamptz,
  b_read_at timestamptz,
  -- An administrator who wrote to a member who is not their friend (ADR 0095 addendum): the member
  -- may answer them here while neither has blocked the other.
  admin_id text references public.app_users (id) on delete set null,
  constraint conversations_pair_ordered check (member_a < member_b),
  unique (member_a, member_b)
);

create index conversations_member_b_idx on public.conversations (member_b, last_message_at desc);
create index conversations_member_a_idx on public.conversations (member_a, last_message_at desc);

create table public.messages (
  id text primary key,
  conversation_id text not null references public.conversations (id) on delete cascade,
  sender_id text not null references public.app_users (id) on delete cascade,
  kind text not null default 'text' check (kind in ('text')),
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  created_at timestamptz not null default now()
);

create index messages_conversation_idx on public.messages (conversation_id, created_at desc, id desc);
-- The send rate limit counts a member's own recent messages.
create index messages_sender_idx on public.messages (sender_id, created_at desc);

-- Reached only through the server, like the other application tables: RLS on, no API grants.
alter table public.conversations enable row level security;
alter table public.messages enable row level security;

do $$
declare
  exposed_role text;
begin
  foreach exposed_role in array array['anon', 'authenticated']
  loop
    if exists (select 1 from pg_roles where rolname = exposed_role) then
      execute format('revoke all privileges on table public.conversations from %I', exposed_role);
      execute format('revoke all privileges on table public.messages from %I', exposed_role);
    end if;
  end loop;
end;
$$;

-- The doorbell (ADR 0094 item 3): a signed-in member may listen to the private broadcast channel
-- "inbox:<their Supabase user id>" and to no other. Nobody may send on it from the browser (no insert
-- policy); the server rings it with its secret key. A ring carries no content.
do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'realtime')
     and exists (select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
                  where n.nspname = 'realtime' and c.relname = 'messages') then
    execute $policy$
      create policy "Members listen to their own inbox"
        on realtime.messages for select to authenticated
        using (
          realtime.messages.extension = 'broadcast'
          and (select realtime.topic()) = 'inbox:' || (select auth.uid())::text
        )
    $policy$;
  end if;
end;
$$;
