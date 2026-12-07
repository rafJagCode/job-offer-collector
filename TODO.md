# Implementation checklist

Next task awaiting approval: C01. Each task is one reviewable change. Record evidence, commands/results and blockers below each task. Check off tasks only after user acceptance. Do not advance automatically.

## Discovery
- [x] D01 — Review source access/terms and proposed live test scope. Accepted by user.
  - [Source evidence and permission status](DATA_SOURCES.md) records the implementation order and the user's permission assumption for personal collection and use. Each live run still needs separate scope approval.
  - [Verification budgets](TESTING.md) and [collection behavior](COLLECTORS.md) cover the proposed 5- and 50-offer stages, per-run request caps, pacing, timeouts, stop rules, and local data handling.
  - Offline checks passed: `git diff --check` and resolution of all 12 local Markdown links. D01 used only the existing documentation and supplied decisions.
- [x] D02 — Confirm V1 contract and implementation bounds. Accepted by user.
  - Use the [V1 contract](DATA_MODEL.md) as written. Preserve unknown and ambiguous values, including unattributed salaries. The verification limits above apply per source. Numeric string, file, and array limits remain open for contract implementation.

## Foundation and contract
- [x] F01 — Bootstrap minimal Node/TS/pnpm project (D02). Accepted by user.
  - Verified on Node 22.17.0 with pnpm 10.34.9. Tool versions are pinned in `package.json` and `pnpm-lock.yaml`.
  - `corepack pnpm run typecheck` and `corepack pnpm run lint` passed. `corepack pnpm test` passed one offline test covering Git exclusion of raw, normalized, and exported offers.
- [ ] C01 — Implement JobOffer Zod schema (F01). Invariants and synthetic unit cases pass. Review: pending.
- [ ] C02 — Implement JobImport schema and generated versioned JSON Schema (C01). Cross-field checks, example and schema consistency tests. Review: pending.
- [ ] F02 — Minimal CLI and local run storage (C02). Safe paths, bounded config, offline command skeleton, no network. Review: pending.
- [ ] F03 — HTTP helper and collection loop (F02). Sequential pacing, limits, timeout, stop conditions, mocked tests. Review: pending.

## Sources
- [ ] S01 — SOLID DTO and normalizer (C01). Observed fields mapped, uncertainty preserved, synthetic tests. Review: pending.
- [ ] S02 — SOLID list pagination and export (S01,F03). Mocked end-to-end multiple pages, validated package and report. Review: pending.
- [ ] S03 — SOLID bounded live verification (S02, confirmed access and separate run approval). Actual raw/normalized sample pairs, report and user review. Review: pending.
- [ ] J01 — JJIT JSON-LD extraction and normalizer (C01). Synthetic list/detail fixtures, ambiguous compensation handling. Review: pending.
- [ ] J02 — JJIT pagination/detail collection (J01,F03). Mocked end-to-end, dedup, termination and partial errors. Review: pending.
- [ ] J03 — JJIT bounded live verification (J02, confirmed access and separate run approval). Confirm pagination and real normalized samples. If permission unavailable mark blocked. Review: pending.
- [ ] P01 — Protocol authorized listing feasibility and direct detail shape (D01). No access-control bypass; document permission and actual response. If blocked defer P02/P03. Review: pending.
- [ ] P02 — Protocol DTO/normalizer and collection (P01,C01,F03). Only confirmed authorized endpoints, mocked tests. Review: pending.
- [ ] P03 — Protocol bounded live verification (P02). Report real samples and gaps. Review: pending.

## Handoff
- [ ] H01 — Offline normalization and quality report (S02; other implemented sources). No HTTP, valid exports, failures visible. Review: pending.
- [ ] H02 — Review actual data and contract gaps (S03,H01; J03/P03 if available). User approves any schema changes; no silent breaking changes. Review: pending.
- [ ] H03 — Contract handoff (H02). Versioned JSON Schema, synthetic example, field coverage report, limitations and mock-design guidance for separate matcher repo. No 40-offer dataset here. Review: pending.
- [ ] H04 — README and CI (H03). Actual commands, tests, permission limitations, reproducible offline workflow. Review: pending.

Blocked sources do not prevent other independent tasks. At least one authorized real end-to-end source is needed to claim collector feasibility. No production service, cache, checkpoint/resume or AI work in this backlog.
