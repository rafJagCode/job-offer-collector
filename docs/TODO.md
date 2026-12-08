# Implementation checklist

Next task awaiting approval: S00, implement full SOLID.Jobs collection. Automated tests are deferred for now. Use typecheck and lint for code changes. Work on one checklist item at a time. Record results or blockers under the item and wait for user review before advancing.

## Discovery
- [x] D01 — Review source access/terms and proposed live test scope. Accepted by user.
  - [Source evidence and permission status](DATA_SOURCES.md) records the user's permission assumption for personal collection and use. Each live run still needs separate scope approval.
  - [Verification budgets](TESTING.md) and [collection behavior](COLLECTORS.md) cover the proposed 5- and 50-offer stages, per-run request caps, pacing, timeouts, stop rules, and local data handling.
  - Offline checks passed: `git diff --check` and resolution of all 12 local Markdown links. D01 used only the existing documentation and supplied decisions.
- [x] D02 — Confirm V1 contract and implementation bounds. Accepted by user.
  - Use the [V1 contract](DATA_MODEL.md) as written. Preserve unknown and ambiguous values, including unattributed salaries. The verification limits above apply per source. Numeric string, file, and array limits remain open for contract implementation.

## Foundation
- [x] F01 — Bootstrap minimal Node/TS/pnpm project (D02). Accepted by user.
  - Verified on Node 22.17.0 with pnpm 10.34.9. Tool versions are pinned in `package.json` and `pnpm-lock.yaml`.
  - `corepack pnpm run typecheck` and `corepack pnpm run lint` passed. `corepack pnpm test` passed one offline test covering Git exclusion of raw, normalized, and exported offers.

## Fetch and inspect real offers

The target is full collection from each supported source, with offers saved in `data/offers.db`. Use the same collector with a limit for inspection. For each initial sample, agree on the live page and request caps and collect up to five offers. Inspect the saved files with the user and record which fields are present, missing, or ambiguous. Leave normalization and JobImport export for the later tasks.

- [ ] S00 — SOLID.Jobs first. Traverse every available division and page of the public offers API. Use a bounded run for the first manual inspection. Inspect the IDs, descriptions, locations, and salary entries in the list records. Proposed first live check: up to five offers in one request.
  - Implemented `collect` for a selected division, with filters, sequential pagination, deduplication, and optional offer and request caps. Typecheck and lint passed.
  - The approved one-request inspection returned five `IT` / `Developer` offers, saved locally in `data/offers.db`. Each had an HTML description and a primary salary object. `secondarySalary` was absent from all five. This sample did not exercise another page or division.
- [ ] P01 — The Protocol second. Check for an authorized listing route. If available, use it to discover offers and save the permitted list and detail JSON for inspection. If listing access remains blocked, record the blocker and proceed to Just Join IT after review.
  - Added Playwright-based SSR extraction for accessible pages, listing pagination, and SQLite delta checking. The payload layout and offer schema still need confirmation from authorized listing and detail samples. Live verification is pending.
  - Installed Playwright 1.65.1 with the frozen lockfile. Typecheck, lint, and a collector import check passed on Node 22.17.0. An in-memory SQLite inspection confirmed migration of an existing row, deactivation, and reactivation using synthetic records. A separately approved live run is pending.
  - The approved five-offer inspection blocked at the initial listing probe. The sandboxed attempt returned `ERR_NETWORK_ACCESS_DENIED`; with network permission, the one-request probe ended with `ERR_BLOCKED_BY_CLIENT`. No provider HTTP status or payload was captured, no detail requests were made, and no offers were saved.
- [ ] J00 — Just Join IT third. Discover offer links from a list page and save the list and detail JSON-LD locally. Inspect the original JobPosting fields, including descriptions and compensation.
  - Implemented the Playwright JSON-LD scraper, source schemas, paginated collector, and SQLite delta checks from the supplied examples. Missing or repeated listings stop discovery. Only an uncapped, unfiltered run that reaches an explicit empty listing and has no detail failures can mark offers inactive.
  - Typecheck and lint passed on Node 22.17.0 using the installed binaries. Review: pending a separately approved bounded live run to verify provider payloads, pagination, and persistence.
  - Added the [browser preview](../justjoin-test.ts) for one listing and up to five detail navigations, with local JSON output. Typecheck, lint, and the offline `--help` check passed. The live preview is pending approval.

