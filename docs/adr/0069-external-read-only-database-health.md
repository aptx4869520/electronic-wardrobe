# ADR 0069: External read-only database health schedule

Date: 2026-11-06

Owner requested a script that automatically creates database activity within seven days. Reuse existing GitHub Actions with a six-hour schedule plus manual dispatch; no dependency install or public API endpoint. A bounded psql process runs only fixed SQL in a read-only transaction. Existing TLS configuration validation is reused. Dedicated health credentials, verified project binding, full TLS and private temporary CA are required; credentials/psql stderr never enter normal logs.

Activation is explicit through repository Variables and Secrets after the workflow reaches the default branch. No cloud credentials, database roles/grants, billing, publishing or scheduled runtime are changed by writing local files. This is connectivity monitoring and best-effort activity, not a pause exemption. GitHub scheduling can delay/drop runs and public-repository inactivity can disable schedules; paid Supabase plans remain the reliable inactivity-pausing exemption. The script cannot wake an already paused project.

Setup, cadence, limitations, references and failure handling are maintained in [tools/ops/README.md](../../tools/ops/README.md). Offline tests are required before activation; live evidence must come from a successful configured run.
