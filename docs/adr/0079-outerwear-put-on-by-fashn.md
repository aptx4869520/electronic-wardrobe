# ADR 0079: Outerwear is put on by FASHN Try-On Max, as tops are

Date: 2026-11-16

## Status

Accepted by the owner on 2026-11-16 ("照這個效果 上線"). Amends ADR 0057 (FASHN puts on tops and
bottoms) and ADR 0056 (an image model layers outerwear, worn open).

## Context

The owner found that on the mannequin a piece "still looks wide, not like it is worn", whatever the
body. Their look Yohji1 (a jacket and trousers) on the default mannequin (studio-neutral-v15, 175 cm,
chest 72, waist 44, hips 72: every slider's minimum) showed the jacket hanging open far wider than the
body. That look went through the classic steps (the jacket open could not have been laid on by code):
trousers by FASHN, the jacket by nano-banana-2-lite with the layer prompt ("worn OPEN and layered OVER",
"match the garment's exact ... cut, length").

Two paid tests on the default mannequin, the same jacket (cut from the owner's 360° screenshot, as the
original sits in the cloud store), the prompts and settings of the code:

1. On the bare mannequin: the image model hung the jacket in front of it like a cape, its shoulders
   far past the mannequin's, the sleeves not plainly worn, and enlarged the figure against the prompt.
   FASHN put it on the shoulders, the sleeves on the arms, the figure as it was.
2. Over a shirt put on by FASHN first (the demo Oversized Poplin Shirt): the image model layered it
   open, the shirt showing, still wider than the body and longer. FASHN wore it closed over the shirt,
   the shirt kept (collar out over the lapels, cuffs and hem showing), the most like a worn outfit.

About US$0.5 in all.

## Decision

1. With FASHN's key, outerwear is a FASHN step as a top is (an upper-body `dress` step), after the
   top. Without the key, the image model layers it as before, worn open.
2. Classic looks with outerwear, made by FASHN, are keyed `classic3|` so pictures made the old way are
   not reused; looks without outerwear keep `classic2|` and their pictures.
3. Laid-on looks (ADR 0052) are unchanged; their fallback steps follow the same rule.

## Consequences

- A jacket is worn as its photo shows it: closed when photographed closed. A coat cannot be shown
  open over what is under it any more.
- FASHN may change what is under it a little: the shirt's long hem came out shorter.
- The outerwear step costs about US$0.15 instead of 0.034, and about 30 s.
- A sleeveless piece of outerwear (a waistcoat) also goes to FASHN, not to the stronger image model
  (ADR 0056); not yet tried.
- Still on the default mannequin's very slim body: a loose piece reads loose, as it would worn. Laying
  tops on by code (ADR 0052) still reads them about 15% wider than a worn piece (option A, set aside).
