# ADR 0092: A pixel character on each member's profile

Date: 2026-11-20

## Status

Accepted by the owner on 2026-11-20 ("用 A，像素小人風格 之後搭配 C"; "用 nano-banana B 版 但是頭不要這麼大
比例更接近 A"; then "要讓動作是可以貼近原照片"; then "是否可以有兩種版本可選 B 試作的和第三次"; then "採用修長版", after run 9 "改回原本的措辭", and after run 11 "My pose 改用 R").
Priced "每次 1 點，第一次免費", one picture per run.

## Context

The owner wants a small figure on each profile, made from the member's own photo. A paid trial on
2026-11-20 (one Unsplash portrait, 7 runs) compared google/nano-banana (three prompts), nano-banana-pro,
flux-kontext-pro, seedream-4 and qwen-image-edit. nano-banana kept the cap, jacket stripes, jeans and
shoes and drew a clean chibi sprite for US$0.039; pro was a little finer at US$0.15; the others lost the
face, the proportions or the pixel look.

## Decision

1. Made by google/nano-banana on Replicate from one photo and our own style text (no brand, studio or
   game named): a full-body pixel sprite, white background, clean outline. The member picks one of two
   looks (`CHARACTER_STYLES`, `character-style.ts`): "Chibi" (the trial's B text: big head, standing,
   facing front) or "My pose" (a sentence of its own asks to copy the pose exactly; about 2.5 heads
   asked, 2.2 to 3.8 drawn). Before
   it is sent the photo is cut close to the person when its backdrop is plain (`personBox`), so the
   model draws a large figure.
2. Cleaned on our server: trimmed, snapped to a grid `CHARACTER_GRID_HEIGHT` pixels tall (nearest
   neighbour), cut to 32 colours, and the white or light-grey background and ground shadow that touch
   the edges made transparent. Kept as that small PNG and shown enlarged with `image-rendering: pixelated`.
3. The photo is never kept: it goes to Replicate inside the request and is dropped. The member ticks that
   they agree to that before the photo is sent.
4. `app_users.character_url` points at `/api/character/<user>?v=<hash>` (signed-in members, like the
   avatar); the PNG is `characters/<user>.png` in the private bucket. `character_free_used_at` records
   the free first run.
5. The first run is free; each later one costs `POINT_COST.character` (1 point). A run that fails gives
   the point, or the free run, back. Members the owner lets try on freely are not charged.
6. Start, then ask again until ready (as touch-ups, ADR 0040): a signed job token carries the
   prediction, the member and how it was paid; it is good for 15 minutes.
7. Later (owner's "C"): the character can be redrawn wearing pieces from the closet.

## Consequences

- Migration `20261120090000_member_character.sql` adds the two columns (nothing existing changes).
- Replicate receives the member's photo for the run; its retention follows Replicate's API policy.
- Checked: unit tests (pixel clean-up on a drawn figure: white inside kept, shadow dropped, 32 colours,
  full grid height; the service's free run, point, give-backs, old or foreign jobs, removal); the local
  database test that two runs at once get one free run; the card on a removed temp page at 1280px and
  375px (consent before the photo, sprite at exactly twice its size, no console errors); the clean-up
  on the trial's own pictures. Live runs on the trial photo: run 1 (head a third, "64×96 sprite") drew
  a tiny figure and added a bag; run 2 (photo's pose) kept the pose with a tiny head; run 3 (crop plus
  "about 2.5 heads") kept pose and sleeves, head about a third (the "My pose" look, commit 8fbc6a7); run
  4 ("two heads, head 40%") dropped the pose, so a bigger head became the separate "Chibi" look. The
  look choice is unit tested and was clicked on a removed temp page. Cloud migration applied 2026-11-20
  and read back. Run 5 (7 runs): the member-neutral "Chibi" text on the trial photo matched the trial's
  B; three more Unsplash photos (men, busy street backdrops, so no crop) drew cleanly in both looks with
  clothes, beard, sunglasses and hand gesture kept. On those three "My pose" also came out with a big
  head (about 2.5 heads), so the two looks differ mainly in pose there. Run 6 (4 runs) asked for a
  slimmer build: about 3.5 to 4 heads, clearly apart from "Chibi", poses kept better. Run 7 (4 runs,
  "exactly three heads") spread 2.7 to 3.8 and dropped one gesture. Run 8 (10 runs, three more Unsplash
  women plus repeats): the old "My pose" text drew 2.3 to 2.7 heads on the new women (the trial photo
  was the outlier), the slimmer text 3.3 to 4 with poses kept; three tries of the same photo varied
  (one of six came out big-headed). The slimmer text is now "My pose" (owner: "採用修長版"). Run 9
  (17 runs, the trial photo and three more Unsplash women, all four texts): "Chibi" about 2 heads;
  the old "My pose" 2.3 to 2.5 on the new women; the slimmer text 3 to 4, poses kept on the new women
  but the trial photo's crossed legs lost this time; "exactly three heads" 2.2 to 3.5 and one outfit's
  colour changed. The owner saw the old "My pose" text keep the photo's pose far more steadily than the
  slimmer one (about 9 of 11 against 11 of 15 kept in full), so "My pose" went back to "about 2.5":
  the two looks now differ mainly in pose, and a text that keeps the pose and draws a slimmer build is
  still being tried. Run 10 (12 runs) moved the pose into its own sentence ("copy their pose exactly
  ... do not straighten or simplify") with slim words: all poses kept but 4 to 6 heads, faces too small.
  Run 11 (12 runs) put the head back: "about 2.5 heads, a big head and a small slim body" ("R") kept all
  6 poses at 3 to 3.8 heads; "about 3 heads, head a third of the height" ("S") lost one pose and swung
  2.5 to 4.5. Run 12 (9 runs) checked R on five more photos and repeats: 7 of 9 poses kept in full (a
  walk only half kept; a tracksuit's wide stance became a hand on the hip), 2.2 to 3.5 heads; the two
  men on busy backdrops still came out chibi-like. R is now "My pose". Not checked: a signed-in run end
  to end.
