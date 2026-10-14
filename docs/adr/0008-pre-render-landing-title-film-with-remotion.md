# ADR 0008: Pre-render the Landing title film with Remotion

Date: 2026-10-14

## Status

Accepted locally on branch `feature/title-film`; not merged, pushed, or deployed.

## Context

The Landing page needs a 10-second title film between the Hero and the Archive section. The film
previews the two product ideas — archive and compose — with the site's own palette, Geist type, and
garment assets. ADR 0002 keeps GSAP on the Landing Hero and Motion on Closet interactions, and the
project rules ask for one authored hero moment rather than motion everywhere.

Remotion can either run inside the page through `@remotion/player` or render a video file ahead of
time. The film has no interaction that depends on runtime state.

## Decision

Author the film in a separate Remotion project under `video/` with its own `package.json`, lint,
and typecheck. Render it ahead of time to `public/video/title-film.webm` (VP9),
`public/video/title-film.mp4` (H.264), and a poster from the final frame,
`public/video/title-film-poster.webp`. The site plays the files with a native `<video>` element in
`LandingFilm`; no Remotion package enters the site bundle.

`video/public/garments` is a symlink to `public/mock/garments`, so the film and the site share one
copy of the garment assets. The root `tsconfig.json` and `eslint.config.mjs` exclude `video/`.

The section is placed after the Hero, not as an intro, so it never blocks first paint or competes
with the GSAP Hero. It autoplays once, muted, when half of the section is visible; pauses off-screen;
holds the final frame; and offers Replay. Under `prefers-reduced-motion: reduce` it never autoplays
and shows the poster with a Play control.

## Consequences

- Zero added runtime dependencies and no third motion system controlling page elements.
- About 2.4 MB of video and a 66 KB poster are added to `public/`; `preload="none"` keeps them out
  of the initial page load.
- Content changes require editing `video/src/TitleFilm/` and re-rendering (see `video/README.md`).
- The film is 16:9; on narrow screens its small labels become decorative. A 4:5 mobile render is a
  possible follow-up.
- Remotion is free for individuals and teams of up to three; a company license would be required if
  the project is adopted by a larger organization.
