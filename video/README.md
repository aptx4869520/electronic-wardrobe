# Landing title film (Remotion)

Source for the 10-second film shown in the Landing page's Film section. The site never imports this
project; it only plays the rendered files in `../public/video/`. See
[ADR 0008](../docs/adr/0008-pre-render-landing-title-film-with-remotion.md).

## Structure

- `src/TitleFilm/TitleFilm.tsx` — the timeline: grid draws (0–1.2 s), ten pieces fill the archive
  (1.2–4.4 s), grid clears (5–6 s), the Evening Column outfit composes (6–8 s), title holds (8–10 s).
- `src/TitleFilm/tokens.ts` — colors and type mirrored from `src/app/globals.css`, garment order from
  `src/mocks/garments.ts`, and grid geometry.
- `public/garments` — symlink to `../public/mock/garments`; do not copy assets here.

## Commands

Run from this folder.

```console
npm i
npm run dev        # Remotion Studio preview
npm run lint       # ESLint + TypeScript
```

Re-render all three site files after any change:

```console
npx remotion render TitleFilm ../public/video/title-film.mp4 --codec=h264 --crf=20
npx remotion render TitleFilm ../public/video/title-film.webm --codec=vp9 --crf=32
npx remotion still TitleFilm ../public/video/title-film-poster.png --frame=299
```

Convert the poster to WebP (`title-film-poster.webp`) and delete the PNG. The poster must be the
final frame, because the page holds the final frame after playback.

## License

Remotion is free for individuals and teams of up to three; larger companies need a
[company license](https://github.com/remotion-dev/remotion/blob/main/LICENSE.md).
