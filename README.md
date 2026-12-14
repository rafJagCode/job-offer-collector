# Job Offer Collector

A standalone TypeScript CLI that collects job offers from Polish job boards, normalizes them into a unified format, and stores them for **AI Job Matcher**.

## Purpose & supported sources

The collector traverses listing pages sequentially, fetches offer detail pages where required, validates provider payloads with Zod, and normalizes offers into the shared `public.offers` schema.

Supported sources:

- **SOLID.Jobs (`solidjobs`)** — public offers JSON API across divisions.
- **Just Join IT (`justjoin`)** — Playwright scraper reading listing and detail JSON-LD.
- **The Protocol (`theprotocol`)** — Playwright SSR (`__NEXT_DATA__`) scraper running in a visible Chrome window (`headless: false`).

> **Current status:** The codebase is transitioning from local SQLite persistence (`data/offers.db`) to direct **Supabase (`public.offers`)** persistence using `@supabase/supabase-js`. See `PROJECT.md` for the target architecture and cleanup roadmap.

## Prerequisites

- **Node.js** `22.17.0+` (or `24.x` / `26.x`)
- **Corepack / pnpm** (`10.34.9`, configured via `package.json`)
- **Google Chrome** installed locally (required for `justjoin` and `theprotocol` browser collection)

## Setup & checks

1. Install dependencies using Corepack from the repository root:
   - `corepack pnpm install --frozen-lockfile`
2. Verify TypeScript types and ESLint rules:
   - `corepack pnpm run typecheck`
   - `corepack pnpm run lint`

Automated Vitest tests are currently paused during codebase cleanup and will be enabled once the Supabase migration and normalizer audit are complete.

## CLI usage

Run all sources sequentially (`solidjobs`, `justjoin`, `theprotocol`):

- `pnpm collect`

Run a single source with bounded scope for inspection:

- `pnpm collect --source=solidjobs --limit=5 --max-requests=1`
- `pnpm collect --source=justjoin --limit=5 --max-requests=6`
- `pnpm collect --source=theprotocol --limit=10 --max-requests=11`

Available flags:

- `--source=<solidjobs|justjoin|theprotocol>` — run only the selected source.
- `--limit=<number>` — stop after discovering the given number of unique offer IDs.
- `--max-requests=<number>` — cap HTTP requests (SOLID.Jobs) or top-level browser navigations (Just Join IT / The Protocol) per source, including retries.
- `--campaign=<identifier>` — override the SOLID.Jobs campaign identifier (can also be set via the `SOLIDJOBS_CAMPAIGN` environment variable).
- `--help` — print CLI usage information.

Lifecycle & exit behavior:

- Deactivation of missing offers (`is_active = false`) runs only after a complete, uncapped, unfiltered run finishes without errors.
- Process exit codes: `0` when all selected sources complete cleanly, `1` on partial or failed collection, `130` on `SIGINT`, and `143` on `SIGTERM`.
