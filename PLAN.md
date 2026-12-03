# Plan — 2 December 2026

## Goal

Adopt MASTER PROMPT v5, Part A as this project's operating system and make the real architecture legible against it. No product behavior changes, no deployment, no speculative feature.

**Scope note:** the master prompt arrived with **Part A only**; no Part B feature list was included. This plan therefore installs the rules and records the gaps instead of inventing a feature. The first proposed slice is at the bottom.

## Files

- `knowledge.md` — new: Part A verbatim plus the repo facts a new session needs.
- `ARCHITECTURE.md` — new: shape, request paths, layer mapping, security, ADRs, compliance gaps, change recipes.
- `PLAN.md` — new: this plan.
- `PROGRESS.md` — append: what changed, what is blocked, what is next.
- `README.md` — one line pointing at the three engineering docs.

No source, test, migration, dependency or configuration changes.

## Risks

1. **Generic rules vs. the real repo.** Copying the rules without mapping them would create fiction. Mitigation: every claim in `ARCHITECTURE.md` is checked against the code; deviations become ADRs, not silent violations.
2. **Docs drifting from code.** Mitigation: no duplicated test counts in the living docs; commands and paths are verified; `ARCHITECTURE.md` owns structural facts.
3. **Mistaking adoption for permission.** Mitigation: provisioning, refactors and new front doors are explicitly out of scope and blocked or scheduled.

## Steps (executed)

1. Read `PROGRESS.md`, `package.json`, the tool registry/executor, the store interface, plans, errors, routes, health and the launch docs.
2. Copy Part A into `knowledge.md` verbatim; append stack, commands, layout, infrastructure reality and the deviation index.
3. Write `ARCHITECTURE.md`: request pipelines, registry, layers, security, schema contract, testing, nine ADRs, seven gaps, change recipes.
4. Write this plan; append a dated entry to `PROGRESS.md`; add the docs pointer to `README.md`.
5. Verify every quoted path and npm script exists; run `npm run typecheck` and `npm test` to prove the repo is still green; confirm this turn added documentation only.

## Verification

- `npm run` lists every command quoted in the docs (`typecheck`, `test`, `build`, `db:verify`, `launch:check`, `test:e2e`, `audit:a11y`).
- `ls` confirms every path named in `ARCHITECTURE.md`; no missing file or invented route.
- `npm run typecheck` and `npm test` pass unchanged.
- `git status --short` shows no source, test or migration edits from this turn.

## Out of scope (deliberately)

- **Infrastructure provisioning.** Blocked: no Vercel/Supabase/Stripe MCP server or integration is connected, and no infrastructure credentials are present. The token-based sequence in `LAUNCH_CHECKLIST.md` remains the path. No deployment is claimed.
- ~~**The missing front doors.**~~ Implemented in the second slice below, generated from the registry.
- **Directory refactor.** No `src/tools/<name>/`, `services/`, `db/` or `src/config/` moves.
- ~~**Lint and CI.**~~ Added and committed: ESLint flat config + `npm run lint` + `.github/workflows/ci.yml`.
- **Generated Supabase types.** Requires a live project; tracked as G3.
- **File splits.** Files over 300 lines are listed in `ARCHITECTURE.md` G4 and split when touched.

## Blocked

| Blocker | Evidence | Unblock |
| --- | --- | --- |
| No infra MCP servers | No Vercel/Supabase/Stripe integration is connected in this session | Connect them under Integrations, or add `VERCEL_TOKEN` + the three Supabase values as project secrets |
| No live database | `NEXT_PUBLIC_SUPABASE_URL`, anon and service-role keys are unset | Create the Supabase project and apply `npm run db:print` |
| No live deploy verification | No Vercel project or token | Follow the deploy step, then `npm run launch:check -- --url https://…` |

## Second slice — many front doors (executed 2 December 2026)

**Goal:** close G1 without a second registry. Every public door reads `TOOL_LIST` or its catalogue.

**Files:** `src/lib/tools/index.ts` (examples, plan gate, rate cost), `src/lib/tools/examples.ts` (map removed), `src/lib/plans.ts` (pure config) + `src/lib/tool-plans.ts` (derived unlimited tools), `src/lib/openapi.ts`, `src/lib/llms.ts`, `src/app/openapi.json/route.ts`, `src/app/llms.txt/route.ts`, `src/app/api/v1/route.ts`, `src/app/docs/page.tsx`, `bin/taste.mjs` (+ `.d.mts`), `scripts/preflight.mjs`, tests, `package.json` (`bin`).

