# Electronic Wardrobe

Electronic Wardrobe is a long-lived digital closet and outfit platform. The first release is an assignment demo; later releases will add persistence, ownership, social features, and optional intelligence without replacing the core UI.

## Current milestone

Phase 2A — Firebase Google authentication foundation. The assignment-demo journey remains intact,
Profile fails closed behind a verified server session, and the localhost Google sign-in path is
live-verified. The local Phase 1 rendered acceptance pass is complete; Vercel configuration is
intentionally deferred.

Read [CURRENT_STATE.md](./CURRENT_STATE.md) before starting work.

## First demo scope

The only presentation-oriented demo is `v0.1.0-assignment-demo`:

```text
Landing → Closet → Garment detail → Outfit builder → Profile
```

It uses deterministic mock read adapters and local interaction through replaceable repository contracts. Compose additionally stores user-created looks in a versioned browser adapter so they survive reloads on the same device and origin. Firebase Google authentication is now present as a separate identity layer; image upload, cloud data persistence, social actions, AI styling, analytics, 3D, and virtual try-on remain out of scope.

## Current routes and URL state

- `/` — Landing.
- `/closet` — Closet archive.
- `/closet?category=tops` — shareable category filter.
- `/closet?item=garment_white_poplin_shirt` — shareable garment detail modal.
- `category` and `item` may be combined; closing detail preserves the active category.
- `/outfits` — dominant left-side 2D fitting canvas, searchable garment archive at right, and create-only same-browser saved looks.
- `/login` — Google sign-in and honest unconfigured/error states.
- `/profile` — authenticated, repository-backed personal archive summary and recorded looks.

The `item` query is the accepted `v0.1` modal contract, not a permanent replacement for an independent detail route. The planned hybrid-routing migration is recorded in [ADR 0003](./docs/adr/0003-use-query-backed-garment-detail-for-v0-1.md).

## Tech stack

- Next.js App Router
- React and TypeScript
- Tailwind CSS
- ESLint
- Mock repositories for the first demo
- GSAP core for the bounded Landing hero sequence
- Motion for Closet filtering and layout continuity
- Versioned browser persistence for `v0.1` outfits
- Firebase Web/Auth and Admin SDKs for Google identity and server session cookies
- Firebase remains outside garment/outfit/profile UI and is still a future data adapter

## Local development

Requirements: Node.js 22 or newer and npm.

```bash
npm install
cp .env.example .env.local
npm run dev
```

Open `http://localhost:3000`.

## Validation

```bash
npm run lint
npm run typecheck
npm run build
```

Run all three with `npm run check`.

## Environment variables

Copy `.env.example` and provide the Firebase Web config, Firebase Admin service-account values, and
the one linked `FIREBASE_DEMO_OWNER_UID` when testing live login. Web config values prefixed with
`NEXT_PUBLIC_` are public browser configuration. Admin values are server-only and must never be
logged or exposed to the client. Without these values, the project still builds and `/login`
displays a disabled, explicit unconfigured state.

## Architecture

```text
UI → Feature logic → Service → Repository contract → Data source
```

See [ARCHITECTURE.md](./ARCHITECTURE.md), [ROADMAP.md](./ROADMAP.md), and [docs/UI_TUNING.md](./docs/UI_TUNING.md).

## Branches and releases

- `main`: stable and releasable
- `develop`: next release integration
- `feature/*`, `fix/*`, `docs/*`, `refactor/*`: short-lived work branches
- First preserved release: `v0.1.0-assignment-demo`

Do not deploy, create a remote repository, or push without explicit approval.
