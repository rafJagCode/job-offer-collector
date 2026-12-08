# Collection behavior

The CLI traverses listing pages sequentially. Use `--limit=5` for a small inspection run, where the limit counts unique offer IDs, including already-active browser offers. Agree a bounded scope before each live run. Use `--max-requests` to cap HTTP attempts for SOLID.Jobs or top-level navigation attempts for each browser source, including retries.

1. Check authorized access and configuration; refuse unapproved source.
2. Discover pages until requested limit, verified end or budget. Deduplicate IDs/URLs; stop and report repeated pages or no progress. SOLID uses list records; JJIT and authorized Protocol fetch details automatically.
3. Validate source records individually, normalize the usable offers, and commit batches to `data/offers.db`. Retry recoverable listing failures and transient requests up to three attempts with backoff and jitter. Respect `Retry-After` or stop when the requested delay exceeds the retry window. Access denials and active challenges stop that source.
4. Reconcile browser sources only after an uncapped, unfiltered run reaches its listing end without errors. Pass all discovered IDs, including those already active at startup. Use the per-source summary to identify partial runs. JobImport export and a separate quality report are planned.

Quality report: counts of pages, requests, discovered unique IDs, successful details, normalized/exported, failures, duplicate IDs, missing structured fields, full/partial/missing descriptions, unmapped enum values and salary ambiguity. Include sample normalized records locally, never credentials. Distinguish intentional limit from failure. Compare actual source records to normalized fields manually for a small representative sample.

Exit behavior proposal: 0 complete, nonzero partial/failed; document exact codes during implementation. Do not overwrite prior runs. No background work or scheduler.
