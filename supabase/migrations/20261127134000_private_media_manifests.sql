-- Private server-side photo workflows keep transient JSON manifests beside image outputs.
-- Existing ownership/RLS policies are unchanged; JSON does not make this bucket public.
update storage.buckets
set allowed_mime_types = array_append(allowed_mime_types, 'application/json')
where id = 'garment-images'
  and allowed_mime_types is not null
  and not ('application/json' = any(allowed_mime_types));
