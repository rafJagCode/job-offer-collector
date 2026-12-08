# Architecture

The project is a standalone TypeScript CLI. The committed source tree is a scaffold. The following responsibilities describe the intended implementation.

| Path | Responsibility |
| --- | --- |
| `src/index.ts` | CLI entry point. Select a source and an optional offer limit. |
| `src/collectors/{solidjobs,theprotocol,justjoin}/` | Discover pages and collect all offers, fetching details where needed. |
| `src/playwright/` | Manage a Chrome session and extract server-rendered HTML or JSON from accessible pages. |
| `src/scrapers/{theprotocol,justjoin}/` | Extract listing and detail data from permitted responses. SOLID.Jobs provides list records through its API. |
| `src/schemas/{solidjobs,theprotocol,justjoin}/` | Validate external data with source-specific Zod schemas. |
| `src/normalizers/{solidjobs,theprotocol,justjoin}/` | Map validated source records to the common offer shape while preserving unknown values. |
| `src/schemas/unified/` | Validate normalized offers against the approved V1 contract. |
| [`src/storage/sqlite.client.ts`](../src/storage/sqlite.client.ts) | SQLite connection setup and lifecycle. |
| [`src/storage/sqlite.migrations.ts`](../src/storage/sqlite.migrations.ts) | Versioned schema migrations. |
| [`src/storage/offers/offer.repository.ts`](../src/storage/offers/offer.repository.ts) | Save batches, query active The Protocol offers, and reconcile missing offers after a complete run. |
| `data/offers.db` | Local SQLite storage in the Git-ignored `data/` directory. |

The repository stores validated provider payloads in `solidjobs_offers`, `theprotocol_offers`, and `justjoin_offers`. Each table has `external_id` as its primary key, `payload_json` for the provider offer, and `scraped_at` for the fetch timestamp. Collectors supply the provider ID and validate the payload with the source schema before saving. Deletion is explicit.

The Protocol also tracks `is_active`. The collector skips details for active IDs and updates missing offers only after a complete unfiltered run. The caller supplies verified Next.js payload paths and a detail schema. A listing URL may contain verified filters, and `limit` counts unique discovered IDs, including active offers that are skipped during enrichment. The collector returns the newly fetched, validated records.

The planned flow is collection, source validation, and local persistence. Normalization and unified validation prepare a versioned JobImport package per source using the [V1 data model](DATA_MODEL.md). AI Job Matcher remains a separate project.
