# ADR 0033: The logo is a closed wardrobe, two doors with handles, no lettering

Date: 2026-10-18

## Status

Accepted by the owner on 2026-10-18 ("作一個這個網站的LOGO … 圖像就用這個畫面 不需文字 記得門縫上下邊有圓角").

## Context

The site used the default favicon. The home page's wardrobe (ADR 0029) opens on two warm doors with
handles beside the seam, the image the owner chose for the brand.

## Decisions

1. The mark (`src/app/icon.svg`, 64 × 64 units): a rounded cabinet frame in a dark warm grey
   (`#8c8373`, darkened the same day so it reads on white tab bars), two doors whose corners
   are rounded, so the seam between them ends in curves at the top and bottom, and two handles beside
   the seam. Seam and handles are slightly bolder than on the page so they read at 16 px.
2. Uses: browser tab and bookmarks (`icon.svg`, plus `favicon.ico` with 16/32/48 px for older
   browsers), iOS home screen (`apple-icon.png`, 180 px, square because iOS rounds it), and the web
   manifest (`/icons/icon-192.png`, `/icons/icon-512.png`, square so masks can crop it).
3. The header shows the mark beside its "EW—01" wordmark (`WardrobeMark`, drawn inline); on phones
   the mark alone, so the wordmark does not crowd the menu.

## Consequences

- Handles are darkened with the frame (`#6b6355`) so the light doors keep a clear seam and handles.
- Regenerate the PNG and ICO files from `icon.svg` if the mark changes.
