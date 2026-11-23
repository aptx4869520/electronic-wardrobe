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
   from photo try-ons only ("影片只給照片試穿"). The look key carries
   the resolution so a 1k and a 2k picture of one look are kept apart.
5. **Next ideas that cost nothing to run**: a lookbook export of a week or a trip.

## Consequences

- Each item lands separately, with its own tests; this record gains an addendum as each is decided.
