# Job Offer Collector

A standalone TypeScript CLI for personal use. It collects offers from supported sources and writes normalized offers to local SQLite storage at `data/offers.db`.

## Scope

- Inspect saved offer samples from SOLID.Jobs first, The Protocol second if an authorized listing route is available, and Just Join IT third.
- Follow all listing pages and fetch details where needed. For inspection, run the same collector with an optional offer limit.
- Keep saved samples and normalized offers local. A versioned JobImport export is planned. Keep real offers out of Git.
- No UI, LLM, scoring, scheduling, persistent cache, checkpoint/resume engine, or deployment.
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
```

Automated tests are deferred for now. Typecheck and lint remain available.

### Collect offers

```sh
pnpm collect
pnpm collect --source=solidjobs --limit=5 --max-requests=1
pnpm collect --source=justjoin --limit=5 --max-requests=6
```

With no source flag, the CLI runs SOLID.Jobs, Just Join IT, and The Protocol in sequence. Use `--campaign` or `SOLIDJOBS_CAMPAIGN` to override the default SOLID.Jobs campaign identifier. Browser sources require Chrome.

The Protocol requires a local JSON file with verified Next.js listing paths. Set `--protocol-layout=<path>` or `THEPROTOCOL_LAYOUT`. The file must contain `offersPath`, `offerUrlPath`, `pageNumberPath`, and `totalPagesPath` as arrays of property names. The offer URL path is relative to each listing entry. The other paths are relative to Next.js `pageProps`. The CLI reports a configuration failure for The Protocol when the file is absent and still runs the other selected sources.

Each live run requires confirmed permitted access and separate user approval of its scope. `--max-requests` caps attempts per source, including retries. For browser sources, it counts top-level navigation attempts. Offer and request caps disable deactivation. The CLI exits with status 1 when a source fails or returns partial results, 130 on SIGINT, and 143 on SIGTERM.
