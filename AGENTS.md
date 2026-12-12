# Project Rules

## Required reading

Before editing, read `README.md`, `AGENTS.md`, `PROJECT.md`, `CURRENT_STATE.md`, and `ARCHITECTURE.md` in that order. For identity, workspace, repository, migration, import, asset, or data-access work, also read `docs/DATA_PLATFORM.md`, `docs/AI_DATA_WORKFLOW.md`, and ADR 0006 before editing.

## Purpose

Build a digital wardrobe and outfit product that can evolve from one assignment demo into a maintained product. Prefer the smallest explicit, replaceable, testable design that serves the current milestone.

## Current restrictions

- Work only within the active milestone in `CURRENT_STATE.md`.
- The first release may use mock data, but mock data belongs behind repository contracts.
- Do not add Firebase, authentication, social, AI, analytics, 3D, or deployment work during the assignment demo unless the user changes scope.
- Do not deploy, push, create cloud resources, delete data, or change production state without explicit approval.
- Do not change domain contracts casually. Record meaningful architecture decisions in `docs/adr/`.
- The current database-foundation checkpoint includes a local migration and database tests. Do not infer permission to connect Supabase Cloud, change secrets, implement a runtime adapter, migrate user data, or deploy from these files.

## Architecture

```text
Route / UI → feature logic → feature service → repository interface → data adapter
```

Feature code lives under `src/features/<feature>/`. Only truly shared primitives belong in `src/components`, `src/lib`, or `src/types`.

## UI rules

- 按鈕不得額外出現包住整顆按鈕的一圈焦點外框：禁止用 `outline`、外圈 `box-shadow` 或重複邊框表示 focus；實心選取底色與非按鈕容器邊界不受影響。鍵盤焦點沿用全站淡底色，必要時用短底線／底部標記，不能用 opacity、縮小或隱藏。不要在 feature CSS 加回圓形／膠囊形 focus ring。
- ICON 的名稱不得在懸停時往旁邊展開推擠其他元素（2026-12-12，擁擠的列滑過時一路跳動、目標移位）：用共用 `reveal.reveal`＋`reveal.label`，名稱停 300ms 浮在上方（`reveal-name-tip.tsx`，出現過一次後相鄰的立即切換，按下即隱藏）；只有被選中的項目（`aria-pressed="true"`／`aria-current="page"`）常駐顯示名稱，切換時彈開，選中樣式用墨色實心（ADR 0115）。刪除等不可逆操作直接顯示文字（`reveal.keep`）。觸控裝置保留可讀標籤。新增或修改後滑過整列一次，確認沒有元素被推動、沒有殘留外圈。

- Global colors and visual tokens live in `src/app/globals.css`.
- Motion duration, easing, stagger, and tilt values live in `src/lib/config/motion.ts`.
- Feature availability lives in `src/lib/config/features.ts`.
- Update `docs/UI_TUNING.md` whenever a new user-adjustable visual value is introduced.
- Keep keyboard focus, semantic HTML, contrast, and narrow-screen behavior intact.
- Treat Awwwards quality as a craft bar, never as an award claim. One authored hero moment is stronger than motion everywhere.
- CSS owns hover, focus, and press; Motion may own shared-layout product transitions; GSAP may own hero and justified scroll choreography. Never let two systems control the same transform.
- 3D presentation is a teacher-prioritized midterm feature (see `PROJECT.md`). Three.js / React Three Fiber are allowed for it once its ADR is accepted; keep them inside the 3D feature, load them only where the viewer renders, and keep a 2D fallback for every garment.

## Data and imports

- Stable IDs are mandatory; never use array indexes as identity.
- UI components must not import Firebase or source-specific parsers.
- Firebase Auth/session remains the authentication boundary; Supabase PostgreSQL is the first planned durable data adapter. Keep application user IDs, Firebase UIDs, and workspace IDs distinct. Server code derives identity and membership before personal data access; client IDs are never authority. A Supabase service-role key bypasses RLS and requires explicit server authorization.
- Excel and Notion imports enter through adapters. The first supported common path will be CSV exported from Excel or Notion; `.xlsx` and direct Notion API access are later adapters.
- Import must follow parse → map → preview → validate → confirm → repository write. Never write immediately after file selection.

## Git rules

- Never develop directly on `main`.
- Branch names: `feature/*`, `fix/*`, `refactor/*`, `docs/*`, or `chore/*`.
- Commits use `feat:`, `fix:`, `refactor:`, `docs:`, `style:`, `test:`, or `chore:`.
- Each commit should represent one understandable checkpoint.
- Preserve the first demo with the annotated tag `v0.1.0-assignment-demo` only after acceptance.

## Required workflow

1. Confirm the current branch and milestone.
2. State scope, exclusions, architecture impact, temporary decisions, expected files, and validation.
3. Inspect existing contracts before editing.
4. Implement the smallest complete slice.
5. Run the narrowest relevant checks. Documentation requires `git diff --check` and internal link/path review. Schema work requires migration replay plus positive and negative constraint tests on an isolated database. Before a TypeScript code checkpoint run lint, typecheck, and build, plus checks for the changed behavior.
6. Update `CURRENT_STATE.md` and `HANDOFF.md` in the same checkpoint.
7. Report changed files, temporary decisions, known limitations, checks, Git status, and the single next step.

## Definition of done

- Requested behavior works.
- For code changes, TypeScript, lint, and build pass. For docs-only changes, formatting and internal links/paths pass review.
- Desktop and basic mobile layout are checked when UI changed.
- Temporary decisions and architecture debt are recorded.
- `CURRENT_STATE.md` identifies exactly one next task.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
