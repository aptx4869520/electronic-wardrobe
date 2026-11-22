# ADR 0101: Chinese and English across the site; one finish for buttons

Date: 2026-11-23

## Status

Accepted by the owner on 2026-11-23: "現在做 台灣人居多" (languages); "按鈕照建議做" (style A+B as the
base, D for the few calls to action that should stand out; C dropped). Samples:
`docs/proposals/depth-styles.html`.

## Decision

Languages:
- Traditional Chinese (zh-TW) and English. The choice is a cookie (`ordrobe-locale`, a year) set from
  Settings → Language; without one, a browser whose first language is any Chinese reads Chinese, else
  English, and Chinese when it says nothing. Addresses do not change with the language.
- With `cacheComponents`, the root layout reads the cookie inside `<Suspense>` and gives the language to
  `LocaleProvider`; server components call `getMessages()`, client components `useMessages()`.
- Words live in typed dictionaries (`src/i18n/messages/en.ts`, `zh-TW.ts` typed from English), so a word
  added in English and not translated fails the build. No i18n library: two languages, plain objects and
  functions for words with numbers.
- Rejected: language in the path (`/zh-TW/closet`, next-intl's recommended setup). It would move every
  route under `[locale]` and change sign-in returns and shared links; the site is mostly behind sign-in,
  so per-language addresses would not help search.
- Cost: the site no longer has a prerendered static shell (the layout now reads the request). Most pages
  already read the session, so the difference is small.

Buttons:
- Shared tokens in `globals.css`: `--raise-dark`, `--raise-light` (a top highlight and a faint shadow),
  `--press` (pressed in by a pixel) and `--accent-gradient` (style D). Dark mode will redefine them.
- Applied to the site's filled and outlined buttons and to round icon buttons; segmented switches (List /
  Grid / Cloud and similar) stay flat. Style D is used on the recommended pass's buy button only for now.
