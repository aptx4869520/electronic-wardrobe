# Electronic Wardrobe

Electronic Wardrobe is a long-lived digital closet and outfit platform. The first release is an assignment demo; later releases will add persistence, ownership, social features, and optional intelligence without replacing the core UI.

## Current milestone

Phase 1B — Closet archive. Landing, shared shell, ten original garment assets, and the filterable Closet route are implemented. Garment detail is the next checkpoint.

Read [CURRENT_STATE.md](./CURRENT_STATE.md) before starting work.

## First demo scope

The only presentation-oriented demo is `v0.1.0-assignment-demo`:

```text
Landing → Closet → Garment detail → Outfit builder → Profile
```

It will use mock data and local interaction through replaceable repository contracts. Authentication, Firebase, image upload, social actions, AI styling, analytics, 3D, and virtual try-on are out of scope for this release.

## Tech stack

- Next.js App Router
- React and TypeScript
- Tailwind CSS
- ESLint
- Mock repositories for the first demo
- GSAP core for the bounded Landing hero sequence
- Motion for Closet filtering and layout continuity
- Firebase is a future adapter, not a UI dependency

## Local development

Requirements: Node.js 20 or newer and npm.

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

`NEXT_PUBLIC_DATA_SOURCE=mock` is the only current setting. Firebase keys will be added only when the Firebase adapter is implemented.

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
