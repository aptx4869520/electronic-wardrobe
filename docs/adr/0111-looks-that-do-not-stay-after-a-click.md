# ADR 0111 — Looks that do not stay after a click

Date: 2026-12-10. The owner reported, across the whole site, that choosing or clearing something left it looking picked until another click.

## Cause
- A click leaves the focus on what was clicked. Browsers may still match `:focus-visible` there, and always match `:focus-within`, so focus looks stayed on.
- On a touch screen `:hover` stays on the last thing tapped.

About 180 rules in 50 stylesheets had one of the two.

## Decision
- `<html data-reveal-input>` says how the member last acted: `pointer` (also the starting value), `keyboard`, or `typing` while a text field clicked into has the focus (`components/reveal-label/reveal-input-modality.tsx`).
- A small PostCSS plugin, `tools/postcss/pointer-state.cjs`, adds the conditions to every stylesheet at build time: focus looks apply unless the value is `pointer`, and hover looks go inside `@media (hover: hover)`. Conditions use `:where()`, so no rule changes its weight. Rules that only remove an outline are left alone.
- Stylesheets keep the plain selectors. Nobody has to remember the condition.
- What has to work by tapping must not depend on hover. The closet's filter rail did; it now has its own open state, and closes once a filter is chosen.
- A script that opens something on focus checks for `keyboard`, not `:focus-visible`.

## Consequences
- A `postcss.config` replaces Next.js's default PostCSS plugins; Turbopack still adds prefixes itself with Lightning CSS.
- The plugin is named by an absolute path, because Turbopack loads it from its own output folder.
- `postcss` is now a direct development dependency (Next.js already brought it).
- Left out: editing each of the 180 rules (the next new one would bring the fault back) and taking the focus off after each click (it breaks keyboard and screen reader order).
