# Landing title film (Remotion)

Source for the 13-second film shown in the Landing page's Film section. The site never imports this
project; it only plays the rendered files in `../public/video/`. See
[ADR 0008](../docs/adr/0008-pre-render-landing-store-film-with-remotion.md).

## Structure

- `src/TitleFilm/TitleFilm.tsx` — the timeline (ADR 0034): the hero's store (0–2 s), a scan line adds
  a monitor (2–3.2 s), the camera moves up to it (3.2–5.2 s), the store is drawn into the screen and
  the camera backs into a white room (5.2–7 s), the screen fills the archive grid and composes the
  Evening Column (7–11.2 s) while the camera enters the screen (9.6–11.2 s), title holds (11.2–13 s).
- `src/TitleFilm/screen.ts` — where the monitor's screen sits in the scenes, and the matrix that maps
  the screen's content onto it.
- `src/TitleFilm/tokens.ts` — colors and type mirrored from `src/app/globals.css`, garment order from
  `src/mocks/garments.ts`, and grid geometry.
- `public/garments` — symlink to `../public/mock/garments`; do not copy assets here.
- `public/editorial` — symlink to `../public/editorial` (the hero photograph the film opens on).
- `public/film` — the two generated scenes (google/nano-banana, from the hero photograph): the store
  with a monitor, and the monitor on a white block cut out with the 851-labs remover. The green
  screen was repainted to the bezel colour; the screen's content is drawn by the film.

## Commands

Run from this folder.

```console
npm i
npm run dev        # Remotion Studio preview
npm run lint       # ESLint + TypeScript
```

Re-render all three site files after any change:

```console
npx remotion render TitleFilm ../public/video/store-film.mp4 --codec=h264 --crf=20
npx remotion render TitleFilm ../public/video/store-film.webm --codec=vp9 --crf=32
npx remotion still TitleFilm ../public/video/store-film-poster.png --frame=0
```

Convert the poster to WebP (`store-film-poster.webp`) and delete the PNG. The poster is the first
frame, so the film does not jump when it starts playing; after playback the video holds its own
last frame. Give the files a new name when the film changes, so browsers do not keep the old one.

## License

Remotion is free for individuals and teams of up to three; larger companies need a
[company license](https://github.com/remotion-dev/remotion/blob/main/LICENSE.md).
