-- The try-on picture a member chose to show friends for one look (ADR 0078): a picture made on
-- their own body, pinned as it was when they shared it. Null means friends see the default
-- mannequin's picture of the look, as before. The app checks that the picture is a finished one of
-- this look in the same workspace before pinning it; a picture made again later is not followed.

alter table public.outfits add column friend_try_on_id text;
alter table public.outfits add constraint outfits_friend_try_on_id_check check (
  friend_try_on_id is null or friend_try_on_id ~ '^tryon_[0-9a-f-]{36}$'
);
