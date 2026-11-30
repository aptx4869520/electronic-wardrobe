# ADR 0106 — Studio navigation follows URL state

Date: 2026-11-27. Owner requested Studio / 創作室, Photo tools / 照片工具, compact ICON navigation,
and investigation of a page that appeared to reload continuously.

## Findings and decision

LookShowcase previously replaced the entire query with only `look=...`. This discarded `tool=generate`
and `photo=...`, while the selected tab lived separately in useState. Reloading could therefore show
a different tab. The replacement also wrote identical URLs and could rewrite another active pathname.

The active tab now derives from useSearchParams. Native history writes preserve unrelated parameters,
only update the active studio path and skip identical look writes. Look synchronization runs only for
mannequin mode. Tab clicks persist photo/tool selection, so manual reload restores the same tab.

Use `history.replaceState(null, '', href)`, per the installed Next.js Native History API guide. Passing
existing history.state also passed Next's `__NA` marker; runtime source and browser verification showed
that this intentionally bypasses Next's native-history synchronization and leaves useSearchParams stale.
The Next wrapper itself preserves its internal state when called with null.

## UI

Studio / 創作室 is the creation entry; Library / 媒體庫 manages media. Within Studio the third mode is
Photo tools / 照片工具. Library media tabs and Library/Collections controls use existing RevealLabel
hover/focus labels and distinct semantic line icons. Automatic categories stay on one right-anchored
line, extend left and collapse right; narrow screens scroll only the options. Hidden options are inert.
Touch uses existing always-readable labels. Empty upload target is portrait 3:4, with width bounded by
both container axes, centered below the anchored introduction. No photo bytes are cropped by this UI.

## Verification and limits

Four unit cases cover tab parameter preservation, identical write suppression, pathname isolation and
mode restoration. An actual LookShowcase fixture with a saved look was exercised through mannequin →
photo tools. It retained the URL/tab after manual reload; a 15-second idle observation had no extra
history writes or document reload. Actual library components verified hover labels and category open/
close; 390px width stayed within the viewport; desktop categories remained on one line. Portrait ratio was
0.75 and center error 0px at 1440×900, 390×844 and 1280×600. Temporary routes removed before build.

The development log separately contained many errors from a chrome-extension fetch wrapper and body
attribute hydration differences. It does not prove the extension caused the user's reload symptom.
For user review, the local service switches to `npm run start` after a fresh build (same port 3000):
no Fast Refresh or development error overlay. Cloud hosting, schema and browser extensions unchanged.

Source: installed Next.js 16.4.6 `04-linking-and-navigating.md`, Native History API, and app-router.js.
