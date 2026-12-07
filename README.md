# Job Offer Collector

A standalone local TypeScript CLI for collecting real job listings, inspecting source data, and exporting a common versioned JSON contract. It is a feasibility and data preparation project, not a production synchronization service.

## Scope
- SOLID.Jobs first; Just Join IT second; The Protocol conditional on authorized listing access.
- Automatically discover pages and fetch details within an explicit limit; no manual per-offer work.
- Preserve permitted raw responses locally, validate and normalize them, export one JobImport per source, report data gaps.
- No database, UI, LLM, scoring, scheduling, persistent cache, checkpoint/resume engine, or deployment.
- No Fluff Jobs is deferred.

AI Job Matcher is a separate repository developed against synthetic mocks, not a runtime dependency on this collector. The collector supplies evidence about the contract and optionally real import files later.

## Development
Read AGENTS.md, TODO.md and docs/. No implementation exists yet. Proposed commands (not implemented):

```sh
pnpm collect solidjobs --limit 20
pnpm collect justjoinit --limit 20
pnpm normalize solidjobs --run <run-id>
pnpm test
```

Start with task D01. All live requests require confirmed permitted access and explicit approval of the test scope. Keep real data outside Git.
