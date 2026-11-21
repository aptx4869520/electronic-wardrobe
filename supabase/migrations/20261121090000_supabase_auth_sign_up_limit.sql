-- The sign-up limit moves into Supabase Auth's Before User Created hook (ADR 0094, proposal 0002).
-- It runs before any account is made, for every way of signing up (email and password, email link,
-- Google, GitHub), and keeps ADR 0051's rules: at most 30 new accounts per network per hour and 100
-- per day, the address kept only as a keyed hash, one sign-up at a time per address, and a failure
-- lets the sign-up through. The hash key lives in Supabase Vault as `sign_up_hash_secret`; it is set
-- per environment and never written here. Without it the hook lets sign-ups through.

create or replace function public.before_user_created_sign_up_limit(event jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_address text := nullif(btrim(event->'metadata'->>'ip_address'), '');
  v_secret text;
  v_hash text;
  v_hour integer;
  v_day integer;
begin
  if v_address is null then
    return '{}'::jsonb;
  end if;

  select decrypted_secret into v_secret
    from vault.decrypted_secrets
   where name = 'sign_up_hash_secret'
   limit 1;
  if v_secret is null or v_secret = '' then
    return '{}'::jsonb;
  end if;

  v_hash := encode(extensions.hmac(v_address, v_secret, 'sha256'), 'hex');
  perform pg_advisory_xact_lock(hashtext('sign-up:' || v_hash));
  delete from public.sign_up_events where created_at < now() - interval '1 day';

  select count(*) filter (where created_at > now() - interval '1 hour'), count(*)
    into v_hour, v_day
    from public.sign_up_events
   where address_hash = v_hash;

  if v_hour >= 30 or v_day >= 100 then
    return jsonb_build_object('error', jsonb_build_object(
      'http_code', 429,
      'message', 'Too many new accounts from this network. Try again later.'));
  end if;

  insert into public.sign_up_events (address_hash) values (v_hash);
  return '{}'::jsonb;
exception
  when others then
    -- As ADR 0051: a database problem never stops someone from signing up.
    return '{}'::jsonb;
end;
$$;

revoke execute on function public.before_user_created_sign_up_limit(jsonb) from public;
do $$
declare
  exposed_role text;
begin
  foreach exposed_role in array array['anon', 'authenticated']
  loop
    if exists (select 1 from pg_roles where rolname = exposed_role) then
      execute format('revoke execute on function public.before_user_created_sign_up_limit(jsonb) from %I', exposed_role);
    end if;
  end loop;
  if exists (select 1 from pg_roles where rolname = 'supabase_auth_admin') then
    grant execute on function public.before_user_created_sign_up_limit(jsonb) to supabase_auth_admin;
  end if;
end;
$$;

comment on function public.before_user_created_sign_up_limit(jsonb) is
  'Supabase Auth Before User Created hook: 30 new accounts per network per hour, 100 per day (ADR 0094).';