**Risks:** generated OpenAPI schemas can silently fall back to `{type: "object"}`; the CLI can drift into a second tool list; the plan-gate move can change quota behavior.

**Mitigations:** tests assert every tool has concrete input/output schemas and that its first example is published; the CLI reads `/api/v1`; quota tests still cover Builder's unlimited `audit_page`.

**Verification:** `npm run typecheck`, `npm test`, production build, `npm run db:verify`, and the 13-check launch gate against a real `next start`.

## Third slice — atomic quota and docs split (executed 2 December 2026)

**Goal:** close the one real correctness gap in the audit: two concurrent calls at 49/50 could both pass, because quota was read, asserted and only later recorded.

**Files:** `supabase/migrations/0006_reserve_usage.sql` (advisory-locked count + insert RPC), `src/lib/db/schema-contract.json`, `src/lib/store/{types,local,supabase}.ts`, `src/lib/tools/{execute,quota}.ts`, `src/lib/usage.ts` (shared 429 builder), `tests/usage.test.ts`, `scripts/verify-migrations.mjs`; plus the `/docs` split and status-doc corrections.

**Risks:** a reservation that is not released would charge for a failed call; a Supabase RPC that differs from the local store would make production behavior untested. Mitigations: handler, cache-write and contract failures attempt to release the row, while a crash or a failed release remains a documented residue (G8); `db:verify` exercises allow/refuse and privilege behavior against real PostgreSQL; the local store does count + insert synchronously; concurrency tests cover 49/50, 48/50, identical cache misses, failed-handler release and double release.

**Verification:** `npm run typecheck`, `npm run lint`, `npm test` (230 tests / 18 files), production build, `npm run db:verify` (60/60), public Playwright (8/8). An earlier launch-gate run passed 13/13 but was not rerun in this final pass. The two-session Postgres 17.12 run proved one winner at 49/50 with count 50, both allowed at 48/50, one winner with identical tool calls, and idempotent release. The `SupabaseStore`/PostgREST 16.6 run proved those cases plus failed-handler release and was run twice against the same database, both passes green. The two-session Postgres race is committed as `TEST_DATABASE_URL=... npm run quota:race`, and the real `SupabaseStore` HTTP path as `TEST_DATABASE_URL=... POSTGREST_BIN=... npm run quota:http`, both on a disposable migrated database; both exit 2 when their required environment is unset, and CI does not run either because it has no Postgres server or PostgREST binary. The local `LocalStore` cases run in `npm test`.

**Clean-checkout audit (3 December 2026):** the counts above describe the development worktree. A detached checkout of `88a9f93` (the code at `dc4bd0b`; the later commits are documentation only) fails typecheck (the two v1 routes, docs page and auth server), lint (missing committed `eslint.config.mjs`), the SSRF test (105/106), build and public Playwright (missing harness). `db:verify` is 60/60 and both quota proofs pass there; both quota commands exit 2 without environment. Typecheck has 6 source errors before the build and 8 after `.next/types` is generated; the build also rewrites tracked `tsconfig.json`, so the checkout is clean before the gate but not after it. That audit described the pre-reconciliation tree; the worktree was subsequently committed as `6f773d1` and a clean clone is green. See `PROGRESS.md`.

## Next slice (proposed, not started)

**G2 done (2 December 2026; committed 3 December 2026):** ESLint flat config, `npm run lint` (0 problems) and `.github/workflows/ci.yml` running typecheck, lint, tests, build and `db:verify`. `scripts/preflight.mjs` was split into `preflight-{util,env,deploy,cli}.mjs`; `src/app/docs/page.tsx` was split into `docs-{tools,errors,limits,discovery}.tsx` and is now 255 lines.

## Fourth slice — post-signup activation (executed 3 December 2026)

**Goal:** take a brand-new account from “no key” to its first successful API call without leaving the dashboard, with copy-ready MCP and curl examples and a live waiting state.

