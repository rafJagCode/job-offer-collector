# Job Offer Collector

A standalone TypeScript CLI that collects job offers from Polish job boards and writes normalized offers directly to Supabase (`public.offers`). **AI Job Matcher** reads active offers (`is_active = true`) from that same table.

## Purpose & supported sources

The collector traverses listing pages sequentially, fetches offer detail pages where required, validates provider payloads with Zod, and normalizes offers into the shared `public.offers` schema.

Supported sources:

- **SOLID.Jobs (`solidjobs`)** — public offers JSON API across divisions.
- **Just Join IT (`justjoin`)** — Playwright scraper reading listing and detail JSON-LD.
- **The Protocol (`theprotocol`)** — Playwright SSR (`__NEXT_DATA__`) scraper running in a visible Chrome window (`headless: false`).

## Prerequisites

- **Node.js** `22.x` starting at `22.17.0`, `24.x`, or `26.x`
- **Corepack / pnpm** (`10.34.9`, configured via `package.json`)
- **Google Chrome** installed locally (required for `justjoin` and `theprotocol` browser collection)

## Setup

Run `corepack pnpm install --frozen-lockfile` from the repository root. Copy `.env.example` to `.env` and set `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` for the Supabase project that contains `public.offers`. You can also supply both values through the process environment. Keep the service role key private. Git ignores `.env`.

## Source filters

Copy `collector.config.example.json` to `collector.config.json` to configure the sources. Replace or remove the example SOLID.Jobs subcategory placeholder before collection. Git ignores `collector.config.json`.

- Set `enabled` for each source to control which sources run by default. `--source` explicitly selects one source, including a disabled source.
- For `solidjobs`, set `divisions` and optionally `filters` with `cities`, `categories`, `subCategories`, `experiences`, `searchTerm`, or `minimumSalary`.
- For `justjoin` and `theprotocol`, set `urls` to a list of same-site listing URLs or paths. Use Just Join IT `/job-offers/...` paths with filter query parameters or The Protocol `/praca` and `/filtry/...` paths. Leave pagination parameters to the collector. An empty or omitted `urls` list uses the source's default listing.

With no `collector.config.json`, all sources are enabled, SOLID.Jobs traverses all divisions, and the browser sources use their default listings. Pass `--config=<path>` to load a different file. An explicitly specified file must exist and pass validation.

## CLI usage

Run enabled sources sequentially in the order `solidjobs`, `justjoin`, `theprotocol`.

- `corepack pnpm collect`

Run a single source with bounded scope to collect and normalize offers without accessing Supabase.

- `corepack pnpm collect --source=solidjobs --limit=5 --max-requests=1 --dry-run`
- `corepack pnpm collect --source=justjoin --limit=5 --max-requests=6 --dry-run`
- `corepack pnpm collect --source=theprotocol --limit=10 --max-requests=11 --dry-run`

Available flags:

- `--source=<solidjobs|justjoin|theprotocol>` — run only the selected source.
- `--limit=<number>` — stop after discovering the given number of unique offer IDs.
- `--max-requests=<number>` — cap HTTP requests (SOLID.Jobs) or top-level browser navigations (Just Join IT / The Protocol) per source, including retries.
- `--campaign=<identifier>` — override the SOLID.Jobs campaign identifier. Set `SOLIDJOBS_CAMPAIGN` in the process environment to override the default `job-offer-collector`.
- `--config=<path>` — load source configuration from the given file path.
- `--dry-run` — run live collection and normalization, then discard the results. Supabase credentials are optional in this mode.
- `--help` — print CLI usage information.

The collector reconciles each source once after its entire configured scope completes without errors or either CLI cap. Browser sources also close their sessions before reconciling. Offers missing from the combined results can be marked inactive (`is_active = false`), including offers outside newly narrowed filters. An empty set of discovered IDs leaves existing rows active.

| Exit code | Meaning |
| --- | --- |
| `0` | All selected sources completed without collection errors, no sources were enabled, or help was printed. |
| `1` | A source failed or partially completed with errors, or CLI or startup configuration was invalid. |
| `130` | Interrupted by `SIGINT`. |
| `143` | Terminated by `SIGTERM`. |

## Verification

- `corepack pnpm run typecheck`
- `corepack pnpm run lint`
- `corepack pnpm test`

The Vitest suite runs entirely offline with synthetic fixtures and mocked HTTP, browser, and Supabase access.
