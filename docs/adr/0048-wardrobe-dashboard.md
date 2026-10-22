# ADR 0048: A wardrobe dashboard on Profile → Overview, with prices and styles

Date: 2026-10-23

## Status

Accepted by the owner on 2026-10-23 ("1.現在做1+2 2.先選B 3.先用台幣 4.可以"): the dashboard and prices now,
styles chosen by the member (not AI), New Taiwan dollars only, bars for proportions and a ring for categories.

## Decisions

1. **Overview becomes a dashboard** (replacing the recent-looks list, which repeated Model): a one-line summary
   ("mostly Monochrome / Minimal"), four tiles (total items, total value, pieces worn this month, pieces unused for
   more than six months), then cards of one frame: most worn, least worn, cost per wear, categories (a ring with
   a named legend), colours, brands and styles (horizontal ink bars, share labelled, count on hover).
2. **Wears come from the calendar.** Each day up to the member's own today counts as one wear of every piece in
   its look; later days are plans. Computed in the browser (`wardrobe-stats.ts`) so "today" is the member's
   date. With nothing logged, the dashboard says how to log wears instead of showing empty rankings.
3. **Price** (`garments.purchase_price`, whole NT$, optional, 0–10,000,000): set when adding a piece or in its
   record; total value and cost per wear (price ÷ wears) use it.
4. **Styles** (`garments.styles`, up to three of minimal, avant-garde, formal, casual, street, vintage, sporty,
   romantic), chosen by the member when adding a piece or in its record. AI tagging stays a later option.
5. **Colours and brands are free text**, so colours are read into families by their last family word
   ("Ink blue" is blue, "Bone" is white) and brands are merged by spelling without case. "Monochrome" is said when
   black, white and grey make up at least 60 %.
6. Migration `20261023120000_garment_price_and_styles.sql`; the ring's colours are the validated categorical
   order, fixed per category.

## Consequences

- Wears are only as good as the calendar: a member who does not log days sees no rankings.
- One currency; another would need a currency column.
