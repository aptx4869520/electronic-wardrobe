# ADR 0050: Lists that grow out of their box, and a Guide that focuses one answer

Date: 2026-10-24

## Status

Accepted by the owner on 2026-10-23 ("好 做"), after asking for selects that open with a morph and a
frosted, focused Guide.

## Decisions

1. **`MorphSelect`** (`src/components/morph-select/`) replaces every native `<select>`: Category, Kind and
   Season when adding a piece, Kind in a piece's record (dark tone), and Saved looks in Compose. The panel
   opens over the closed box at its size and grows into a frosted list (growing upward when there is no
   room below), then shrinks back into it.
2. It keeps a native select's manners: listbox and option roles, `aria-activedescendant`, arrows, Home/End,
   Enter/Space, Escape and Tab, typing a letter. It is placed in `<body>` (so no card's `overflow` clips it)
   and closes on a press outside, scrolling or resizing.
3. **Guide**: one question open at a time; it lifts into a frosted card while the others fade to 40 % and blur
   1.5 px (still readable). Pressing it again, Escape or anywhere outside closes it; pressing another
   question switches to it.
4. The frosted focus is not used in forms: fields beside a choice stay sharp, since they inform it.

## Consequences

- Phones lose the system wheel picker for these fields; every list has at most a few dozen options, so a
  scrolling panel is enough.
- The add-piece form checks for a category itself (a custom list is not checked by the browser).

## Addendum (2026-10-24): the list pops out under the box

Owner's request, after reference clips. The panel no longer opens over the box: it springs open just
under it (or above it when there is no room), from that edge, with a slight overshoot (a spring of
about 0.5 damping ratio), and the options follow one after another. The chosen option keeps its tint
and check; the box's chevron turns while open.
