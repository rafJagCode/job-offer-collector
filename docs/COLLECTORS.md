# Collection behavior

Each planned collector traverses all available offers for one source. Use `--limit 5` on the same collector for a small inspection run. The offer limit counts unique offers. Agree separate page and total HTTP request caps for each live run, including detail fetches and retries. Send requests sequentially by default with conservative pacing and a finite timeout per request. Use only verified filters and record the effective filters and limits. A full run covers all accessible categories.

1. Check authorized access and configuration; refuse unapproved source.
2. Discover pages until requested limit, verified end or budget. Deduplicate IDs/URLs; stop and report repeated pages or no progress. SOLID uses list records; JJIT and authorized Protocol fetch details automatically.
3. Save offers locally through the SQLite repository at `data/offers.db`. Retain permitted raw data for inspection. Exclude credentials from run metadata. Validate source DTOs, normalize each record, and report failures. Independent record failures can be handled within budget. Stop the run on access restrictions (401, 403, or a challenge) or rate limits (429). Respect any Retry-After before a later approved run. Only transient network or 5xx failures qualify for bounded retries.
4. Export valid JobImport and separate quality report. Partial results explicitly marked; no silent truncation. Offline normalize reuses saved data without network. No automatic resume or persistent cache.

Quality report: counts of pages, requests, discovered unique IDs, successful details, normalized/exported, failures, duplicate IDs, missing structured fields, full/partial/missing descriptions, unmapped enum values and salary ambiguity. Include sample normalized records locally, never credentials. Distinguish intentional limit from failure. Compare actual source records to normalized fields manually for a small representative sample.

Exit behavior proposal: 0 complete, nonzero partial/failed; document exact codes during implementation. Do not overwrite prior runs. No background work or scheduler.
