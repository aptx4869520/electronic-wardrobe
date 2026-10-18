# ADR 0035: The film opens on a Kyoto-style shop with a generated camera move

Date: 2026-10-18

## Status

Accepted by the owner on 2026-10-18 ("試做看看 … 我喜歡這種寂宅日式風格 是參考lemaire 京都店").
Supersedes ADR 0034 decision 2 (stills of the hero store animated in 2.5D); the rest of ADR 0034
stands.

## Context

The first cut of ADR 0034 opened on the hero photograph, so the page showed the same picture twice,
and its 1344 px stills looked soft and simple. The owner prefers a quiet Japanese interior in the
spirit of a Kyoto machiya shop, and asked to try a generated video (option 2).

## Decisions

1. A new shop, not the hero: a machiya upper floor (dark timber, white plaster, sisal floor, low
   daybed, white stepped plinths, garden windows), described in words only; no photograph of a real
   shop was given to the models, so the picture is not a copy of one.
2. Stills from google/nano-banana-pro at 2K: the wide shop, the same shop in front of the monitor
   (screen off), a green-screen copy to measure the screen, and the monitor on its table in a white
   room. The monitor was made a plain unbranded display.
3. The opening is a 5 s kwaivgi/kling-v2.5-turbo-pro clip from the wide picture to the close still
   (start and end frames). Its last frame matches the still (mean difference about 4 of 255), so the
   film cuts to the still and continues in Remotion as before: the screen wakes, the shop is drawn in,
   the white room, the screen, the title.
4. Files are named `machiya-film.*`. Generation cost about US$1 in total (estimate, not checked
   against the bill).

## Consequences

- The clip is 1928 × 1072 at 24 fps; Remotion renders it into the 30 fps, 1080p film.
- Regenerating any still or the clip means re-measuring the screen in `video/src/TitleFilm/screen.ts`.
