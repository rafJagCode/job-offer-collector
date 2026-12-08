# Job Offer Collector handoff

## Goal

Build a standalone TypeScript CLI that collects **all available offers from each supported source**. Follow every listing page and fetch details where needed. Use the same collector with an optional offer limit for small inspection runs. Store offers locally in SQLite at `data/offers.db`, then export one validated, versioned JobImport JSON file per source. AI Job Matcher is a separate project.

## What is in place

- The Node.js and pnpm bootstrap is complete. It was verified on Node.js 22.17.0 with pnpm 10.34.9. The project uses ESM, strict TypeScript, ESLint, and Zod.
- Source discovery and the V1 data model are documented. Checklist items D01, D02, and F01 were accepted.
- The 38 files under `src/` are empty placeholders. An earlier SOLID.Jobs prototype was removed at the user's direction. The `collect` package script still points to the removed `src/collect.ts`. Wire it to the planned `src/index.ts` entry point when implementing the CLI.
- SQLite initialization, table design, migrations, and the offer repository are pending. The local `data/offers.db` placeholder lives under the Git-ignored `data/` directory.
- Automated tests are paused, including writing new ones and running the existing bootstrap test. For code changes, use `corepack pnpm run typecheck` and `corepack pnpm run lint`.

## Implementation details

- Collectors control pagination and detail retrieval. The scraper modules extract data from permitted responses for Just Join IT and The Protocol. Source-specific Zod schemas validate external payloads as `unknown` before normalizers map them to the unified offer shape.
- Preserve the V1 distinction between unknown scalar values and empty lists. Offer identity is the pair `(source, externalId)`. Keep raw provider fields, database metadata, and the export contract distinct. [Architecture](ARCHITECTURE.md) · [V1 data model](DATA_MODEL.md)
- Keep real offers and raw data out of Git. Use sequential requests, timeouts, and explicit budgets for approved live checks. [Collection behavior](COLLECTORS.md) · [Agent instructions](../AGENTS.md)

## Source order

1. **SOLID.Jobs.** Start with its public offers API. The recorded IT sample uses zero-based pagination and includes full descriptions in the list records. Verify division coverage and pagination before relying on them for full collection.
2. **The Protocol.** Procced with playwright.
3. **Just Join IT.** The recorded list pages exposed distinct offer links and the detail pages exposed JobPosting JSON-LD. Confirm the end-of-list condition before claiming full coverage.

The source notes contain the observed payloads and remaining uncertainties. [Source discovery](DATA_SOURCES.md)

## Resume here

Read the agent instructions and pick up **S00**, the full SOLID.Jobs collector, once the user approves implementation. Keep the first change reviewable and defer later checklist items until review. The proposed first live check is up to five offers in one request through the full collector. Agree that scope separately before making a live request. [Implementation checklist](TODO.md) · [Verification](TESTING.md)
