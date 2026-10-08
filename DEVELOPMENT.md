# Development

## Start a task

1. Read `README.md`, `AGENTS.md`, `CURRENT_STATE.md`, and `ARCHITECTURE.md`.
2. Confirm `git status --short --branch` and preserve unrelated changes.
3. Work from `develop` on a short-lived branch named for one checkpoint.
4. State scope, exclusions, architecture impact, temporary decisions, expected files, and validation.

## Local commands

```bash
npm install
npm run dev
npm run lint
npm run typecheck
npm run build
```

Use `npm run check` for the full checkpoint gate.

## Checkpoint rules

- Keep one task in progress.
- Prefer 30–60 minute slices that can be independently understood and validated.
- Update `CURRENT_STATE.md` and `HANDOFF.md` before ending.
- Record temporary implementations and their replacement path.
- Do not mark TODOs as completed work.
- Use a deterministic mock dataset so another agent can reproduce the same UI.

## Commit convention

Use `feat:`, `fix:`, `refactor:`, `docs:`, `style:`, `test:`, or `chore:`. A checkpoint commit should explain one coherent change.

## Pull request summary

Record What, Why, Changes, Test, Known limitations, and Next. External PR creation or push requires approval.

## Dependency safety

- Add a package only when the current slice requires it.
- Inspect security and maintenance impact first.
- Do not use force-based audit fixes without reviewing breaking changes.
- Keep `package-lock.json` committed.
