-- A member's pixel character (ADR 0092): the address of the PNG made from their photo, and when they
-- used the free first run. The photo itself is never stored.

alter table public.app_users add column character_url text;
alter table public.app_users add column character_free_used_at timestamptz;
alter table public.app_users add constraint app_users_character_url_check check (
  character_url is null or char_length(character_url) between 1 and 200
);
