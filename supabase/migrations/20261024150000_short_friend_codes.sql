-- Short friend codes (ADR 0023 addendum, 2026-10-24): eight characters from 2-9 and A-Z without I and
-- O, shown as K7QM-2XPA. Existing long codes are cleared; each member gets a short one the next time
-- their friends page asks for it, so links shared before today stop working (agreed by the owner).
-- The old long format stays allowed for now: a deployment still running the old code makes long codes,
-- and the new code replaces any long one it reads. A later migration drops the long format.
alter table public.app_users drop constraint app_users_invite_code_format;

update public.app_users set invite_code = null where invite_code is not null;

alter table public.app_users
  add constraint app_users_invite_code_format
    check (
      invite_code is null
      or invite_code ~ '^[2-9A-HJ-NP-Z]{8}$'
      or invite_code ~ '^[A-Za-z0-9_-]{16,64}$'
    );
