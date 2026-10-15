-- Image metadata for garment assets (docs/MEDIA_ARCHITECTURE.md step 1, ADR 0011).
--
-- width and height are the stored display image's pixel size; processor_version records how
-- it was produced (for example a background-removal cutout or the photo fallback), so assets
-- can be reprocessed selectively later. All three are required once an asset is ready and
-- stay null while an upload is pending or failed. Existing rows: none in any environment yet,
-- but the check is written so that pre-existing ready rows without metadata would be rejected
-- loudly rather than silently accepted.
--
-- Forward-only: to revert, drop the constraint and the three columns.

alter table public.assets
  add column width integer check (width between 1 and 10000),
  add column height integer check (height between 1 and 10000),
  add column processor_version text
    check (processor_version is null or (btrim(processor_version) <> '' and length(processor_version) <= 64));

alter table public.assets
  add constraint assets_ready_has_image_metadata
    check (
      lifecycle_state <> 'ready'
      or (width is not null and height is not null and processor_version is not null)
    );
