# Collection behavior

The proposed CLI accepts one source per invocation, for example `pnpm collect <source> --limit 5` or `pnpm normalize <source> --run <run-id>`. The offer limit counts unique offers. Agree separate page and total HTTP request caps for each live run, including detail fetches and retries. Send requests sequentially by default with conservative pacing and a finite timeout per request. Use only verified filters and record the effective filters and limits. Do not crawl all categories by default.

1. Check authorized access and configuration; refuse unapproved source.
2. Discover pages until requested limit, verified end or budget. Deduplicate IDs/URLs; stop and report repeated pages or no progress. SOLID uses list records; JJIT and authorized Protocol fetch details automatically.
3. Keep permitted raw payloads and normalized records locally. Exclude credentials from run metadata. Validate source DTOs, normalize each record, and report failures. Independent record failures can be handled within budget. Stop the run on access restrictions (401, 403, or a challenge) or rate limits (429). Respect any Retry-After before a later approved run. Only transient network or 5xx failures qualify for bounded retries.
4. Export valid JobImport and separate quality report. Partial results explicitly marked; no silent truncation. Offline normalize reuses saved data without network. No automatic resume or persistent cache.

Quality report: counts of pages, requests, discovered unique IDs, successful details, normalized/exported, failures, duplicate IDs, missing structured fields, full/partial/missing descriptions, unmapped enum values and salary ambiguity. Include sample normalized records locally, never credentials. Distinguish intentional limit from failure. Compare actual source records to normalized fields manually for a small representative sample.

Exit behavior proposal: 0 complete, nonzero partial/failed; document exact codes during implementation. Do not overwrite prior runs. No background work or scheduler.
