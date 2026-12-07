# Collection behavior

Proposed CLI: `pnpm collect <source> --limit 20` and `pnpm normalize <source> --run <run-id>`. Start with one source per invocation. No collect-all command required. Limit counts unique discovered offers, not requests; also enforce explicit page/request budget, timeout and conservative sequential pacing. Default small limit 20 is a proposal to approve before live tests. Source-specific filters only after verification; record effective filters and limits. Do not crawl all categories by default.

1. Check authorized access and configuration; refuse unapproved source.
2. Discover pages until requested limit, verified end or budget. Deduplicate IDs/URLs; stop and report repeated pages or no progress. SOLID uses list records; JJIT and authorized Protocol fetch details automatically.
3. Save permitted raw payloads locally with run metadata, not request credentials. Validate source DTOs and normalize each record. Report failures without fabricating records. Continue independent record failures within budget; stop on access denial/challenge. For 429 honor Retry-After and stop if outside budget; bounded retry for transient network/5xx only. No retry loop for 401/403.
4. Export valid JobImport and separate quality report. Partial results explicitly marked; no silent truncation. Offline normalize reuses saved data without network. No automatic resume or persistent cache.

Quality report: counts of pages, requests, discovered unique IDs, successful details, normalized/exported, failures, duplicate IDs, missing structured fields, full/partial/missing descriptions, unmapped enum values and salary ambiguity. Include sample normalized records locally, never credentials. Distinguish intentional limit from failure. Compare actual source records to normalized fields manually for a small representative sample.

Exit behavior proposal: 0 complete, nonzero partial/failed; document exact codes during implementation. Do not overwrite prior runs. No background work or scheduler.
