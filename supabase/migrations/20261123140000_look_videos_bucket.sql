-- Private Storage bucket for look videos (ADR 0103): FASHN image-to-video clips made from a member's
-- photo try-on, 5 or 10 seconds, MP4. Like garment-images, no storage.objects policy grants the
-- anonymous or authenticated roles anything: every access goes through the server, which checks the
-- session and workspace and then uses the service key or a short-lived signed URL.
--
-- Forward-only: to revert, empty the bucket and delete its row from storage.buckets.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('look-videos', 'look-videos', false, 26214400, array['video/mp4'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;
