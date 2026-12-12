# ADR 0115: Icon names float above, and only the chosen one keeps its name

Status: accepted (owner, 2026-12-12).

## Why
Icons whose name opened beside them on hover pushed every icon after them, so a row jumped while the pointer crossed it and the next target moved away. The owner asked that names no longer push anything, that the chosen item of a row keep its name open, and chose A (solid ink) for the chosen item, with names floating above in ink, from a draft compared against the current rows.

## Decision
- `.reveal` icons show only the icon at rest. Their name floats above them (`reveal-name-tip.tsx`, one element under `<body>`): after 300ms of pointing; at once for the next icon once one has shown, until 400ms pass with none open; at once on keyboard focus; hidden on press until the pointer leaves, and on scroll.
- The chosen one (`aria-pressed="true"` or `aria-current="page"`) keeps its name beside the icon; it springs open and shut as the choice moves (380ms, `cubic-bezier(0.3, 1.35, 0.5, 1)`), and floats nothing. Rows with a chosen item use solid ink with canvas text.
- `.named` icons (`data-name`) float their name the same way instead of a CSS `::after`.
- Delete keeps its words in the page (`.keep`): what cannot be undone is not hidden behind hover.
- Touch screens have no hover and keep showing the words, as before.

## Consequences
New icon buttons need no extra code: `.reveal` with a `.label`, and an `aria-pressed` / `aria-current` where there is a choice. A row that would read better with words (a primary action) has to opt out explicitly with `.keep`.
