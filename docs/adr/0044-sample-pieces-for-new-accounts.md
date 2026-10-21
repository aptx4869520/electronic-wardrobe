# ADR 0044: Sample pieces for new accounts

Date: 2026-10-22

## Status

Accepted by the owner on 2026-10-22 ("採用 A 精簡一點 一套就好", then agreeing to one neutral look,
no gender choice, no bulk removal, and "不需要在衣櫃是空的時候，顯示「Add sample pieces」按鈕").

## Context

A first-time member signed in to an empty closet and had no way to see what the closet, Compose,
Model and the calendar do before photographing their own clothes. The signed-out demo shows this,
but a new account did not.

## Decisions

1. A new account starts with four neutral pieces (a black wool coat, a white poplin shirt,
   graphite trousers, mesh trainers) and one look wearing them, named "Sample look".
2. They are added once, when the account is created, at sign-in (`POST /api/auth/session` calls
   `welcomeNewAccount`). Existing accounts get nothing, and there is no button to add them later.
3. They are ordinary pieces the member owns: editable, deletable one by one, usable in looks and
   try-on. No bulk removal; four pieces are quick to delete.
4. Column `garments.is_sample` (migration `20261022120000_garment_samples.sql`) labels them
   "Sample" on the closet card and "Sample piece" on the record. They start hidden from friends.
5. The images are the demo cutouts, shipped with the code (`src/features/samples/assets`, about
   1.1 MB) and written to Storage through `adoptImage`, with the demo depth maps instead of an
   estimate, so no AI model runs and nothing is paid. `outputFileTracingIncludes` ships the folder
   with the sign-in route on Vercel.
6. Best effort: if anything fails, the sign-in goes on and the closet is simply empty.

## Consequences

- The first sign-in takes a little longer (about 1 s locally, a few seconds against the cloud).
- The sample images count toward the day's photo allowance (8 of 60).
- The migration must be applied to the cloud before the code that reads `is_sample` is pushed.

## Addendum (2026-10-22): demo import for testing

Owner: "A 好 防重複檢查". Profile → Account shows "Add all demo pieces" where
`DEMO_IMPORT_ENABLED=1` (set on Preview only; absent in production, so the button never shows there).
It adds the 10 demo pieces and the 3 demo looks (City Monochrome, Signal Layer, Evening Column) to
the signed-in member's account through the same seeding as new accounts.

Duplicates: a piece is skipped when the member already has a **sample** piece of the same name;
their own pieces are never compared, so members can still name their clothes freely. A look is
added only when at least one of its pieces was added in that run, and reuses sample pieces already
there. Pressing it again adds nothing. Demo looks keep no model pictures; dressing one generates it
(about a minute, paid). The asset folder (about 3.2 MB, 10 pieces) also ships with `/profile`.
