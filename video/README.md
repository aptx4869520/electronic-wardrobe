# Landing title film (Remotion)

Source for the 13.8-second film shown in the Landing page's Film section. The site never imports this
project; it only plays the rendered files in `../public/video/`. See
[ADR 0008](../docs/adr/0008-pre-render-landing-machiya-film-with-remotion.md).

## Structure

- `src/TitleFilm/TitleFilm.tsx` — the timeline (ADR 0034, 0035): a camera move through a Kyoto-style
  shop to a dark monitor (0–5.1 s), the monitor wakes (5.1–6 s), the shop is drawn into the screen
  and the camera backs into a white room (6–7.8 s), the screen fills the archive grid and composes
  the Evening Column (7.8–12 s) while the camera enters the screen (10.4–12 s), title holds (12–13.8 s).
- `src/TitleFilm/screen.ts` — where the clip, the still and the monitor's screen sit in the frame, and
  the matrix that maps the screen's content onto it.
- `src/TitleFilm/tokens.ts` — colors and type mirrored from `src/app/globals.css`, garment order from
  `src/mocks/garments.ts`, and grid geometry.
- `public/garments` — symlink to `../public/mock/garments`; do not copy assets here.
- `public/film` — generated with Replicate (ADR 0035): `kyoto-close.webp` (google/nano-banana-pro, 2K,
  the shop in front of the monitor), `kyoto-move.mp4` (kwaivgi/kling-v2.5-turbo-pro, from the wide
  shop picture to that still), `kyoto-white.webp` (the monitor on its table in a white room, cut out
  with the 851-labs remover; the green screen repainted dark). If one is regenerated, re-measure the
  screen corners in `screen.ts`.

## Commands

Run from this folder.

```console
npm i
npm run dev        # Remotion Studio preview
npm run lint       # ESLint + TypeScript
```

Re-render all three site files after any change:

```console
npx remotion render TitleFilm ../public/video/machiya-film.mp4 --codec=h264 --crf=20
npx remotion render TitleFilm ../public/video/machiya-film.webm --codec=vp9 --crf=32
npx remotion still TitleFilm ../public/video/machiya-film-poster.png --frame=0
```

Convert the poster to WebP (`machiya-film-poster.webp`) and delete the PNG. The poster is the first
frame, so the film does not jump when it starts playing; after playback the video holds its own
last frame. Give the files a new name when the film changes, so browsers do not keep the old one.

## License

Remotion is free for individuals and teams of up to three; larger companies need a
[company license](https://github.com/remotion-dev/remotion/blob/main/LICENSE.md).