**Files:** `src/lib/activation.ts` (pure snippet builder and snapshot parser), `src/lib/tools/examples.ts` (`activationSnippetsFor` over the registry's first example), `src/app/api/activation/route.ts`, `src/lib/dashboard.ts` (`loadActivation`, `loadDashboardData`), `src/components/activation-panel.tsx`, `src/components/activation-connected.tsx`, `src/components/key-panel.tsx` (step variant, `initialPlain`, focus, change callback), `src/components/install-tabs.tsx` (takes built snippets, correct Claude Desktop connector fields), `src/components/recent-calls.tsx`, `src/app/dashboard/page.tsx`, `src/app/docs/page.tsx`, `src/app/page.tsx`, `supabase/migrations/0007_usage_completed.sql`, `src/lib/db/schema-contract.json`, both stores, `tests/activation.test.ts`, `tests/activation-store.test.ts`, `tests/e2e/activation.spec.ts`.

**Risks:** the client bundle importing the registry (which pulls `cheerio`); a quota reservation flashing as a successful call before its handler finishes; a poll that does not restart after a key rotation; the success refresh destroying the only copy of the plaintext key; a cached first call leaving the quota meter at zero (correct, but the E2E must not mistake it for a failure); the dashboard restructure breaking the existing empty-state and key selectors.

**Mitigations:** the client imports only the pure formatter; `completed_at` (migration 0007) makes activation and recent calls ignore reservations, with the rule owned by `recentUsage`/`loadActivation`; the activation surface stays mounted across the refresh and passes the plaintext back to `KeyPanel`; a key change bumps a poll token and a late response cannot undo a connected state; the E2E sends a unique input so its call is billable and asserts the key after the refresh; the existing “Create API key”, “No calls yet” and “No calls recorded” copy is preserved.

**Verification:** `npm run typecheck`, `npm run lint`, `npm test` (278/278 in 22 files), `npm run build`, `npm run test:e2e` (32/32, including axe before and after activation and 375px on the keyed panel), `npm run db:verify` (61/61), then a production preview build for the chat.

## Fifth slice — call reporting and completion recovery (3 December 2026)

**Goal:** make every call-count surface agree with the completed-call rule, and make a billable call that returns 200 impossible to leave unrecorded.

**Files:** `src/lib/store/{local,supabase}.ts` (one completed-usage helper per adapter; completion is an idempotent upsert by reservation id), `src/lib/dashboard.ts` (`windowTotals`, shared read model), `src/app/dashboard/page.tsx` (quota/call labels and windows; separate monthly by-tool card), `src/components/{recent-calls,usage-chart}.tsx` (completed wording), `src/lib/usage.ts` (`usageMeta` labels the quota basis and month), `src/lib/tools/complete-usage.ts` (new: retry + 503 when unrecordable), `src/lib/tools/execute.ts` (calls it), `src/app/api/v1/me/route.ts` (nested `usage.quota`/`usage.calls`), `src/app/docs/page.tsx` and `README.md` (quota vs completed calls), `supabase/migrations/0007_usage_completed.sql` and `PROGRESS.md`/`ARCHITECTURE.md` (exact backfill risk), `tests/completion-recovery.test.ts`, `tests/call-reporting.test.ts`, `tests/activation-store.test.ts`, `tests/usage.test.ts`, `tests/e2e/activation.spec.ts`.

**Risks:** a completion that commits but loses its response could be retried into a second row; a completion write can fail after the cache write, so the 200/error contract must be explicit; `usageSummary`/`usageByDay` and `recentUsage` can drift again if each keeps its own filter; a 20-day call could leak into the 14-day card; returning 503 after the tool ran needs a retry path that is actually free.

**Mitigations:** every completed read goes through one helper per adapter; the by-tool chips are a separate card labeled **Completed calls · YYYY-MM**; `usageMeta` carries `basis: "quota"` and `window: "month"`; `/api/v1/me` nests quota and calls; completion is one idempotent upsert keyed by the reservation id, retried once, so a lost response updates the same row; if both attempts fail, `executeTool` throws a retryable 503 instead of returning 200, leaves the row alone (it may have committed), and the result is cached so the retry is free; the recovery tests inject failures with a real `LocalStore` subclass.

**Verification:** typecheck, lint, unit suite, build, `db:verify`, Playwright, a clean checkout of the new commit, and the restarted preview with key creation → waiting → connected on a real call.
