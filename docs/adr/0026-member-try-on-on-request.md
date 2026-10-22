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
4. The mannequin is barefoot (its sneakers removed with Nano Banana, owner's choice D). Picked shoes
   are put on last by Nano Banana; without shoes the feet stay bare. Trousers are painted inside a
   mask that stops above the feet (1.25 × the waist at the hem for members), so they end at the
   ankle. Accessories are not worn. The 30 demo pictures were remade on the barefoot mannequin.
5. Dresses are put on by Nano Banana too: IDM-VTON's dress region ends near the knee (the maxi demo
   dress came out knee length), and a mask reaching the ankle repainted the mannequin's arms as skin.

## Consequences

- About US$0.06–0.13 per new look (US$0.02 per IDM-VTON step, US$0.04 each for outerwear and
  shoes); at most about US$0.4 per member per day. Real runs (shirt, jeans, blazer; shirt, jeans,
  trainers) took about 60 s each.
- One mask width for every member's trousers: very wide trousers come out straight or slightly
  flared, and skinny ones a little looser. The demo pictures use hand-tuned widths per garment.
- IDM-VTON is CC BY-NC-SA 4.0: fine for coursework, not for a commercial service.
- Try-on objects are not removed when a garment is deleted; a cleanup pass can come later.

## Addendum (2026-10-23): a dress follows its photo, not its name

Owner asked whether the gap between a mermaid-hem dress and its straight try-on was acceptable. Reproduced
offline with the same inputs: the dress step itself drew a straight column (the shoe step did not change it),
most likely because the prompt named the piece "Column Dress", a style name for a straight dress. The prompt
now says "the dress shown in the second image (<description>)" and that the image decides the silhouette,
the skirt's widening, the hem and the length. Two runs with the new wording kept the mermaid hem and the
length. Looks with a dress are kept under a new key prefix (`dress2|`), so their old pictures are made again
on request; other looks keep theirs. The shoe prompt is unchanged.

## Addendum (2026-10-23): the same idea tried on outerwear and shoes; "Try on again"

Owner asked to apply the photo-led wording to the other kinds. Tested offline on the demo pieces, on the
base the app builds (IDM-VTON trousers, then shirt):

- **Outerwear: kept as it was.** With the photo-led wording the blazer was not put on at all in two of
  three runs (the base came back unchanged), and the long coat's length was no better than before.
- **Shoes: kept as it was.** Boot and trainer shapes were the same with either wording.
- **Known limit:** the shoe step shortens floor-length trousers to show the boots, with either wording and
  even when told never to crop or shorten them (two runs). Left for later (for example shoes before
  trousers, or a stronger model for that step).

Since a picture can still come out wrong, a finished picture has "Try on again" (it asks first). It counts
as a new try-on: the old row is set aside under a key nothing looks up (`retired:<id>|…`), so it still
counts toward the day, and its picture is removed. Redoing the front sets its back aside too. Over the
daily limit nothing is set aside.

## Addendum (2026-10-23): bags are carried

Owner asked whether bags and other accessories could be worn. Tested offline with the demo tote on two
finished looks: held "in the hand" or "on the shoulder", the model often bent the arm across the body and
hid the clothes; asked to hang the bag from the hand beside the leg with the arms unchanged, all four runs
kept the pose and showed the clothes. A bag is now the last layer step (after the shoes, so nothing moves
it), with that wording. Only bags: the accessories category has no sub-type yet, so a piece counts as a bag
by its name (bag, tote, clutch, purse, backpack…); hats, scarves and jewellery stay out until each has a
tested prompt. A bag is never tried on alone. Looks with a bag get a new key, so their pictures are made
again with the bag on request.

## Addendum (2026-10-23): looks with a dress use nano-banana-pro

Owner: "3.好". The mermaid-hem dress came out straight again on the Preview with the photo-led wording. Run end
to end offline, nano-banana drifted between a clear and a faint flare from run to run, and its shoe step narrowed
a hem the dress step had right. nano-banana-pro kept the hem in both runs, and a pro shoe step left the dress as
it was. Every layer step of a look with a dress (dress, outerwear, shoes, accessory, bag) now uses
nano-banana-pro at 1K; other looks keep nano-banana. Dress looks moved to key prefix `dress3|`, so their
pictures are made again on request. Costs more per dress look (owner accepted). Pro also shortens full-length
trousers over boots, so that limit stays.
