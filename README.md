# Electronic Wardrobe

Electronic Wardrobe is a long-lived digital closet and outfit platform. The first release is an assignment demo; later releases will add persistence, ownership, social features, and optional intelligence without replacing the core UI.

## Current milestone

Database foundation work on `feature/database-foundation` is the current checkpoint.
Firebase Google sign-in and the server session remain the implemented identity layer; the first
durable data adapter is planned for Supabase PostgreSQL. The provider-neutral schema and a server-only
PostgreSQL transaction boundary now exist. Local tests verify idempotent Firebase identity → app user
→ personal workspace bootstrap, including concurrent first access and rollback. There is still no
Supabase Cloud connection, feature repository cutover, or new page behavior. The
localhost sign-in path was previously live-verified; Vercel configuration and Preview verification
remain unverified and deferred.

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
- `pg` server boundary for the locally verified identity and personal-workspace bootstrap
- Supabase PostgreSQL is the chosen first durable adapter; feature repositories and route cutover remain pending

## Local development

Requirements: Node.js 22.12 or newer and npm.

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
npm test
npm run build
```

Run all three with `npm run check`.

## Environment variables

Copy `.env.example` and provide the Firebase Web config and Firebase Admin service-account values
when testing live login; any Google account can sign in and gets its own workspace. Locally,
`DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54322/postgres` points at the local Supabase
stack. Web config values prefixed with
`NEXT_PUBLIC_` are public browser configuration. Admin values are server-only and must never be
logged or exposed to the client. `DATABASE_URL` is also server-only; remote/serverless use must use
the provider transaction-pooler URL with `sslmode=verify-full`. Without these values, the project still builds and `/login`
displays a disabled, explicit unconfigured state.

## Architecture

```text
UI → Feature logic → Service → Repository contract → Data source
```

See [ARCHITECTURE.md](./ARCHITECTURE.md), [DATA_PLATFORM.md](./docs/DATA_PLATFORM.md),
[AI_DATA_WORKFLOW.md](./docs/AI_DATA_WORKFLOW.md), [ADR 0006](./docs/adr/0006-use-provider-neutral-postgres-data-platform.md),
[ROADMAP.md](./ROADMAP.md), and [docs/UI_TUNING.md](./docs/UI_TUNING.md).

## Branches and releases

- `main`: stable and releasable
- `develop`: next release integration
- `feature/*`, `fix/*`, `refactor/*`, `docs/*`, `chore/*`: short-lived work branches
- First preserved release: `v0.1.0-assignment-demo`

Do not deploy, create a remote repository, or push without explicit approval.
