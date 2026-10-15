begin;

create extension if not exists pgtap with schema extensions;

select plan(32);

select has_table('public', 'app_users', 'app_users exists');
select has_table('public', 'auth_identities', 'auth_identities exists');
select has_table('public', 'workspaces', 'workspaces exists');
select has_table('public', 'workspace_memberships', 'workspace_memberships exists');
select has_table('public', 'garments', 'garments exists');
select has_table('public', 'assets', 'assets exists');
select has_table('public', 'garment_assets', 'garment_assets exists');
select has_table('public', 'outfits', 'outfits exists');
select has_table('public', 'outfit_items', 'outfit_items exists');

select ok(
  (select relrowsecurity from pg_class where oid = 'public.app_users'::regclass),
  'app_users has RLS enabled'
);
select ok(
  (select relrowsecurity from pg_class where oid = 'public.auth_identities'::regclass),
  'auth_identities has RLS enabled'
);
select ok(
  (select relrowsecurity from pg_class where oid = 'public.workspaces'::regclass),
  'workspaces has RLS enabled'
);
select ok(
  (select relrowsecurity from pg_class where oid = 'public.workspace_memberships'::regclass),
  'workspace_memberships has RLS enabled'
);
select ok(
  (select relrowsecurity from pg_class where oid = 'public.garments'::regclass),
  'garments has RLS enabled'
);
select ok(
  (select relrowsecurity from pg_class where oid = 'public.assets'::regclass),
  'assets has RLS enabled'
);
select ok(
  (select relrowsecurity from pg_class where oid = 'public.garment_assets'::regclass),
  'garment_assets has RLS enabled'
);
select ok(
  (select relrowsecurity from pg_class where oid = 'public.outfits'::regclass),
  'outfits has RLS enabled'
);
select ok(
  (select relrowsecurity from pg_class where oid = 'public.outfit_items'::regclass),
  'outfit_items has RLS enabled'
);

create schema test_helpers;

create function test_helpers.throws_sqlstate(statement text, expected_sqlstate text)
returns boolean
language plpgsql
as $$
begin
  execute statement;
  set constraints all immediate;
  set constraints all deferred;
  return false;
exception
  when others then
    return sqlstate = expected_sqlstate;
end;
$$;

insert into public.app_users (id, username, display_name)
values
  ('user_a', 'alice', 'Alice'),
  ('user_b', 'bob', 'Bob');

insert into public.auth_identities (id, app_user_id, provider, provider_subject)
values ('identity_a', 'user_a', 'firebase', 'firebase-a');

insert into public.workspaces (id, kind, display_name, created_by_app_user_id)
values
  ('workspace_a', 'personal', 'Alice wardrobe', 'user_a'),
  ('workspace_b', 'personal', 'Bob wardrobe', 'user_b');

insert into public.workspace_memberships (workspace_id, app_user_id, role)
values
  ('workspace_a', 'user_a', 'owner'),
  ('workspace_b', 'user_b', 'owner');

insert into public.garments (id, workspace_id, name, category)
values
  ('garment_a', 'workspace_a', 'A coat', 'outerwear'),
  ('garment_a2', 'workspace_a', 'A shirt', 'tops'),
  ('garment_b', 'workspace_b', 'B coat', 'outerwear');

insert into public.assets (
  id, workspace_id, storage_provider, storage_key, mime_type, byte_size, lifecycle_state,
  width, height, processor_version
)
values
  ('asset_a', 'workspace_a', 'supabase', 'a/front.webp', 'image/webp', 100, 'ready', 800, 800, 'test'),
  ('asset_a2', 'workspace_a', 'supabase', 'a/front-2.webp', 'image/webp', 100, 'ready', 800, 800, 'test'),
  ('asset_b', 'workspace_b', 'supabase', 'b/front.webp', 'image/webp', 100, 'ready', 800, 800, 'test');

insert into public.outfits (id, workspace_id, name)
values
  ('outfit_a', 'workspace_a', 'Look A'),
  ('outfit_b', 'workspace_b', 'Look B');

select ok(
  test_helpers.throws_sqlstate(
    $$insert into public.auth_identities
      (id, app_user_id, provider, provider_subject)
      values ('identity_duplicate', 'user_b', 'firebase', 'firebase-a')$$,
    '23505'
  ),
  'one provider subject cannot link to two application users'
);

