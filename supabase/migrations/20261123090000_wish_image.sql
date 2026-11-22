-- A wish may carry a picture (owner, 2026-11-23): from the shop or a photo, so it can be seen beside
-- the closet and tried on the member's model. The bytes live in the private garment-images bucket
-- under the workspace; image_url is the app's own address for them, versioned by their hash.
alter table public.wishes
  add column image_url text check (image_url is null or (char_length(image_url) <= 200 and image_url ~ '^/api/wish-image/wish_'));
