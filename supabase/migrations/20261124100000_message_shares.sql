-- Friend chat, phase 2 (ADR 0095): a message may share one of the sender's looks, pieces or kept photos.
-- Only which one is stored (`ref_id`); what it shows is read again by the server every time, from the
-- sender's wardrobe and under the friends' visibility rules, so a deleted or hidden thing is shown as
-- gone (owner, 2026-11-24: "跟著原物變"). A share may carry a line of text, or none.
alter table public.messages drop constraint messages_kind_check;
alter table public.messages drop constraint messages_body_check;

alter table public.messages add column ref_id text;

alter table public.messages
  add constraint messages_kind_check check (kind in ('text', 'look', 'piece', 'photo')),
  add constraint messages_body_check check (char_length(body) <= 2000),
  add constraint messages_content_check check (
    (kind = 'text' and ref_id is null and char_length(btrim(body)) >= 1)
    or (kind <> 'text' and ref_id is not null and char_length(btrim(ref_id)) between 1 and 128)
  );
