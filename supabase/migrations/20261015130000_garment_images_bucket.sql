-- Private Storage bucket for garment images (ADR 0009, ADR 0011).
--
-- No storage.objects policy grants anonymous or Supabase-authenticated roles anything: the app
-- does not use Supabase Auth, so every object access goes through the Next.js server, which
-- checks the Firebase session and workspace and then uses the service role or a short-lived
-- signed URL. The limits mirror MEDIA_POLICY: 10 MiB per object, JPEG/PNG/WebP only.
--
-- Forward-only: to revert, empty the bucket and delete its row from storage.buckets.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('garment-images', 'garment-images', false, 10485760, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;
