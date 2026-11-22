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

## Addendum (2026-10-24): one style, from the list or the member's own

Owner's request. A piece takes one style: a listed one (stored by key) or the member's own words
(1–30 characters, trimmed; words naming a listed style become it). Migration
`20261024120000_garment_custom_style.sql` replaces the fixed-list check with `garment_styles_valid`
(at most three, each 1–30 characters and trimmed), so pieces saved with up to three keep them; new
saves write one. The dashboard counts own words without case. The price fields lose the browser's
spinner for two small arrows (NT$100 a step, NT$1,000 with Shift) and the wheel while focused; in a
piece's record the price reads as text and opens a small field when pressed.

## Addendum (2026-10-24): Brand and Color as lists too

Owner's request. When adding a piece, Brand and Color work like Style (`OwnChoiceSelect`): a list of
common ones (brands from fast fashion to luxury; colours with a square of each, named so the dashboard
reads their family) and "Another brand…" / "Another color…" to write one in. Words naming a listed one,
in any case or spacing, are stored as the list writes it. Both stay free text (no schema change).
"Colour" reads "Color" on the page.

## Addendum (2026-11-22): redesign with more chart forms

The owner asked for a redesign using charts suited to each question, more on money, and no names
squeezed by long text. Drawn as SVG at the card's measured width (no chart library: smaller pages, the
site's own look), each with a hover tooltip and a short entrance played once when scrolled into view.
Three sections: Money (spending by month as columns, value by category as a squarified treemap, price
against wears as a scatter, average price / value never worn / cheapest per wear, cost per wear list),
Wardrobe (pieces owned over twelve months as a line with an area wash, categories as a donut, colours
as a strip of their real hues, brands and styles as bars with the name on its own line), Wearing (share
owned against share worn by category as paired columns, pieces by times worn as a histogram, most and
least worn). Tiles gain sparklines and "used in 90 days". Charts that need wears explain where wears
come from until some are logged. Numbers: `wardrobe-insights.ts` (tested).
