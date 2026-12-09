# Tact — engineering knowledge

**Adopted:** 2 December 2026, from MASTER PROMPT v5, Part A. Read this file before changing code. Architecture decisions and known debt live in [`ARCHITECTURE.md`](ARCHITECTURE.md); the current slice and blockers live in [`PLAN.md`](PLAN.md); dated delivery reports live in [`PROGRESS.md`](PROGRESS.md).

## PART A: ENGINEERING OPERATING SYSTEM (copy this whole part into knowledge.md)

### A1. Before writing any code
1. Read knowledge.md, PROGRESS.md, ARCHITECTURE.md and every file you're about to change. Never edit a file you haven't read in this session.
2. Check installed versions in package.json. For any library API you aren't 100% sure of, read its type definitions in node_modules or its official docs BEFORE using it. Never invent function names, options or endpoints.
3. Write a short plan in PLAN.md (goal, files to touch, risks, how you'll verify), then execute it.

### A2. Architecture rules
- **One tool registry, many front doors.** Every capability is defined ONCE in `src/tools/<name>/` with: zod input schema, output schema, handler, plan gate, rate cost, description and examples. A registry auto-exposes it via REST, MCP, OpenAPI, CLI, llms.txt and /docs. Never hand-write the same tool in multiple places. (This is the most important rule in the codebase.)
- Layers: `app/` (routes/UI) → `services/` (business logic) → `db/` (Supabase queries, typed). UI never talks to the DB directly, and route handlers stay thin.
- Strict TypeScript: `strict: true`, no `any`, no `@ts-ignore`. Use generated Supabase types. Validate all external input with zod at the boundary.
- Errors: typed error classes mapped to the standard API error format in one place. Never swallow errors, and never leave an empty catch.
- Files stay under ~300 lines, and functions do one thing. Prefer boring, readable code over clever code.
- Config only in `src/config/` (brand.ts, env.ts, plans.ts). No magic numbers or strings scattered around the codebase.
- Record architecture decisions as short entries in ARCHITECTURE.md (decision, why, alternatives). Update it whenever structure changes, so future sessions don't break it.

### A3. How to work
- **Vertical slices:** build one feature end to end (DB → service → tool → API/MCP → UI → tests) before starting the next. Never leave 5 half-built features.
- **Small diffs:** change the minimum needed. Don't reformat or rename unrelated code.
- **Tests alongside code:** Vitest for logic, Playwright for flows. Every bug fix gets a regression test.
- **Verify, don't assume:** after every meaningful change, run `typecheck`, `lint`, `test` and `build`. A feature is not done until you've run it and seen it work.
- **Honesty rules:**
  - Never delete, skip or weaken a test to make it pass.
  - Never mock the thing under test.
  - Never leave TODO/placeholder/stub code and call it done.
  - Never present fake data as real.
  - If something is incomplete, say so in PROGRESS.md.

### A4. Debugging protocol
1. Reproduce the bug and read the FULL error and stack trace.
2. Form one hypothesis, make the smallest fix, then re-run.
3. After 3 failed attempts on the same issue: stop, log what you tried in PROGRESS.md, step back, re-read the relevant docs and try a different approach. Don't loop.
4. Use your Vercel MCP to read build logs and runtime errors for deployed bugs, and your Supabase MCP to read logs and run advisors for DB issues.

### A5. Definition of Done (every feature)
- [ ] Typecheck, lint, tests and build pass
- [ ] Works via REST, MCP and CLI (if it's a tool), and appears in OpenAPI, llms.txt and docs
- [ ] Plan gating and rate limits enforced server-side
- [ ] Input validated; errors are helpful to both agents and humans
- [ ] Loading, empty and error states in the UI
- [ ] Accessible (keyboard, contrast, labels) and responsive at 375px
- [ ] No secrets in client bundles, and RLS verified

---

## Repo facts a new session needs

These notes do not override Part A. They tell a new session where the rules meet this repository and which deviations are already tracked.

### Stack

- **Next.js 16.4.6** (pinned: OpenNext 1.20.12 for Freebuff Sites breaks on 16.5) App Router, Node runtime except the Edge `src/middleware.ts` dashboard guard, React 19.3, TypeScript 5.9 strict, Zod 4.6.
- **Postgres (Neon)** in production with email + password sign-in; **Supabase** (Postgres + email OTP) is a supported alternative; a JSON store under `.data/` locally.
- **Stripe** (optional, checkout/webhooks/portal), **Anthropic** (optional, `optimize_copy`), MCP SDK 1.32.
- **Node 24.x**, pinned in `.nvmrc` and `engines`; Vitest 2.1, Playwright 1.65, PGlite 0.6 for migration checks.

### Commands

| Command | Proves |
| --- | --- |
| `npm run typecheck` | `tsc --noEmit` over app, tests and `.mts` declarations |
| `npm test` | Vitest unit + integration suite |
| `npm run build` | production Next build (set `NEXT_PUBLIC_APP_URL` first for real canonicals) |
| `npm run db:verify` | every migration against PostgreSQL (PGlite) + RLS, lock RPC, privileges, constraints |
| `npm run ads:check` | the campaign plan's budgets, landing pages, copy limits and ad policy |
| `npm run ads:export` | Google Ads Editor CSVs, Reddit worksheet, UTM links and the human brief in `ads/out/` |
| `npm run ads:decide -- --metrics <csv>` | spend vs attributed signups/paid accounts, with pause/hold/scale inside the guardrails |
| `TEST_DATABASE_URL=... npm run quota:race` | opt-in two-session PostgreSQL quota race; exits 2 if unset |
| `TEST_DATABASE_URL=... POSTGREST_BIN=... npm run quota:http` | opt-in real `SupabaseStore` HTTP quota proof; exits 2 if unset |
| `npm run launch:check -- --env-file …` | production values are complete and safe before a build |
| `npm run launch:check -- --url https://…` | the deployed origin serves health, canonical, headers, SEO files, catalogue, OpenAPI, llms.txt, auth gates and 404 |
| `npm run live` | the private access-code preview: tunnel, origin rewrite, rebuild, serve, health contract, deployed-origin gate, usability smoke, then supervision |
| `npm run live:smoke` | access-code sign-in, dashboard, key, REST and MCP against the current preview origin |
| `npm run test:e2e`, `npm run audit:a11y` | funnel flows and axe (need a production build on port 3101) |

`npm run lint` uses ESLint 9 flat config with Next's core-web-vitals and TypeScript rules; it passes with zero problems. The committed `.github/workflows/ci.yml` runs typecheck, lint, tests, build and `db:verify`; the Playwright flow is run locally. `ARCHITECTURE.md` keeps the remaining gaps current.

### Layout

- `src/app/` — routes, server components, route handlers.
- `src/lib/tools/index.ts` — the **single tool registry** (`TOOL_NAMES`, `TOOLS`, `TOOL_LIST`, schemas, cache TTL, engine, examples, plan gate, rate cost, annotations, handler).
- `src/lib/openapi.ts`, `src/lib/llms.ts`, `bin/tact.mjs` — generated front doors over the registry.
- `src/lib/tools/execute.ts` — validate → cache → reserve quota → run → validate output → cache → complete.
- `src/lib/store/` — `Store` interface plus Supabase and local adapters (the database layer).
- `src/lib/api/` — envelope, bearer auth, same-origin checks, error mapping.
- `src/lib/db/` — schema contract manifest, typed accessors and the one `.mjs` validator shared by health and `db:verify`.
- `src/lib/billing/`, `src/lib/auth/`, `src/lib/analytics/` — domain services.
- `src/lib/acquisition.ts` — first-touch UTM/referrer parsing, sanitisation and the `tact_acq` cookie.
- `src/lib/ads/` — campaign plan, budget/policy validation, platform exports and the metrics decision engine; `ads/` holds the operator brief, attribution SQL, sample metrics and generated import kit.
- `src/lib/env.ts`, `src/lib/plans.ts` — configuration and plan limits; `src/lib/tool-plans.ts` derives registry-backed gates so `plans.ts` stays pure.
- `supabase/migrations/` — 0001–0010, applied in order; `scripts/verify-migrations.mjs` proves them.
- `scripts/preflight*.mjs` — the launch gate, split into env audit, origin audit, CLI and shared helpers; `preflight.mjs` is the stable facade.
- `scripts/live-preview.mjs` + `preview-processes.mjs` + `preview-smoke.mjs` — `npm run live`: the supervised public preview (owned children, env origin rewrite, build, serve, health contract, deployed-origin gate, smoke).

### Infrastructure reality (7 December 2026)

Vercel and Supabase integrations are connected. Tact is deployed at https://tact-clujkeebs-projects.vercel.app on Neon Postgres with password sign-in; deployment `dpl_4LydtrcrAAaAoWoR4766ASejRz4p` (7 December 2026) applied all ten migrations, `/api/health` is ok and the launch gate passes 14/14. Stripe and Anthropic are not configured, and no `VERCEL_TOKEN` is present in the shell, so the clean deploy path is still `npm run deploy:prod` with a token (or a normal git deploy). Never claim a deployment, migration, price or webhook was created without a receipt from the provider.

### Current deviations from A2

They are recorded as ADRs in `ARCHITECTURE.md`, not silently accepted:

- The registry lives at `src/lib/tools/` (one definition per tool; the directory rule is deferred to avoid a rename-only diff).
- Persistence lives in `src/lib/store/` rather than `db/`, because one interface backs both Supabase and local development.
- Config lives in `src/lib/env.ts` and `src/lib/plans.ts`; the `src/config/` move is cosmetic and deferred.
- Supabase types are hand-written in `src/lib/store/types.ts` until a live project exists to generate them.
- OpenAPI, `llms.txt` and the CLI are generated from the registry (ADR-010). Do not hand-edit them or add a second tool list.
- Several files exceed 300 lines; they are listed in `ARCHITECTURE.md` and should be split when touched. `src/lib/tools/index.ts` is 359 lines after the eighth tool and is now on that list; `design_page` is split across `design-page.ts` (289), `design-page-layout.ts` (104), `design-recipes.ts` (276), `design-shells.ts` (255) and `design-shells-content.ts` (67) to keep each piece focused. Its page contract is render-tested, not just string-tested: `tests/e2e/design-render.spec.ts` compiles the returned Tailwind theme and tokens and asserts measured geometry for docs, dashboard, checkout, PDP, single-column and fallback output.

UI conventions: every `<main>` rendered under the root layout is `#main-content` with `tabIndex={-1}` (the standalone global error document keeps its own markup) and the root layout renders a skip link to it; displayed dates and prices go through `src/lib/format.ts` (fixed `en-US`/UTC) so server and client markup agree; the agent-facing quota message deliberately keeps the ISO reset date; the small-screen menu is a labelled disclosure with `aria-expanded`/`aria-controls`; install examples use the ARIA tab pattern with `aria-controls`/`aria-labelledby` and arrow keys; form errors are alerts tied to their field with `aria-describedby`.

Do not “fix” these in a drive-by. A small, tested diff that keeps the single-registry invariant beats a large rename that does not ship.
