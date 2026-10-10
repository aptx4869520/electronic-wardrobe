# Roadmap

## Now — v0.1 Assignment Demo

1. Foundation checkpoint. ✅
2. Domain contracts and mock repositories. ✅
3. Landing and shared application shell. ✅
4. Closet grid and category filtering. ✅
5. Garment detail. ✅ Query-backed modal; independent page and hybrid routing remain deferred.
6. Outfit builder and profile summary. ✅ Quiet Canvas composer with same-browser saved looks and repository-backed profile colophon.
7. Responsive and interaction stabilization, then tag `v0.1.0-assignment-demo`.

This is the only milestone that needs a presentation-oriented Demo. Later milestones are normal product iterations with focused validation.

## Next — Functional wardrobe

- Firebase Google authentication and server session boundary. ✅ Development project and localhost sign-in verified; Vercel configuration deferred.
- CSV import with mapping, preview, validation, confirmation, and duplicate handling.
- `.xlsx` import adapter.
- Replace the one-UID demo owner bridge with Firebase UID ownership.
- Garment create, update, and delete.
- Image upload and authenticated cloud outfits; migrate the browser adapter without changing UI contracts.
- Re-evaluate and implement the production data adapter.

Notion users can first import a database exported as CSV. Direct Notion API integration is evaluated only after the file workflow is reliable.

## Later

- Social posts, follows, likes, comments, and sharing.
- Style analytics and AI styling behind provider-neutral services.
- 360° / 3D garment experiments and virtual try-on research.

## Explicitly not now

- Production Firestore schema, additional OAuth providers, live social graph, AI providers, 3D infrastructure, or deployment without approval.
