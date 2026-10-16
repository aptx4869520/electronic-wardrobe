# ADR 0026: Members' looks are dressed on the mannequin on request, kept, and limited to 3 a day

Date: 2026-10-16

## Status

Accepted by the owner on 2026-10-16 (option A, "可以開始作", "上限先3套"). Extends ADR 0022 and 0024
(demo try-on pictures) to members' own garments.

## Context

A try-on picture shows the whole look at once, so it cannot be made per garment the way the 3D
relief is (ADR 0025). Making every combination ahead of time would cost more with every garment.
Making a picture only when a member asks, and keeping it, makes the cost follow use instead.
Each step takes 10–40 s, longer than a request should wait.

## Decisions

1. Compose shows a "Try on" view to members. It runs the offline pipeline's steps on the server, one
   per request: IDM-VTON for bottoms, then a top or dress (the mannequin's head is blended back),
   Nano Banana for outerwear worn open, then background removal. The browser polls every 3 s; each
   request checks the running prediction and, when it is done, stores its picture and starts the next.
2. `try_on_looks` (migration `20261017090000`) keeps one row per look and workspace. Its key names
   each garment and the image it was dressed from, so a replaced photo makes a new picture. Only the
   finished transparent WebP is kept; intermediate pictures are removed.
3. Limit: 3 new pictures per member per rolling day. Reusing a kept picture and failed attempts do
   not count. Network errors are retried on the next poll; a look that does not move for 10 minutes fails.
4. Shoes and accessories are not dressed; the mannequin's own shoes stay.

## Consequences

- About US$0.06–0.09 per new look (US$0.02 per IDM-VTON step, US$0.04 for outerwear); at most
  about US$0.27 per member per day. A real run (shirt, jeans, blazer) took about 60 s.
- IDM-VTON's automatic mask follows the mannequin's legs: wide trousers come out straight. The demo
  pictures used hand-tuned masks per garment.
- IDM-VTON is CC BY-NC-SA 4.0: fine for coursework, not for a commercial service.
- Try-on objects are not removed when a garment is deleted; a cleanup pass can come later.
