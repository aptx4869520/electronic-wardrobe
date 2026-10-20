# ADR 0038: Looks are tried on only on Model, after they are saved

Date: 2026-10-20

## Status

Accepted by the owner on 2026-10-20. Supersedes ADR 0026's "Try on" view on Compose; the
try-on itself (step by step, kept per look, 3 new a day) stands.

## Context

Compose offered 2D / 360° / Try on. Trying on there spent the daily allowance on combinations not
yet chosen, and made Save look optional, although Model (ADR 0027) already dresses saved looks.

## Decisions

1. Compose shows 2D and 360° only. Saving a look says "Saved “name”. See it on the model", and the
   link opens that look on Model, where "Dress the mannequin" makes the picture.
2. On Model, opening a look only looks up its kept picture and shows nothing while it does; the
   progress meter appears only while a new picture is being made.

## Consequences

- A look must be saved before it can be tried on. A try-on picture for an unsaved combination
  that was made earlier is still reused when the same pieces are saved.
