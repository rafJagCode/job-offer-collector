# Project specification — job-offer-collector

## Purpose

`job-offer-collector` is a standalone TypeScript CLI that collects job offers from supported Polish job boards, normalizes them into a unified offer model, and persists them to the `public.offers` table in Supabase.

The collected offers are consumed directly by a separate application, **AI Job Matcher**, which reads active offers (`is_active = true`) from the same Supabase database.

## Supported sources & collection mechanics

1. **SOLID.Jobs (`solidjobs`)** — Public HTTP JSON API traversed sequentially across divisions and pages. Offers contain descriptions and structured metadata directly in list responses.
2. **Just Join IT (`justjoin`)** — Playwright scraper extracting listing `CollectionPage` JSON-LD and detail `JobPosting` JSON-LD. Can run headless.
3. **The Protocol (`theprotocol`)** — Playwright SSR scraper reading `__NEXT_DATA__` from `/praca` listing pages and individual offer detail pages. **Must run in non-headless mode (`headless: false`).**

Operational safeguards to maintain across all sources:

- Bounded runs via `--limit` (unique discovered offer IDs) and `--max-requests` (HTTP attempts or top-level browser navigations, including retries).
- Sequential pacing, timeouts, and retries with backoff/jitter for transient failures (network errors, timeouts, 429, 5xx).
- **No challenge-abort heuristics:** do not stop or abort sources on Cloudflare/challenge detection flags.
- Graceful shutdown on `SIGINT` and `SIGTERM`.

## Target database & persistence (`public.offers` on Supabase)

Persistence targets **Supabase directly via `@supabase/supabase-js`**, replacing local SQLite (`data/offers.db` and legacy raw tables). Only normalized offers are stored; raw payloads are discarded after in-memory validation and normalization.

Fixed `public.offers` table contract (must not be altered):

- **Identity & keys:** `id` (generated bigint identity PK), `external_id` (text, not null), `source` (text, not null), unique constraint on `(source, external_id)`.
- **Core scalars:** `url` (text, not null), `title` (text, not null), `company` (text, not null), `company_logo_url` (text, nullable), `description` (text, not null, default empty string), `work_mode` (text, not null).
- **JSONB collections:** `locations`, `categories`, `experience_levels`, `employment_types`, `salaries`, `skills`, `languages`, `benefits` (all `JSONB`, not null, default empty JSON array).
- **Salary fallback fields:** `salary_monthly_min` (double precision, nullable), `salary_monthly_max` (double precision, nullable), `salary_currency` (text, nullable).
- **Lifecycle & timestamps:** `is_active` (boolean, not null, default `true`), `published_at` (timestamptz, nullable), `expires_at` (timestamptz, nullable), `updated_at` (timestamptz, nullable), `scraped_at` (timestamptz, not null), `db_created_at` (timestamptz, not null), `db_updated_at` (timestamptz, not null).
- **Indexes:** `(source, is_active)`, `(work_mode)`, `(salary_monthly_max)`, `(scraped_at)`.

Supabase implementation rules:

- Pass native JS arrays/objects to `JSONB` columns (never `JSON.stringify()`).
- Pass native boolean `true`/`false` for `is_active` (never `0`/`1`).
- Normalize empty `company_logo_url` strings (`""`) to `null` so downstream validation in `AI Job Matcher` does not reject rows.
- Upsert records using conflict target `(source, external_id)`.
- Never delete expired or missing offers; instead, mark offers missing after a complete, unfiltered, uncapped run without errors as `is_active = false` (in bounded batches).

## Normalization rules (aligned with AI Job Matcher)

`AI Job Matcher` is designed to work with faithful source values and explicit uncertainty. Normalizers must never guess or overwrite missing facts:

1. **Salaries & monthly fallback:**
   - Record every salary variant faithfully in `salaries` with its own `employmentType`, `period`, and `taxType`.
   - Never perform FX currency conversions or `NET` ↔ `GROSS` conversions in the collector. `AI Job Matcher` reads the full `salaries` array first and performs conversions dynamically.
   - `salary_monthly_min`, `salary_monthly_max`, and `salary_currency` serve only as a fallback (using simple period scaling without currency/tax conversion, or `null` when absent).
   - When an offer has no salary, store `salaries: []` and `null` for `salaryMonthlyMin`, `salaryMonthlyMax`, and `salaryCurrency` — **never `0`**.
2. **Tax basis (`NET` / `GROSS` / `UNKNOWN`):**
   - Set `NET` or `GROSS` only when the job board explicitly states it in the offer payload.
   - Do not infer tax basis from contract type alone (e.g. do not assume SOLID.Jobs `B2B` is `NET` or `UoP` is `GROSS`; keep `UNKNOWN` unless explicitly provided).
3. **Multiple contracts:**
   - Include all contract types in `employmentTypes` and each corresponding salary entry in `salaries`.
   - Do not infer an employment contract solely from a work schedule flag (e.g. `FULL_TIME` alone is not proof of `EMPLOYMENT`).
4. **Skills (`required` / `nice_to_have` / `unknown`):**
   - Use `required` or `nice_to_have` only where the portal explicitly distinguishes mandatory vs optional skills.
   - Leave `requirement` as `unknown` when the portal only provides skill names or proficiency levels without indicating whether the skill is mandatory.

## Planned cleanup & migration roadmap

1. **Codebase cleanup:** Remove `legacy-offer.repository.ts`, raw table migrations, obsolete dev scripts (`solidjobs-test.ts`, `justjoin-test.ts`, `theprotocol-test.ts`), and all challenge-abort heuristics; ensure `headless: false` is enforced only for `theprotocol`.
2. **Supabase storage migration:** Implement a Supabase repository using `@supabase/supabase-js` against `public.offers` (with an optional dry-run mode for safe CLI testing) and remove local SQLite storage.
3. **Normalizer audit & alignment:** Update `solidjobs`, `justjoin`, and `theprotocol` normalizers to strictly follow the `AI Job Matcher` normalization rules above.
4. **Documentation & tests:** Update `README.md` with final Supabase setup/usage and introduce offline Vitest unit tests for normalizers and storage mapping.
