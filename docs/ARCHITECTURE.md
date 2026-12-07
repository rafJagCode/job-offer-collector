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
| `src/storage/db/` | SQLite connection and migrations. |
| `src/storage/offers/` | Repository for reading and writing offers. |
| `data/offers.db` | Local SQLite storage. The placeholder is empty and Git ignores the data directory. |

Each layer has an `index.ts`. Source-specific types sit beside their implementations in `*.types.ts` files.

The planned flow is collection, source validation, normalization, unified validation, and local persistence. A later export produces a versioned JobImport package per source. SQLite table design and migrations are pending. Offer identity and the export format follow the [V1 data model](DATA_MODEL.md). AI Job Matcher remains a separate project.
