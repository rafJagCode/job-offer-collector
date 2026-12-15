# Agent instructions

## Workflow & scope

- Read `AGENTS.md`, `PROJECT.md`, and `README.md` before changing any code. Inspect `git status` and preserve user changes.
- Work on one small, explicitly approved task at a time. If no task is specified, propose the next logical task and wait for confirmation.
- Before editing code, summarize the objective, files to modify, verification steps, and any open decisions.
- Do not install dependencies, commit, push, or deploy without explicit user approval.

## Language & TypeScript rules

- Use English for all code, CLI messages, and documentation.
- Keep TypeScript strict: no explicit `any`, no unsafe type assertions, and no `@ts-expect-error` or lint/type suppression comments.
- Parse all external provider payloads as `unknown` using Zod schemas. Keep source-specific DTOs separate from the unified normalized offer contract.

## Architecture & database rules

- The target database schema (`public.offers` on Supabase, shared with `AI Job Matcher`) is fixed and must not be changed without explicit approval.
- Fetch raw offers in memory, validate and normalize them, and persist ONLY normalized offers. Do not reintroduce raw payload tables or legacy raw repositories.
- The target persistence layer is direct Supabase integration via `@supabase/supabase-js` (replacing local SQLite).

## Scraping & network rules

- `theprotocol` requires non-headless browser mode (`headless: false`). Other browser sources (`justjoin`) do not require a visible window.
- Do not add or keep challenge-detection abort mechanisms (do not stop collection runs based on Cloudflare or challenge heuristics).
- Preserve sequential request pacing, `--limit` and `--max-requests` budgets, request timeouts, and transient retry/backoff logic.
- Live scraping runs require explicit user approval and a bounded scope (`--limit` / `--max-requests`). Never publish real listings or raw scraped payloads.

## Verification & honesty

- Cleanup roadmap Tasks 2–5 are complete. Verify changes with `corepack pnpm run typecheck`, `corepack pnpm run lint`, and `corepack pnpm test`.
- Vitest tests run entirely offline. Use synthetic fixtures and mock HTTP, Playwright, and Supabase access.
- Never invent provider fields, endpoint behavior, permissions, or command outputs. Report actual changed files, check results, blockers, and the proposed next step.
