# ADR 0011: Public midterm release with server-side background removal

Date: 2026-10-15

## Status

Accepted by the user on 2026-10-15. Nothing implemented yet; this records the decisions that shape
the public midterm release (2026-10-26, see [PROJECT.md](../../PROJECT.md)).

## Context

The teacher expects every classmate (about 10–20 people) to open the public site and try it on their
own phone. That needs three things the current build lacks: a visitor experience before sign-in,
real per-member data, and garment photos that look right as 3D cards (ADR 0010). Classmates' photos
have backgrounds, while the 3D cards were designed around clean cutouts.

## Decisions

### 1. Visitors see a read-only demo wardrobe

- Signed-out visitors can browse the demo wardrobe, garment detail, and the 3D views without an
  account. They cannot create, edit, or save anything.
- A signed-in member sees their own personal workspace (empty at first) and uploads their own
  garments. Open registration for any valid Firebase account stays as decided in ADR 0007.
- The demo wardrobe is served from the existing mock fixtures, not from a database workspace, so no
  member can modify it and no seed data has to be kept in sync with production.

### 2. Background removal runs on the server through Replicate

Options compared on 2026-10-15:

| | Replicate `851-labs/background-remover` (selected) | Photoroom API | Browser `@imgly/background-removal` | Browser BiRefNet-lite |
|---|---|---|---|---|
| Licence | Model code MIT (`transparent-background`) | Commercial API | AGPL-3.0 (read in the repository LICENSE) | MIT |
| Cost | About US$0.00047 per image on a T4 (model page) | About US$0.02 per image (third-party listings) | Free | Free |
| Phone experience | Upload only; about 3 s server time | Same | 40–80 MB model download per device | 115 MB fp16 model; impractical |
| Main risk | Paid third-party dependency; photos leave our providers | Cost; unclear free quota | AGPL would require publishing this private repository | Too heavy for phones |

- The server sends a short-lived signed read URL of the uploaded, normalized photo to Replicate,
  downloads the result, and stores the cutout as the garment asset. The browser never talks to
  Replicate, and the token (`REPLICATE_API_TOKEN`) exists only in server environment variables.
- Removal sits behind a `BackgroundRemover` adapter, so another provider or a self-hosted model can
  replace it without touching the upload workflow.
- If removal fails or times out, the garment keeps the normalized photo and records that in
  `processor_version`; the upload never fails because of removal alone.
- Cost guards: the server resizes before removal (longest edge at most 2048 px) and limits removals
  per member per day (initially 60). The account holds US$5 of prepaid credit; the estimated midterm
  use is about 1,400 images, or about US$0.70.
- The upload screen tells members that their photo is sent to a background removal service.

### 3. Production branch

The Vercel production branch no longer has to stay on `feature/closet-grid` after the proposal
presentation. The switch happens only after the release passes on a Preview URL and the user
confirms it.

## Facts checked on 2026-10-15

- <https://replicate.com/pricing>: public models are billed for processing time; T4 costs
  US$0.000225 per second.
- <https://replicate.com/851-labs/background-remover>: typical run about 3 s, about US$0.00047 per run;
  it wraps <https://github.com/plemeri/transparent-background> (MIT LICENSE read directly).
- <https://github.com/imgly/background-removal-js> LICENSE.md: GNU AGPL v3.
- <https://huggingface.co/onnx-community/BiRefNet_lite-ONNX>: MIT; `model_fp16.onnx` is 115 MB.
- Photoroom pricing comes from third-party listings only and was not used for the decision.

Not yet verified: cutout quality on real garment photos, the actual billed cost per image, and the
model's output when the garment fills the frame. Measure all three with real photos before the
guided upload ships.

## Consequences

- The media workflow in [MEDIA_ARCHITECTURE.md](../MEDIA_ARCHITECTURE.md) gains a server removal
  step between upload and ready; the cover becomes `ready` only after removal succeeds or falls back.
- Garment photos are processed by a US third-party service. Members are told so on the upload screen.
- A paid dependency exists: when credit runs out, removal fails and the photo fallback applies.