## Contract and collection tools

- [ ] C01 — Implement JobOffer Zod schema (F01). Review the schema against the documented invariants. Review: pending.
- [ ] C02 — Implement JobImport schema and generated versioned JSON Schema (C01). Cross-field checks, example and schema consistency review. Review: pending.
- [ ] F02 — Wire the CLI through `src/index.ts` and implement local SQLite storage in `src/storage/`. Review: pending.
  - Implemented the SQLite connection lifecycle. Typecheck and lint passed. Manual checks on Node 22.17.0 confirmed parent directory creation, WAL for a temporary database, foreign keys, the 5-second busy timeout, connection reuse, repeated close, reopening, and `:memory:` isolation.
  - The earlier storage version created one offers table per source. Manual checks confirmed source isolation, updates, failed-batch rollback, and preservation of a saved inspection row.
  - Wired the CLI to the unified offers repository. Typecheck and lint passed. Offline inspection verified a retried SOLID.Jobs request, per-offer validation, batch persistence through a later listing failure, and reconciliation with both known and newly fetched IDs. Live verification is pending.
- [ ] F03 — HTTP helper and collection loop (F02). Sequential pacing, limits, timeout, and stop conditions. Review: pending.

## Normalize and verify each collector
- [ ] S01 — SOLID DTO and normalizer (C01). Observed fields mapped, uncertainty preserved. Review: pending.
  - Added the raw SOLID.Jobs offer and salary schemas and inferred DTOs. All five saved offers passed offline validation. Typecheck and lint passed.
- [ ] S02 — SOLID list pagination and export (S01,F03). Export collected pages as a validated package with a quality report. Review: pending.
- [ ] S03 — SOLID bounded live verification (S02, confirmed access and separate run approval). Actual raw/normalized sample pairs, report and user review. Review: pending.
- [ ] P02 — Protocol DTO/normalizer and collection (P01,C01,F03). Traverse all pages on confirmed authorized endpoints. Review: pending.
  - Wired listing rows and pagination from the supplied `/praca` data and removed the layout flag. Used the supplied standalone detail sample to map contract salary bounds, currency, period, and tax basis. The unified schema records net plus VAT as `NET`. Live pagination verification is pending.
  - The supplied hourly salary normalized offline. Added a fallback for the observed monthly and hourly unit IDs and diagnostics for unsupported or conflicting values. Typecheck and lint passed.
- [ ] P03 — Protocol bounded live verification (P02). Report real samples and gaps. Review: pending.
- [ ] J01 — JJIT JSON-LD extraction and normalizer (C01). Map list/detail data and preserve ambiguous compensation. Review: pending.
- [ ] J02 — JJIT pagination/detail collection (J01,F03). Deduplication, verified termination and partial errors. Review: pending.
- [ ] J03 — JJIT bounded live verification (J02, confirmed access and separate run approval). Confirm pagination and real normalized samples. If permission unavailable mark blocked. Review: pending.

## Handoff
- [ ] H01 — Offline normalization and quality report (S02; other implemented sources). No HTTP, valid exports, failures visible. Review: pending.
- [ ] H02 — Review actual data and contract gaps (S03,H01; J03/P03 if available). User approves any schema changes; no silent breaking changes. Review: pending.
- [ ] H03 — Contract handoff (H02). Versioned JSON Schema, synthetic example, field coverage report, limitations and mock-design guidance for separate matcher repo. No 40-offer dataset here. Review: pending.
- [ ] H04 — README and CI (H03). Actual commands, verification steps, permission limitations, reproducible offline workflow. Review: pending.

Blocked sources do not prevent other independent tasks. At least one authorized real end-to-end source is needed to claim collector feasibility. No production service, cache, checkpoint/resume or AI work in this backlog.
