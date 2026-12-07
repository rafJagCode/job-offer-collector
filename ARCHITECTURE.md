# Architecture

Standalone local CLI, separate Git repository. Proposed stack: current supported Node.js LTS, pnpm, TypeScript strict, native fetch, Zod, Cheerio for HTML, Vitest, tsx, ESLint and Prettier. Use simple argument parsing initially; Commander only if justified. No Pino or concurrency library required initially: sequential requests and concise console reporting suffice. Pin versions at bootstrap with approval.

```mermaid
flowchart TD
  A[CLI and bounded source config] --> B[Source collector: list pages and details]
  B --> C[Local raw run files]
  C --> D[Source DTO validation and pure normalizer]
  D --> E[JobOffer validation]
  E --> F[JobImport JSON and quality report]
  F -. optional future import .-> G[AI Job Matcher]
  H[Synthetic mocks in matcher repo] --> G
```

Suggested layout (create only when needed):

```
src/cli.ts
src/contracts/{job-offer,job-import}.schema.ts
src/collectors/{solidjobs,justjoinit,theprotocol}/
src/core/{http,collection,storage,report}.ts
contracts/v1/job-import.schema.json
tests/fixtures/
data/runs/<run-id>/<source>/{raw,normalized,export,report}/
docs/
```

Source collectors discover listing pages and detail references; SOLID can use complete list records directly. Normalizers are pure functions over validated source DTOs. Orchestrator handles limits, sequential requests, deduplication within a run, errors and export. Offline normalization reads a specified run without HTTP. Raw storage is local, permission-dependent and excludes headers, cookies, tokens and irrelevant page scripts. Retain only needed data; gitignore all data/. Use safe generated filenames, not unsanitized URLs or IDs. Write final export atomically via temporary file and rename. No cross-run synchronization or cache.

Contract ownership: collector owns Zod definitions and generated JSON Schema. Export a versioned schema and synthetic example for the separate matcher repository. Matcher can copy the released schema and verify its own validator against shared examples. No third package or runtime coupling. JSON Schema cannot encode every Zod refinement; document and test cross-field invariants separately. Breaking changes require a new version and user approval.
