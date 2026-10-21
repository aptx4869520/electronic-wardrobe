# ADR 0043: Outfit calendar — one saved look a day, worn or planned

Date: 2026-10-22

## Status

Accepted by the owner on 2026-10-22 ("現在做 / 一套 / 先用已經存的LOOK / 導覽新增Calendar 頁面").

## Context

Members asked to record what they wore each day and to plan the week ahead. The wardrobe had no
notion of dates.

## Decisions

1. A new page, `/calendar?month=YYYY-MM`, in the main navigation: a month in whole weeks starting
   on Monday, each day showing up to three pieces of its look; the chosen day's pieces on the side.
2. One saved look per day. A day before today is what was worn; today and later is a plan (drawn
   dashed). No separate "did you wear it" step.
3. Days are the member's own calendar dates ("YYYY-MM-DD"), sent by their browser, so a time zone
   never moves an outfit to another day. The page marks today in the browser.
4. Table `outfit_days` (migration `20261022090000_outfit_days.sql`): one row per workspace and day,
   the pieces copied from the look when it is put on the day (a snapshot), the look's id and name,
   an optional note. The look's id has no foreign key: deleting or changing the look keeps the
   past as it was. Deleted pieces stay listed as "A deleted piece". RLS on, no API grants, like the
   other tables; reached only through the server.
5. Model has "Wear today" for a member's look.

## Consequences

- Only saved looks can go on a day for now; choosing loose pieces may come later.
- Demo visitors see an empty month with a prompt to sign in.
