# Project

Requirements, goals, and scope for Electronic Wardrobe. Timeline lives in [ROADMAP.md](ROADMAP.md);
decisions and their reasons in [docs/adr/](docs/adr/); current state in [CURRENT_STATE.md](CURRENT_STATE.md).
Last updated 2026-10-15.

## Product

A **social digital wardrobe**: people build a wardrobe from photos of clothes they own, compose
outfits from it, share their wardrobe, and style friends using the friend's own clothes.

The product line, in order of value:

1. **Build** — a personal digital wardrobe (garments with photos, category, brand, color, season,
   material, notes; search and filter).
2. **Style** — compose outfits from owned garments and save them.
3. **Share** — public, followers-only, or private wardrobes and garments; view other wardrobes.
4. **Collaborate** — style a friend from their wardrobe and send the look as a proposal they can
   save or decline.

The differentiator is not "Instagram for clothes" but: *my clothes are data that I, my friends, and
later AI can operate on.* Ownership is never copied: saving someone else's garment is a bookmark or
wishlist entry, not an item in your closet.

## Audience and scale

- A university course final project. Real users are the teacher and classmates: about **10–20
  people**, each importing photos of their own garments.
- Design for correctness and privacy at this scale; do not build infrastructure for hypothetical
  scale (no CDN, queues, or microservices unless a measured need appears).

## Deadlines

| Date | Milestone | Expectation |
|---|---|---|
| 2026-10-26 | Midterm | The teacher sees the product outline working, led by the 3D presentation |
| 2026-11-16 | Final | Classmates use it with their own garments; the rest is refinement |

## Teacher feedback (2026-10 proposal review)

- The **3D presentation** is the most valuable part and should be attempted as early as possible.
- If 3D proves too difficult, deliver the same experience in 2D.
- The teacher did not specify which kind of 3D. The owner's principle: choose what is achievable
  and still reaches high completion.

## 3D presentation strategy

Status: proposed 2026-10-15, awaiting the owner's confirmation before an ADR and implementation.

Because users import their own garments, every uploaded garment must appear in 3D automatically,
without hand-made models. Automatically fitting arbitrary garments onto a body (rigging, cloth
deformation, clipping) is research-level and out of scope.

| Tier | What | Covers | Target |
|---|---|---|---|
| Base (guaranteed) | Each garment is a **double-sided card**: front cutout on the front face, back photo on the back face, with slight curvature and thickness, in a 3D boutique display space. Drag to rotate 360°, zoom; turning the card shows the real back of the garment. | Every garment, immediately after upload | Midterm |
| Look | An outfit's garments arranged as a floating stack in body order (outer, top, bottom, shoes, accessories) and rotated together. | Every outfit | Midterm |
| Upgrade (optional) | AI image-to-3D generates a real model for chosen garments (best for structured items like shoes and bags); the card stays the fallback before and after failure. | Garments the user selects | Final |
| 2D fallback | Front/back flip with a light turning motion on the existing Outfit page. | Every garment | Only if the base tier fails |

The base tier depends on background-removed cutouts. Until automatic background removal is chosen
(see [docs/IMAGE_IMPORT_CONSISTENCY.md](docs/IMAGE_IMPORT_CONSISTENCY.md)), accept already
cut-out PNGs and show un-removed photos as photo cards. The 10 demo garments already have front
cutouts and back photos, so the 3D work can start before uploads exist. The media model reserves
`front` and `back` image roles for exactly this.

## Scope and stop lines

| Phase | Content | Status |
|---|---|---|
| 1 Digital wardrobe | Login, profile, garment CRUD with photos, category, search, filter | UI on mocks; PostgreSQL repositories done; upload pending |
| 2 Outfit system | Outfit builder, save, edit, detail | UI on mocks; PostgreSQL repository done |
| 3D presentation | Base and Look tiers above | **Moved forward by teacher feedback; midterm** |
| 3 Social | Mutual friends via invite link, per-friend sharing, read-only friend wardrobe (ADR 0023) | Minimal version at midterm; search and more at final |
| 4 Collaborative styling | View a friend's wardrobe, style them, send a proposal, accept/save | Final (the intended end point) |
| 5 Wardrobe intelligence | Calendar, wear count, cost per wear, dashboard | Bonus |
| AI | Garment recognition, auto-tagging, styling from owned garments only, similarity | Bonus |
| Extended social | Wishlist, borrowing workflow, notifications, feed | Bonus |

Stop lines: phases 1–2 plus 3D base is the minimum; phases 1–4 plus 3D is the intended final
product; everything after is bonus.

## Explicitly out of scope

- Chat and realtime messaging.
- AI virtual try-on on a user's own body photo — this original exclusion was superseded by owner approval on 2026-11-03; see [ADR 0066](docs/adr/0066-personal-photo-try-on-mode.md) for the bounded MODEL photo mode.
- Cloth physics and automatic garment fitting onto a body.
- A full social feed before collaborative styling works.
- Generative editing that changes a garment's real shape, color, or material.
