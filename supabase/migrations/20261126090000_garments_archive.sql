-- The archive (owner, 2026-11-26): Plus and Pro move a piece here instead of deleting it. Reasons: sold,
-- given away, donated, thrown out (no longer owned), or stored (still owned, put away). An archived
-- piece leaves the closet, looks-to-make, weather picks and the piece count; its photos, record and
-- worn history stay. Null archived_at = in the wardrobe. Moving it back clears all six columns.
alter table public.garments
  add column archived_at timestamptz,
  add column archive_reason text,
  -- The day it left or was put away.
  add column archived_on date,
  -- What it sold for, in the member's currency (as purchase_price); only for a sale.
  add column sold_price integer,
  -- Where it was sold; only for a sale.
  add column sold_channel text,
  add column archive_note text;

alter table public.garments
  add constraint garments_archive_reason_check
    check (archive_reason is null or archive_reason in ('sold', 'given', 'donated', 'discarded', 'stored')),
  add constraint garments_sold_channel_check
    check (sold_channel is null or sold_channel in ('marketplace', 'friend', 'resale_shop', 'other')),
  add constraint garments_sold_price_check check (sold_price is null or sold_price >= 0),
  add constraint garments_archive_note_check check (archive_note is null or char_length(archive_note) <= 300),
  -- Archived exactly when there is a reason and a day; a price or channel only for a sale.
  add constraint garments_archive_consistent check (
    (archived_at is null and archive_reason is null and archived_on is null and sold_price is null and sold_channel is null and archive_note is null)
    or (archived_at is not null and archive_reason is not null and archived_on is not null
        and (archive_reason = 'sold' or (sold_price is null and sold_channel is null)))
  );

-- The archive list reads a workspace's archived pieces, newest first.
create index garments_workspace_archived_idx on public.garments (workspace_id, archived_on desc) where archived_at is not null;
