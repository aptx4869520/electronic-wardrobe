# ADR 0027: Model shows saved looks worn by the mannequin; picking garments stays on Compose

Date: 2026-10-16

## Status

Accepted by the owner on 2026-10-16 ("Model 改成成品展示頁的作法 但名稱不用改掉"). Replaces the
Model page's own garment picker (ADR 0014, 0022). The page keeps the name Model.

## Context

After member try-on moved onto Compose (ADR 0026), Model and Compose both did "pick garments, see
them worn": Model with a second, unfiltered garment list that would not scale to a real wardrobe,
and with its picture on the opposite side from Compose's.

## Decisions

1. Model lists the saved looks (outfits) of the current wardrobe: the demo's for visitors, the
   member's own when signed in. The chosen look is in the URL (`/model?look=<outfit id>`).
2. Its picture is the look worn by the barefoot mannequin, shoes included: visitors see the
   pre-made demo pictures (the three demo looks were made with their shoes); members see a kept
   picture, or a button to dress the look, which counts toward the daily limit. Opening Model never
   starts a try-on by itself.
3. Same frame as Compose: picture on the left, list on the right; stacked on phones.
4. Roles: Closet = single garments, Compose = putting a look together (2D, 360°, try-on preview),
   Model = finished looks.

## Consequences

- A long wardrobe no longer makes Model hard to use: it lists looks, which are far fewer.
- Visitors can only see the three demo looks on Model; other demo combinations are on Compose.
- Friends' looks could later be shown the same way.
