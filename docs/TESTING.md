# Testing and acceptance

Automated tests use Vitest, synthetic fixtures, and mocked HTTP. Keep permitted raw and normalized offers local under `data/` and out of Git, including real exports. Minimal synthetic source fixtures should match observed shapes; label unknown variants as synthetic. Do not build matcher demo mocks here.

Unit: Zod contract and invariants, salary ranges, null/empty handling, HTML to text, JSON-LD extraction, source mappings, unknown enum values, date conversion, deduplication. Include ambiguous JJIT salary/contract, SOLID conflicting prose, Protocol JSON-encoded sections if confirmed.

Integration: mocked paginated responses, detail fetch, repeated pages, limits, timeout, 429/401/403, malformed records, partial exports, offline normalization with zero HTTP, output schema and safe filenames. Check no credentials in logs or exported metadata. Verify generated JSON Schema and examples against Zod plus documented refinements.

The proposed live verification budget is up to **5 unique offers per source** for the initial structure check, then up to **50 unique offers per source** during collector verification. Each live run requires confirmed permitted access and separate user approval of the scope, including page and HTTP request caps. Inspect a few raw/normalized pairs and record actual counts, gaps, and errors. Follow the pacing, timeout, and stop rules in [COLLECTORS.md](COLLECTORS.md).

Done: at least one authorized end-to-end source with automatic multi-offer collection and validated export; attempt second source if authorized, document blocked sources explicitly. User reviews real normalized data and decides whether contract revisions are necessary. Matcher development on synthetic mocks does not depend on every source being available. CI runs typecheck, lint, tests and contract generation consistency checks.
