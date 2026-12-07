# Testing and acceptance

Vitest with synthetic fixtures and mocked HTTP; no live network in CI. Raw real samples stay in ignored data/ unless explicit permission permits publication. Minimal synthetic source fixtures should match observed shapes; label unknown variants as synthetic. Do not build matcher demo mocks here.

Unit: Zod contract and invariants, salary ranges, null/empty handling, HTML to text, JSON-LD extraction, source mappings, unknown enum values, date conversion, deduplication. Include ambiguous JJIT salary/contract, SOLID conflicting prose, Protocol JSON-encoded sections if confirmed.

Integration: mocked paginated responses, detail fetch, repeated pages, limits, timeout, 429/401/403, malformed records, partial exports, offline normalization with zero HTTP, output schema and safe filenames. Check no credentials in logs or exported metadata. Verify generated JSON Schema and examples against Zod plus documented refinements.

Live verification only after source permission and user approval of bounded scope. Start with small batch (proposed 5–20), inspect several raw/normalized pairs, record actual counts, gaps, errors and request budget. Increase only if needed and approved; hundreds of records not required. No fabricated successful tests.

Done: at least one authorized end-to-end source with automatic multi-offer collection and validated export; attempt second source if authorized, document blocked sources explicitly. User reviews real normalized data and decides whether contract revisions are necessary. Matcher development on synthetic mocks does not depend on every source being available. CI runs typecheck, lint, tests and contract generation consistency checks.
