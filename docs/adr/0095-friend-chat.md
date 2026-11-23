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

## Addendum (2026-11-24): phase 1 as built

- Tables (`20261124090000_direct_messages.sql`, RLS on, no API grants): `conversations` (one row per pair,
  smaller member id first; `a_read_at`/`b_read_at` = read up to; `admin_id` = an administrator who wrote,
  whom the member may answer) and `messages` (`kind` only `text` for now, 1–2000 characters).
- Sending is checked on every send in `postgres-message-repository.ts`: not across a block; friends, or the
  sender is an administrator, or the other side is the administrator who wrote here. A refused send stores
  nothing. 20 messages a minute per member (owner, 2026-11-24). Unfriending or a block keeps the
  conversation readable, without the box to write.
- Doorbell: policy "Members listen to their own inbox" on `realtime.messages` (select only, topic
  `inbox:<auth.uid()>`); the server rings with its secret key after a send (`messages/server/doorbell.ts`).
  The browser keeps one channel per tab (`messages/client/inbox-ring.ts`) for the menu's unread count and
  the open page.
- Screens: "Messages" in the account menu with the unread count; `/messages` and `/messages?with=<id>`;
  "Message" on each friend in the friends list. Times are compared in Postgres (microseconds), and the
  thread pages back by milliseconds, the precision the browser holds.

## Addendum (2026-11-24): phase 2 as built

- Shares (`20261124100000_message_shares.sql`): `messages.kind` look / piece / photo with `ref_id`; a share
  may carry a line of text. Only which one is stored; the server reads it again from the sender's
  wardrobe every time (`messages/server/shares.ts`) under the friends' rules (ADR 0030), so something
  deleted or kept from friends shows as "no longer shared" (owner: "跟著原物變"). Sending checks the
  thing is the sender's own and shareable. Photos are kept photo try-ons; the picker says only the
  recipient will see it (ADR 0078).
- Dock (owner chose sample B, `docs/proposals/chat-dock-samples.html`): desktop pages other than
  `/messages` show a rail of round faces (open chats and chats with unread messages, up to five) and one
  floating chat card; what is open is kept for the tab. Phones show a round button that opens `/messages`.
  "Message" links open the dock on a desktop (`MessageLink`), `/messages` elsewhere.
- New-message pop-up under the header, styled as ADR 0093's; not shown for the conversation in front.
  One shared inbox per tab (`messages/client/message-inbox.ts`) feeds the menu, the dock and the pop-up.
- A ring while the tab is hidden waits until it is visible before marking anything read.
- Administrators: Profile → Members has "Message" on each member (`MemberRow.appUserId`).
