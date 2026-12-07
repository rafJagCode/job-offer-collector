# Implementation checklist

Current task: D01 awaits user acceptance. Each task is one reviewable change. Record evidence, commands/results and blockers below each task. Check off tasks only after user acceptance. Do not advance automatically.

## Discovery
- [ ] D01 — Review source access/terms and proposed live test scope. Review: ready.
  - [Source evidence and permission status](DATA_SOURCES.md) records the implementation order and unresolved permissions. No live run is authorized.
  - [Verification budgets](TESTING.md) and [collection behavior](COLLECTORS.md) cover the proposed 5- and 50-offer stages, per-run request caps, pacing, timeouts, stop rules, and local data handling.
  - Offline checks passed: `git diff --check` and resolution of all 12 local Markdown links. D01 used only the existing documentation and supplied decisions.
- [ ] D02 — Confirm V1 contract and implementation bounds (depends D01 review, not all sources authorized). Record approved limits, handling of ambiguous values and any changes. Review: pending.

## Foundation and contract
- [ ] F01 — Bootstrap minimal Node/TS/pnpm project (D02). Approve versions/dependencies, strict config, gitignore data/, typecheck/lint/test scripts. Review: pending.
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