select ok(
  test_helpers.throws_sqlstate(
    $$insert into public.workspaces
      (id, kind, display_name, created_by_app_user_id)
      values ('workspace_a2', 'personal', 'Second personal', 'user_a')$$,
    '23505'
  ),
  'one creator cannot have two personal workspaces'
);

select ok(
  test_helpers.throws_sqlstate(
    $$insert into public.garment_assets
      (workspace_id, garment_id, asset_id, role)
      values ('workspace_a', 'garment_a', 'asset_b', 'front')$$,
    '23503'
  ),
  'garment assets cannot cross workspace boundaries'
);

insert into public.garment_assets (workspace_id, garment_id, asset_id, role)
values ('workspace_a', 'garment_a', 'asset_a', 'front');

select ok(
  test_helpers.throws_sqlstate(
    $$insert into public.garment_assets
      (workspace_id, garment_id, asset_id, role)
      values ('workspace_a', 'garment_a', 'asset_a2', 'front')$$,
    '23505'
  ),
  'a garment has at most one canonical front asset'
);

select ok(
  test_helpers.throws_sqlstate(
    $$insert into public.garment_assets
      (workspace_id, garment_id, asset_id, role)
      values ('workspace_a', 'garment_a', 'asset_a2', 'thumbnail')$$,
    '23514'
  ),
  'invalid garment asset roles are rejected'
);

select ok(
  test_helpers.throws_sqlstate(
    $$insert into public.outfit_items
      (workspace_id, outfit_id, garment_id, position)
      values ('workspace_a', 'outfit_a', 'garment_b', 0)$$,
    '23503'
  ),
  'outfit items cannot cross workspace boundaries'
);

insert into public.outfit_items (workspace_id, outfit_id, garment_id, position)
values ('workspace_a', 'outfit_a', 'garment_a', 0);

select ok(
  test_helpers.throws_sqlstate(
    $$insert into public.outfit_items
      (workspace_id, outfit_id, garment_id, position)
      values ('workspace_a', 'outfit_a', 'garment_a', 1)$$,
    '23505'
  ),
  'an outfit cannot contain the same garment twice'
);

select ok(
  test_helpers.throws_sqlstate(
    $$insert into public.outfit_items
      (workspace_id, outfit_id, garment_id, position)
      values ('workspace_a', 'outfit_a', 'garment_a2', 0)$$,
    '23505'
  ),
  'an outfit cannot contain two garments at the same position'
);

select ok(
  test_helpers.throws_sqlstate(
    $$delete from public.workspace_memberships
      where workspace_id = 'workspace_a' and app_user_id = 'user_a'$$,
    '23514'
  ),
  'the last active workspace owner cannot be removed'
);

select ok(
  test_helpers.throws_sqlstate(
    $$delete from public.garments where workspace_id = 'workspace_a' and id = 'garment_a'$$,
    '23503'
  ),
  'a garment used by an outfit cannot be deleted on its own'
);

select ok(
  test_helpers.throws_sqlstate(
    $$insert into public.assets
      (id, workspace_id, storage_provider, storage_key, mime_type, byte_size, lifecycle_state)
      values ('asset_no_size', 'workspace_a', 'supabase', 'a/no-size.webp', 'image/webp', 100, 'ready')$$,
    '23514'
  ),
  'a ready asset must record its width, height, and processor version'
);

select lives_ok(
  $$insert into public.assets
    (id, workspace_id, storage_provider, storage_key, mime_type, byte_size, lifecycle_state)
    values ('asset_pending', 'workspace_a', 'supabase', 'a/pending.jpg', 'image/jpeg', 100, 'pending')$$,
  'a pending asset may omit image metadata until it is processed'
);

select ok(
  test_helpers.throws_sqlstate(
    $$update public.assets set width = 0 where id = 'asset_a'$$,
    '23514'
  ),
  'asset dimensions must be positive'
);

-- Deleting a workspace must cascade through outfits, outfit items, and garments in one
-- statement; an immediately checked RESTRICT would reject it before outfit_items cascade.
select lives_ok(
  $$delete from public.workspaces where id = 'workspace_a'$$,
  'a workspace that has outfits can be deleted with all of its data'
);

select * from finish();
rollback;

