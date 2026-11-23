# ADR 0103: What Plus and Pro add beyond points

Date: 2026-11-23

## Status

Proposed; parts accepted by the owner on 2026-11-23 ("先重跑 eval 再選", "Pro 可存多組自己的身形",
"照建議" for high resolution and priority), the rule "盡可能採取功能多而不是破壞毛利的做法", "可以善用
FASHN的功能來幫我們劃分PLUS和PRO 拉高毛利", and "照這個定價，取消內含試穿". Builds on ADR 0099 (passes) and ADR 0102 (limits).

## Context

Pro is NT$799 for 180 points, Plus NT$399 for 86. Per point Pro is only a little cheaper, so it needs
things Plus cannot do. FASHN (docs.fashn.ai, read 2026-11-23) bills balanced 1k at 2 credits, 2k at 3,
4k at 4, and offers no paid queue or priority; speed only comes from a lower generation mode.

## Decision

1. **Priority (done)**: a Pro member is never held by the site's daily try-on limit
   (`tryOnLimitsFor`, `src/features/try-on/server/member-limits.ts`); their pictures still count
   toward it. No cost.
2. **The AI weather pick**: free once a day for Plus and three times for Pro, points after that, on
   Claude Haiku 5.5. The blind eval of prompt v2 (2026-11-23, about NT$32) broke no rule with any of the
   three models; the owner's preferred column fell on Haiku, Opus and Sonnet about evenly, so the
   cheapest (about NT$0.04 a pick) is taken ("用 Haiku"). Answers come as structured output, since Sonnet
   twice returned broken JSON in the eval.
3. **More bodies for Pro (done)**: Pro keeps up to five named bodies of its own, other members one
   (`member_bodies`, applied to the cloud on 2026-11-23 with the owner's "套用"; "My bodies" on Model).
4. **Tiers by FASHN features, priced above their cost**: a point sells for about NT$4.4-4.7 and costs
   about NT$2.47 when used, so features charged at more points than FASHN credits raise the margin the
   more they are used. Included try-ons, which lower it, are dropped.

   | Feature | Tier | FASHN credits | Points |
   |---|---|---|---|
   | Look video, 5 s, 720p (image-to-video) | Plus, Pro | 3 | 5 |
   | Look video, 5 s, 1080p | Pro | 6 | 9 |
   | Look video, 10 s, 1080p | Pro | 12 | 18 |
   | 2k picture | Pro | +1 a step | +2 a step |
   | Chosen or uploaded background | Pro | as usual | as usual |

   FASHN's image-to-video is experimental (docs, 2026-11-23): automatic motion, no runway preset, MP4,
   failed requests not charged. Samples (2026-11-23): a faceless mannequin barely moves, only light
   passes over it; a person shifts weight and changes pose in 90 s for 5 s at 720p. So videos are made
   from photo try-ons only ("影片只給照片試穿").
   **2k (done, 2026-11-23)**: for photo try-ons only, like videos. The mannequin's layering, masks and
   cut-out are drawn on a fixed 768 × 1024 canvas, so a 2k mannequin picture would mean redrawing that
   pipeline. A 2k job's key ends in "|hd2", so earlier keys and pictures are untouched; FASHN returned
   1770 × 2370 for a 2k portrait (65 s, 6 credits) and the result is kept up to 2560 px on its long side.
   Pro (or an account without limits) sees the switch on Model → Your photo, at 4 points a piece.
   **Look videos (done locally, 2026-11-23)**: on the Photos page, under a photo try-on opened large.
   Kept in try_on_looks as "video1|<photo id>|<size>", so the claim, its points, the refund when FASHN
   fails and the polling are the try-ons' own; mannequin lists leave "video" keys out. The MP4 goes to a
   private look-videos bucket (video/mp4, 25 MB), since garment-images takes images only and FASHN's own
   links are not kept. A video being made moves on whenever its photo is opened again. Tested end to
   end locally: 5 s 720p came back in about 90 s at 828 × 1108 and played from the bucket.
   **Studio backgrounds (done locally, 2026-11-23)**: Pro picks a studio for a new photo try-on's portrait:
   white (the default, unchanged), warm beige, concrete grey, charcoal, black or window light. The owner
   asked for "clean, empty studios of different styles, no objects", chose from samples, dropped sage and
   terracotta, and added black and window light. Each is drawn in code (a wall curving into the floor,
   soft light, for window light slanted panes of daylight with no window shown), so no photo assets are
   kept. A studio's key carries "|bg-<id>" before any "|hd2"; the white studio's prompt and reference
   are byte for byte as before, so earlier keys hold. A saved photo keeps the background it has.
   Then (owner, 2026-11-23, after FASHN's own showcase pictures): a brighter, cleaner high-key white is
   the default for every new photo, and the first white studio stays as "soft white" (its prompt and
   picture unchanged). Studios on offer: bright white (default), soft white, warm beige, concrete grey,
   charcoal, black, window light.
7. **Change the scene (done locally, 2026-11-23)**: on the Photos page a Pro member opens a photo, picks a
   reference photograph, and gets a new photo in its light, setting and mood, by Replicate
   google/nano-banana-pro at 2K (US$0.134 an image on Google's price list; Replicate shows none). Of three
   models tried on two pairs, only it relit the person to match; nano-banana pasted the person in and
   changed their shoes, multi-image-kontext-pro barely used the reference. 6 points. The new photo is
   "scene1|<photo>|<reference hash>"; the reference is sent to the model and never stored. Pro may also
   add their own outfit photo ("own1|"), kept as it is, free, so real photos can have their scene changed
   or become videos.
   **The owner meant the scene chosen when the photo is made (2026-11-23)**: so a Pro member may also give
   their own setting photo as the background of a new photo try-on, next to the studios ("+" after the
   swatches). FASHN product-to-model takes it as background_reference with words to carry its light,
   colour and mood (as the street, café and park samples did); same price as a studio; the key ends in
   "|ref-<hash>" and the photo is kept only while the try-on is made. The Photos page's change of scene
   stays, for photos already made and the member's own photos ("保留，兩個並存").
8. **Pro-only prices raised (owner, 2026-11-23: "只有PRO才有的專屬功能毛利可以拉高一點")**: 5 s 1080p video
   9 → 12, 10 s 1080p 18 → 24, a 2k first piece 8 → 10 and each after 4 → 5. 5 s 720p (Plus too) and
   studios unchanged.

## Consequences

- Each item lands separately, with its own tests; this record gains an addendum as each is decided.
