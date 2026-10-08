# Decision: Next.js with repository boundaries

## Context

The assignment needs a quick frontend Demo, while the same repository must later support persistent data and social features.

## Decision

Use Next.js App Router, React, TypeScript, and Tailwind. UI and feature logic depend on repository interfaces. The assignment uses mock adapters; a later persistence adapter implements the same contract.

## Alternatives

- Direct Firebase calls from components: fast initially but couples UI to a provider.
- Full clean architecture or microservices: more structure than the current milestone needs.
- Separate assignment and production repositories: preserves neither history nor upgrade path reliably.

## Consequences

The first contract checkpoint takes slightly longer, but the demo and production adapters can coexist without rewriting UI. Temporary implementations must be recorded.

## Revisit when

- Relational queries become central.
- Backend business rules outgrow a BaaS.
- Cost, security, or offline requirements change.
