# ADR 0107 — Separate daypart clothing advice

Date: 2026-11-27. Owner requested the hanger advice on a separate second row, collapsed to an icon,
with morning/midday/evening guidance more specific than “short sleeves”.

The existing CWA F-C0032-001 API stays unchanged: county-level 36-hour forecast, 12-hour intervals.
No paid model, new API key, database change or additional weather requests. The weather summary
remains its original folding button; clothing advice is a separate second-row hanger control.

`upcomingDayparts` matches the next 08:00, 13:00 and 19:00 in Taiwan time against actual forecast
intervals, sorts them chronologically and labels dates. Missing coverage remains unavailable; shared
intervals share the same temperature range. It never invents hourly temperatures. The popup explicitly
states the 12-hour source granularity. `detailedDressAdvice` is rule-based: actual low/high range picks
base layers, jacket and bottoms; large ranges add removable layers, >=50% rain adds umbrella/shoes.
Suggestions are general outfit guidance, not a clothing-fit or personal comfort simulation.

The panel uses native popover top-layer rendering, so the outfit stage's overflow does not clip it.
Mouse hover and keyboard focus open; touch clicks toggle; Escape/outside click dismiss. Close delay
lets the pointer enter the panel; timer is cleaned on unmount. The forecast time is evaluated on open,
not impure render-time reads. Width and max-height are bounded to the viewport. Existing weather
folding and source attribution remain unchanged.

Validation: 3 unit cases for shared intervals, chronological Taiwan-date rollover, detailed layering
and rain text. Actual component with fixed forecast samples: desktop hover open/close, phone click
open/close; three dated rows and no horizontal overflow (390px popup stays x=16..374). No live weather
provider call was required for this UI change. Full checkpoint is recorded in CURRENT_STATE.md.

Sources checked: [CWA product specification](https://opendata.cwa.gov.tw/opendatadoc/Forecast/F-C0032-001_002.pdf)
and [CWA OpenAPI](https://opendata.cwa.gov.tw/dist/opendata-swagger.html).

## 2026-11-27 addendum — horizontal toolbar (supersedes second-row layout)

Owner selected A from `docs/proposals/weather-toolbar-layouts.html`: weather → clothing advice →
What to wear, one horizontal group; narrow screens may wrap only when expanded content needs room.
What to wear now uses the shared icon/hover label. Weather click holds a 140ms pressed state before
changing its fold state; detail width/opacity open and close over 520ms, configured in MOTION.weather.
Original fold preference persists and no provider/billing behavior changes.

Shared RevealInputModality tracks pointerdown versus keyboard Tab/arrow keys. Under pointer input,
returned :focus-visible does not pin RevealLabel text open after mouseleave; keyboard text still
reveals, focus is not blurred or dimmed. Project AGENTS.md records the automatic-collapse rule.
Browser timings: at 21/81ms only pressed state, at 181ms expanding, at 781ms fully open. All default
controls share a row at 390px; no horizontal overflow. Category label collapses to width 0/opacity 0
after pointer leaves while the button stays opacity 1. Keyboard Tab shows What to wear text.
