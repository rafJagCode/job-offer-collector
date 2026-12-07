# Verification during scaffolding

Skip writing and running automated tests for now. The existing Vitest setup and bootstrap test remain available for a later phase.

For implementation changes, run `corepack pnpm run typecheck` and `corepack pnpm run lint`. For documentation and folder changes, verify the referenced paths. Record the checks actually performed under the relevant task.

Once a collector and SQLite storage are implemented, verify them with a separately approved live run. The proposed budgets are up to five unique offers per source for initial inspection and up to 50 during collector verification. Agree the page and request caps before each run. Compare a few source records with the stored offers, record missing or ambiguous fields, and keep real data out of Git. [Collection behavior](COLLECTORS.md)
