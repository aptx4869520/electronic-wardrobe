# Handoff

Current checkpoint: [CURRENT_STATE.md](CURRENT_STATE.md). Latest decision: [ADR 0069](docs/adr/0069-external-read-only-database-health.md).

MODEL now provides additive Mannequin / My photo modes with local product/person imports, owned wardrobe/saved-look selection, shared quotas and a separate private FASHN pipeline. Original mannequin geometry, sizing and generation remain intact. No schema/dependency/deployment change and no paid inference performed.

Previous mannequin/UI checkpoint, presets, asset identities and verification are preserved in [the archived current state](docs/archive/CURRENT_STATE-before-personal-photo-2026-11-03.md). Sculpture compatibility remains governed by [ADR 0065](docs/adr/0065-style-first-body-sculptures.md); rebuild instructions: [tools/mannequin/README.md](tools/mannequin/README.md).

Use CURRENT_STATE for completed validation and remaining live-service limitations. Never run paid inference merely to recheck the import UI.

Latest UI polish: separate selection/action rows and more breathing room; photo actions use shared icon-label reveal, saved-look options stay on one line, and mode captions explicitly name try-on. Spacing control points and the optional MorphSelect singleLine behavior are in docs/UI_TUNING.md.

Face-first checkpoint: new personal-photo jobs use Product to Model with face_reference and a fixed white cyclorama reference, then Try-On Max for later pieces. New photo2-white-studio cache namespace; old photo1 jobs remain compatible. UI asks for a face portrait and states generated body proportions. Owner approved first-piece 5 credits / later-piece 2 credits; no paid inference performed.

New-piece checkpoint: owner approved default Packshot + transparent removal; source-aligned masks skipped, private original retained with asset cleanup. Optional Nano Touch up remains separate. Six inline hidden photo-example cards support hover/focus/touch. No paid inference; actual quality/cost and hosting duration require live review. See ADR 0068 and CURRENT_STATE.

Database health (2026-11-06): prepared GitHub Actions cron every 6 hours and a fixed read-only psql script with project/TLS validation. OFF pending default-branch publishing plus dedicated health Secrets/Variables. No live DB query or cloud configuration changed. Follow tools/ops/README.md; verify manual and scheduled runs before calling it active.

2026-11-07: isolated local `chore/supabase-health` review at `/private/tmp/wardrobe-health-review-20261107`, based on live default `feature/closet-grid` (`7844ec9`). 3 native Node tests passed; secrets/variables absent; explicit publication approval pending. Do not merge the dirty app branch to enable this schedule.

2026-11-11: owner approved publishing health-only files and manual testing. Published 0f76bb9/df69a8b to default feature/closet-grid. Run 42990023853 passed 4 offline tests but refused connection: recognized pooler host, username project suffix mismatch. Owner must correct URL username in GitHub Secret; no password/TLS/SQL validation yet. Auto schedule remains false. See CURRENT_STATE for next step.

Latest 2026-11-11 test: 42994274614 failed target validation after URL Secret and PROJECT_REF changed during testing. PROJECT_REF now ieadpsrroowrjdlgnszz; previous cedcipmgojwsqedoswmu attempt reached DB connection but failed without a recognized category. 5 native tests pass. Confirm intended project and consistent settings before retry. Auto schedule remains false.

2026-11-11 19:00 Asia/Taipei: original wardrobe project ieadpsrroowrjdlgnszz manual test succeeded after owner created account/updated Secrets. Run 43008292997: 5 native tests passed; TLS-verified read-only SELECT 1 returned ok:true. Automatic schedule remains false pending explicit activation approval. Previous failed-run notes are superseded by this success; see CURRENT_STATE.

2026-11-11 19:03 Asia/Taipei: owner explicitly approved every-six-hour automation. GitHub SUPABASE_HEALTH_ENABLED=true read back, workflow active, original project ID verified. Manual SELECT 1 already successful; first scheduled run pending (next nominal Taiwan 20:23). Local dev started on 127.0.0.1:3000 at owner request.

2026-11-11 local startup fix: Colima stopped caused app ECONNREFUSED at 127.0.0.1:54322. Started existing Colima; original DB/Storage containers auto-restored healthy and read-only SELECT 1 passed. No reset or cloud/config/code changes. User refresh of authenticated page is still required to verify member UI.

2026-11-11 deployment preparation: latest dirty working tree passed full check (261 tests/82 skipped, 18-route build). Safe source snapshot at /private/tmp/electronic-wardrobe-deploy-20261111 with SHA256 manifest; no environment files or MCP config uploaded. Existing Vercel MCP project lookup returned 404. Official CLI device authorization is pending owner completion; target is existing project Preview, not Production. No deployment URL yet.

2026-11-11 deployment success: latest local app working tree deployed to existing electronic-wardrobe Preview, dpl_3HqKe8Vv9vsLdPokTtSKbJhGNdHH, https://electronic-wardrobe-733c70vr5-aptx4869520-8417s-projects.vercel.app. CLI inspect confirms preview/Ready. Production unchanged. Initial omitted tools/ops dependency fixed in deployment snapshot; native 5 tests pass. Full local check passed (261 tests/82 skipped/18-route build). Safe snapshot and SHA256 manifest retained under /private/tmp/electronic-wardrobe-deploy-20261111; no local env or MCP uploaded. Existing Vercel auth protection retained; signed-in data and paid provider flow remain unverified. No app Git commit/push performed.
