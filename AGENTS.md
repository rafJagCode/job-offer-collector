# Agent instructions

- Read README.md, docs/TODO.md and relevant docs before changing code. Inspect git status and preserve user changes.
- Work on exactly one explicitly approved task. If none is specified, propose the next unblocked task and wait. Do not initialize the project during discovery.
- Before implementation summarize objective, files, tests and unresolved decisions. Keep changes small and coherent. Do not install dependencies without approval.
- Use English for code, CLI and documentation. TypeScript strict; no explicit any, unsafe casts or suppression. Parse external data as unknown with Zod; keep source DTOs separate from normalized contracts.
- Do not invent provider fields, endpoint behavior, permissions or test results. Label hypotheses and synthetic fixtures. Stop on schema drift and report it.
- Do not bypass Cloudflare, authentication, rate limits or other access controls. Do not replay browser credentials. Only use authorized collection methods. Stop on 401/403/challenge; respect Retry-After and source terms. Never log cookies, tokens, authorization headers or full sensitive responses.
- No real network calls in automated tests. Live smoke tests need explicit approval and a bounded request budget. Do not publish real listings or raw data without permission.
- Store collected offers locally in SQLite at `data/offers.db`. Keep AI, a frontend, scheduling, and checkpoint/resume outside the collector. No dependency on AI Job Matcher. Do not generate its 40 mocks in this repo.
- Skip writing and running automated tests for now. Use typecheck and lint for code changes. Report actual results, files changed, blockers and next task. Mark Review: ready only when acceptance evidence exists. Only check off a task after explicit human acceptance. Do not commit, push or deploy without approval.
