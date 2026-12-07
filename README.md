# Job Offer Collector

A planned standalone TypeScript CLI for personal use. Its purpose is to collect real job offers locally, inspect their structure, and export validated, versioned JobImport JSON.

## Scope

- Inspect saved offer samples from SOLID.Jobs first, The Protocol second if an authorized listing route is available, and Just Join IT third.
- Automatically discover pages and fetch details within an explicit limit; no manual per-offer work.
- Keep permitted raw and normalized data locally, export one JobImport per source, and report data gaps. Keep real offers out of Git.
- No database, UI, LLM, scoring, scheduling, persistent cache, checkpoint/resume engine, or deployment.
- No Fluff Jobs is out of scope.

AI Job Matcher is a separate repository developed against synthetic mocks, not a runtime dependency on this collector. The collector supplies evidence about the contract and optionally real import files later.

## Development

Read [AGENTS.md](AGENTS.md) and the [implementation checklist](docs/TODO.md). The project documents cover [architecture](docs/ARCHITECTURE.md), [collection behavior](docs/COLLECTORS.md), the [V1 contract](docs/DATA_MODEL.md), [source evidence and permissions](docs/DATA_SOURCES.md), and [testing](docs/TESTING.md).

### Verify the bootstrap

From the repository root, use Node.js 22.17 or later in the 22.x line and Corepack. Corepack selects the pnpm version pinned in `package.json`.

```sh
corepack pnpm install --frozen-lockfile
corepack pnpm run typecheck
corepack pnpm run lint
corepack pnpm test
```

### Proposed commands for the future CLI

```sh
pnpm collect solidjobs --limit 5
pnpm collect justjoinit --limit 5
pnpm normalize solidjobs --run <run-id>
```

Each live run requires confirmed permitted access and separate user approval of its scope.
