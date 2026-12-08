# Architecture

The project is a standalone TypeScript CLI. The committed source tree is a scaffold. The following responsibilities describe the intended implementation.

| Path | Responsibility |
| --- | --- |
| `src/index.ts` | CLI entry point. Select a source and an optional offer limit. |
| `src/collectors/{solidjobs,theprotocol,justjoin}/` | Discover pages and collect all offers, fetching details where needed. |
| `src/scrapers/{theprotocol,justjoin}/` | Extract listing and detail data from permitted responses. SOLID.Jobs provides list records through its API. |
| `src/schemas/{solidjobs,theprotocol,justjoin}/` | Validate external data with source-specific Zod schemas. |
| `src/normalizers/{solidjobs,theprotocol,justjoin}/` | Map validated source records to the common offer shape while preserving unknown values. |
| `src/schemas/unified/` | Validate normalized offers against the approved V1 contract. |
| [`src/storage/sqlite.client.ts`](../src/storage/sqlite.client.ts) | SQLite connection setup and lifecycle. |
| [`src/storage/sqlite.migrations.ts`](../src/storage/sqlite.migrations.ts) | Versioned schema migrations. |
| [`src/storage/offer.repository.ts`](../src/storage/offer.repository.ts) | Save batches of offers, update existing offers, and delete specific offers. |
| `data/offers.db` | Local SQLite storage in the Git-ignored `data/` directory. |

The repository stores validated provider payloads in `solidjobs_offers`, `theprotocol_offers`, and `justjoin_offers`. Each table has `external_id` as its primary key, `payload_json` for the provider offer, and `scraped_at` for the fetch timestamp. Collectors supply the provider ID and validate the payload with the source schema before saving. Deletion is explicit.

The planned flow is collection, source validation, and local persistence. Normalization and unified validation prepare a versioned JobImport package per source using the [V1 data model](DATA_MODEL.md). AI Job Matcher remains a separate project.
