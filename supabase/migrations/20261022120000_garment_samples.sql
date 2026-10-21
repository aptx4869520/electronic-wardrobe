-- Sample pieces (ADR 0044): a new account starts with a few pieces and one look, so a first-time
-- member sees how the closet, Compose and Model work. They are ordinary garments the member owns
-- and can edit or delete; this flag only labels them "Sample" in the closet.
alter table public.garments
  add column is_sample boolean not null default false;
