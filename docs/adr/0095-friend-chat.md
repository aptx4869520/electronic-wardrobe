# ADR 0095: Friends can chat, and share looks, pieces and pictures in the chat

Date: 2026-11-21

## Status

Accepted in outline by the owner on 2026-11-21 ("用Ｂ 且事先規劃好可以在裡面分享穿單和衣服以及生成的照片";
"只限好友 解除好友後要保留 唯讀"; "像ＦＢ一樣"; "封鎖也保留唯讀"). Built after the sign-in move
(ADR 0094); the data model and screens get their own addendum when designed.

## Decision

1. Only friends can start or send in a conversation. After unfriending or a block the conversation stays,
   read-only, for both; a block also stops rings and pop-ups.
2. Messages are text, or a shared look, piece, or generated picture. Sharing checks ownership and the
   existing privacy rules: pieces hidden from friends cannot be shared, and an own-body try-on picture is
   shared only by the member choosing to (ADR 0078).
3. Delivery: messages are stored in Postgres through the server; the server then rings the recipient's
   private Realtime channel (ADR 0094), and the browser fetches the new messages through the server.
4. Screens: "Messages" in the header menu with an unread count; `/messages` with the conversation list
   on the left and the open conversation on the right. On other pages, desktop shows Facebook-style chat
   windows docked at the bottom right (up to three side by side, more as heads); phones show a small
   round button that opens `/messages`.

## Addendum (2026-11-22): administrators

Administrators (ADR 0097) may message any member, friend or not; the member can still block them. The
server's friendship check for sending gains this one exception; everything else (doorbell only,
content through the server) stays.

## Phases

1. Tables and migration, `/messages`, the menu item and unread count, text messages, read state, the
   friends-only and read-only rules, length and rate limits, the Realtime doorbell.
2. Docked chat windows, new-message pop-ups joined with ADR 0093's, sharing looks, pieces and pictures.
3. Optional: typing indicator, sending photos from the device.
