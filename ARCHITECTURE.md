# Taste architecture

**Last reviewed:** 3 December 2026. This file records what the system is, why it is shaped this way, and where it still differs from the operating rules in [`knowledge.md`](knowledge.md). Update it whenever structure changes.

## 1. Shape

Taste is a design and conversion intelligence API for agents. Every capability is exposed over **REST** and **MCP**, with a human-facing site for sign-up, keys, usage and billing.

- **Runtime:** Next.js 16.5 App Router on Node 24; no edge route handlers.
- **Production data:** Supabase Postgres with RLS, plus Supabase email OTP auth.
- **Local data:** a JSON store under `.data/` behind the same `Store` interface, so the whole API is testable without a database.
- **Optional services:** Stripe (checkout, portal, webhooks) and Anthropic (`optimize_copy` falls back to curated formulas).
- **Payments of record:** Stripe; the app stores only customer/subscription ids and status.

## 2. Request path

### REST tool call

```
POST /api/v1/<tool>
  → authenticateApiRequest (bearer key → HMAC lookup → revocation → per-key rate limit)
  → executeTool
      → zod input parse
      → cache lookup (hit = free, logged with billable:false)
      → atomic quota reservation (per account, UTC month; Builder audit_page unlimited)
      → tool handler
      → zod output parse
      → cache write, usage write, first-call analytics (consent-gated)
  → toolEnvelope (ok/tool/version/data/meta)
```

### MCP

`POST /api/mcp` (also `/mcp` via rewrite) is stateless Streamable HTTP. It authenticates the same bearer key, builds a fresh MCP server per request, lists the same registry, and calls the same `executeTool` pipeline. There is no second tool implementation.

### Human surfaces

Sign-in uses Supabase OTP in production and email-only dev login outside production. Session cookies are HMAC-signed, `HttpOnly`, `SameSite=Lax`, `Secure` in production; `src/proxy.ts` rejects a missing dashboard session before streaming, and the page re-checks the user. Dashboard keys, usage and billing call thin route handlers.

A new account gets an activation panel above the analytics: it owns key creation, renders the registry-derived MCP and curl examples, and polls `GET /api/activation` (session-authenticated, read-only) until the first **completed** call exists. The surface stays mounted so the one-time key survives the post-activation refresh; once connected it collapses to a compact card with the key and the examples behind a disclosure.

## 3. The single tool registry

`src/lib/tools/index.ts` is the only place a capability is defined. Each entry carries:

- `name`, `title`, `description` written for an LLM choosing a tool;
- zod `inputSchema` + `inputShape` and `outputSchema`;
- `cacheTtlSeconds`, `engine` (`deterministic` | `claude`), MCP `annotations`;
- `examples` (the first is used by docs, OpenAPI, llms.txt and the CLI);
- `planGate.unlimitedFor` (read through `src/lib/tool-plans.ts`; `plans.ts` stays pure configuration) and `rateCost` (published metadata; all tools are 1 and the limiter/quota currently charge one unit);
- `run(input, ctx)` returning `{ output, tokensIn, tokensOut, model }`.

`TOOL_LIST` is derived from `TOOL_NAMES`; there is no parallel list in the routes, docs, OpenAPI document or CLI. `execute.ts` owns validation, caching, quota, metering and first-call analytics. `json-schema.ts` converts both input and output schemas to JSON Schema for the catalogue, OpenAPI and docs.

**Front doors today**

| Door | Path | Source |
| --- | --- | --- |
| REST execute | `/api/v1/<tool>` | registry + `executeTool` |
| REST catalogue | `/api/v1` | `TOOL_LIST`, `inputJsonSchema` |
| MCP | `/api/mcp`, `/mcp` | registry + `executeTool` |
| Docs | `/docs` | `TOOL_LIST`, `inputJsonSchema` |
| Public demo | `/api/demo/<tool>` | registry, IP-metered |
| OpenAPI 3.1 | `/openapi.json` | `buildOpenApi(TOOL_LIST)` + input/output schemas |
| `llms.txt` | `/llms.txt` | `buildLlmsTxt(baseUrl)` |
| CLI | `bin/taste.mjs` | reads the live `/api/v1` catalogue; no schema copy |

Every door is generated from the registry or reads its public catalogue. The OpenAPI route, `llms.txt` route, CLI and `scripts/preflight.mjs` are committed and generated from that one registry.

## 4. Layers

| Rule layer | Current location | Assessment |
| --- | --- | --- |
| `app/` routes/UI | `src/app/`, `src/components/` | Routes own HTTP, cookies and rendering; business logic lives in `src/lib`. No client component imports the store. The health route is the deliberate exception: its configuration/probe policy is inline because it is the diagnostic surface itself. |
| `services/` business logic | `src/lib/tools`, `src/lib/billing`, `src/lib/auth`, `src/lib/analytics`, `src/lib/account.ts` | Functionally present; not under a `services/` directory. |
| `db/` typed queries | `src/lib/store/` (`Store` + Supabase/Local adapters) | One interface, two adapters. Supabase queries are isolated here. |
| Config | `src/lib/env.ts`, `src/lib/plans.ts` | No `src/config/` directory; values are centralized and typed. |
| Generated DB types | — | Hand-written `src/lib/store/types.ts`; see ADR-004. |

**Decision:** do not create empty `services/` or `db/` shells just to match the diagram. The dependency direction is already one-way: app → lib domain → store. A future feature that needs a new service gets a real module, not a placeholder.

## 5. Data and security

- **Authentication:** Supabase OTP; sessions signed with `AUTH_SECRET`. API keys are HMAC-SHA256 with `API_KEY_PEPPER`, constant-time compared, prefix-only displayed, revoked immediately on rotation.
- **Authorization:** every table has RLS. Select policies are scoped to `auth.uid()`; `users` is read-only to clients (no update policy, UPDATE revoked from `anon`/`authenticated`); `cache` and `analytics_events` are service-role only. All writes use the service role from trusted server code.
- **Quota:** monthly per account across all keys (rotation cannot reset it), billable usage rows only; cache hits are free. The last unit is reserved atomically before the tool runs: `reserve_usage` counts and inserts under a per-account/month advisory lock in Postgres; the local store does the same in one synchronous mutation. Per-key RPM limits are in-process, so on multi-instance serverless they are per instance; the monthly quota remains authoritative.
- **Billing:** raw-body webhook signature verification; idempotent event claims (`processing → done`, stale claims reclaimable); per-account Checkout lock; price-id allowlist so metadata cannot grant a plan; watermark on `event.created` so late events cannot overwrite newer state.
- **Input:** zod at every tool boundary; 1.1 MB JSON cap (4 MB MCP) so the 1 MB `audit_page` HTML limit is reachable; 64 KB demo cap.
- **SSRF:** `audit_page` resolves DNS, rejects private/loopback/link-local ranges, pins the validated IP for the connection, re-checks redirects, refuses non-HTML, caps the body and times out.
- **Secrets:** only `NEXT_PUBLIC_APP_URL` and the Supabase anon key are public. No service-role, Stripe or Anthropic key reaches the client.

## 6. Database contract

`src/lib/db/schema-contract.json` declares the tables, columns, functions and the migration that introduces each. One plain-ESM validator (`src/lib/db/contract.mjs`, typed by `contract.d.mts`) is imported by both `/api/health` and `scripts/verify-migrations.mjs`, so the probe and the migration check cannot disagree. Any invalid manifest makes health return 503 and the verifier exit 1 with the same named issues.

`npm run db:verify` applies 0001–0007 in order to real PostgreSQL (PGlite), stubs `auth.uid()`/roles, and checks tables, columns, RLS, `claim_checkout_lock` fresh/concurrent/expired, `reserve_usage` allow/refuse behaviour, constraints, cascades and function privileges. It needs no Supabase project. PGlite has one connection, so true two-session quota races are proved separately against a real PostgreSQL server and through `SupabaseStore`/PostgREST; the repeatable local-store races live in `tests/usage.test.ts`.

## 7. Testing and verification

| Check | Command | Scope |
| --- | --- | --- |
| Types | `npm run typecheck` | app, tests, `.mts` |
| Lint | `npm run lint` | ESLint 9 flat config: Next core-web-vitals + TypeScript; 0 problems |
| Unit/integration | `npm test` | tools, quotas, cache, Stripe matrix, MCP, auth, SEO, analytics, health, schema contract, OpenAPI, llms.txt, CLI, launch preflight |
| Build | `npm run build` | all routes, static generation |
| Database | `npm run db:verify` | migrations + RLS + locks + privileges |
| Quota race | `TEST_DATABASE_URL=... npm run quota:race` | opt-in two-session PostgreSQL proof on a disposable migrated database: RPC allow/refuse at 49/50 and 48/50, identical-tool race, idempotent release; exits 2 if the URL is unset |
| Quota adapter | `TEST_DATABASE_URL=... POSTGREST_BIN=... npm run quota:http` | opt-in `SupabaseStore` HTTP proof through PostgREST on a disposable migrated database: 49/50 and 48/50 with forced cache misses, failed-handler release, idempotent release; exits 2 if either value is unset |
| Browser | `npm run test:e2e` | funnel and public pages |
| Accessibility | `npm run audit:a11y` | axe across 14 pages |
| Deploy | `npm run launch:check` | production values, then live origin (13 checks) |
| CI | `.github/workflows/ci.yml` | typecheck, lint, tests, build, `db:verify`; Playwright runs locally |

Playwright runs against a production build served on port 3101; it does not create the build. `NEXT_PUBLIC_APP_URL` must point at the test origin when that build is made. The public spec includes a 375px overflow check.

## 8. Architecture decisions

### ADR-001 — Keep the tool registry at `src/lib/tools/` (deferred directory move)

**Decision:** the registry stays at `src/lib/tools/index.ts`; the A2 `src/tools/<name>/` layout is not applied in this pass.
**Why:** the invariant that matters — one definition per capability, consumed by every front door — already holds. Moving 12 files and every import is a rename-only diff with no behavior change, exactly what A3's “small diffs” warns against.
**Alternatives:** move now; create a `src/tools/` re-export facade.
**Consequence:** recorded as a deviation. The move should happen with the front-door slice if that work needs per-tool folders.

### ADR-002 — `src/lib/store/` is the database layer

**Decision:** persistence stays behind the `Store` interface rather than a `db/` directory.
**Why:** production Supabase and local JSON must behave identically; tests run the full API without Supabase. Splitting the interface from adapters would add a layer without removing coupling.
**Alternatives:** a Supabase-only `db/` plus test doubles (rejected: mocks the thing under test), or a generic repository package (over-engineering).
**Consequence:** a `db/` directory can be introduced later as adapters, not as a rewrite.

### ADR-003 — Config lives in `src/lib/env.ts` and `src/lib/plans.ts` for now

**Decision:** no `src/config/` move in this pass.
**Why:** configuration is already centralized and typed; plan limits are the single source for enforcement, pricing and upgrade copy.
**Alternatives:** move to `src/config/{env,plans,brand}.ts`; keep brand in generated data.
**Consequence:** a cosmetic move; schedule it with the next touch of those files.

### ADR-004 — Hand-written store types until a live Supabase project exists

**Decision:** `src/lib/store/types.ts` remains hand-written.
**Why:** generated Supabase types need a project or local introspection; `db:verify` and the schema contract already pin the SQL shape. Adding generated types now would introduce a second, unverified source.
**Alternatives:** commit a generated file from a scratch project (rejected: it would drift and imply verification that did not happen).
**Consequence:** generate types on the first real project, then replace the hand-written records.

### ADR-005 — One shared schema-contract validator in plain ESM

**Decision:** `contract.mjs` + `contract.d.mts` rather than duplicate TS and JS validators.
**Why:** `/api/health` (Next/TS) and `db:verify` (plain Node) must produce identical issues; a build step or duplication would let them drift.
**Alternatives:** compile TS for the script; duplicate the rules (both rejected).
**Consequence:** the declaration file must be updated with the implementation.

### ADR-006 — Node 24 is pinned

**Decision:** `.nvmrc` `24`, `engines.node` `24.x`.
**Why:** the suite, build and launch gate were exercised on Node 24.22.1; a range would let Vercel select a newer major that was never tested.
**Alternatives:** `>=20` (would select the newest available), Node 22 LTS (not what was tested).
**Consequence:** upgrade deliberately, then re-run the build and suite.

### ADR-007 — Marketing and SEO content is code, not a CMS

**Decision:** posts and SEO pages live in `src/content/`; brand tokens are generated into `src/data/` and `src/app/brand.css`.
**Why:** statically rendered, typed and testable; no CMS or network dependency on the critical path.
**Alternatives:** MDX files (fine later), a CMS (unnecessary for launch).
**Consequence:** content changes ship with code and get the same review.

### ADR-008 — Errors are mapped once at the HTTP boundary

**Decision:** typed errors in `src/lib/errors.ts`; `errorResponse` in `src/lib/api/http.ts` is the only mapping to the JSON envelope.
**Why:** stable error codes for agents and humans, no per-route ad-hoc shapes.
**Alternatives:** per-route try/catch mapping (rejected: drift).
**Consequence:** new error types must extend `ApiError` and be mapped there.

### ADR-009 — Best-effort catches are limited to non-critical side effects

**Decision:** no catch block is empty. Non-critical side effects log through `logSuppressed` (`src/lib/suppressed.ts`): health probe body cancellation (`src/app/api/health/route.ts`), MCP server close (`src/app/api/mcp/route.ts`), API-key last-used attribution (`src/lib/api/http.ts`), fetch-safe reader cancellation (`src/lib/fetch-safe.ts`), Stripe claim release and subscription cancellation (`src/lib/billing/webhook.ts`, `checkout-flow.ts`), browser analytics session/cookie operations (`src/lib/analytics/client.ts`), cache purge and usage cleanup (`src/lib/tools/execute.ts`), and the cleanup statements in `scripts/verify-migrations.mjs`. Every other catch throws a typed error or maps the failure to a visible error state. Deliberate parsing fallbacks return a defined value because malformed input is expected: auth cookie/payload parsing returns `null` (signed out), analytics cookie parsing returns `null`, `describeOrigin` returns `null`, `extractJson` in `src/lib/tools/llm.ts` returns `null`, the CLI version/body/entrypoint parsers return `0.0.0`/`undefined`/`false`, and JSON Schema conversion logs and returns `null` so one malformed schema cannot take down discovery. No catch block is empty; the silent fallbacks are this list, not a pattern.
**Why:** failing a tool response because an attribution or cleanup write failed is worse behavior, but the failure still belongs in the logs. A2's “never swallow errors” is about correctness, not silence.
**Alternatives:** propagate every cleanup failure to the user (worse behavior); leave them empty (rejected: violates the honesty rule).
**Consequence:** this is the complete exception register, not a pattern. New cleanup failures must log through `logSuppressed` or propagate.

### ADR-010 — Front doors are generated from the registry, not hand-written

**Decision:** REST, MCP, OpenAPI, `llms.txt`, the CLI and `/docs` all read `TOOL_LIST` (or its public catalogue). Per-tool `examples`, `planGate.unlimitedFor` and `rateCost` moved onto the registry entry; `PLANS` no longer owns `unlimitedTools`, and `src/lib/tool-plans.ts` is the only module that reads both plans and the registry.
**Why:** A2's most important rule. A parallel example map or a second plan table is exactly how front doors drift. The CLI reads the live catalogue instead of importing server code, so it also proves the public discovery surface works.
**Alternatives:** hand-write an OpenAPI YAML (rejected: drifts on the next tool); give the CLI its own tool list (rejected: a second registry); keep `unlimitedTools` in `PLANS` (rejected: split ownership of one gate).
**Consequence:** adding a tool updates every door with no extra edits. A public door must also get a `scripts/preflight.mjs` check, otherwise the gate cannot catch a generation failure.

### ADR-011 — Quota is reserved atomically before the tool runs

**Decision:** a billable call first inserts its usage row through `Store.reserveUsage`. Supabase does the count and insert under a per-account/per-month advisory lock in `reserve_usage`; the local store does it in one synchronous mutation. The reservation is completed with real token/latency numbers on success and released when the handler fails; a release can itself fail (G8).
**Why:** read → assert → record in application code lets two requests at 49/50 both pass. The monthly cap is a billing promise, so it must hold under concurrency.
**Alternatives:** optimistic insert with a unique slot number (rejected: retry loop and gaps); process-local mutex (rejected: does not hold across serverless instances); refund after overage (rejected: the cap was already broken).
**Consequence:** a failed call attempts to release its unit; usage rows exist before the output does, so the quota meter can briefly include an in-flight hold. `recentUsage` only returns rows with `completed_at` set, so recent calls and activation never treat a hold as a call. `reserveUsage` is the only quota write path; `skipMetering` is only accepted with `skipQuota` (the only valid unmetered pair is both flags, and `skipMetering` is rejected without `skipQuota`), so there is no second read-only quota path. A hard process crash between reserve and release, or a release that itself fails, can leave one unit consumed; that is a conservative over-count, not an overrun, and there is no reaper yet (G8).

**Verified 2 December 2026:**

- PostgreSQL 17.12, two independent sessions: at 49/50 one `reserve_usage` returned allowed and one refused, count 50; at 48/50 both allowed, count 50; two identical-tool RPC calls returned one allowed and one refused; releasing twice left the count stable and the next reservation allowed at 50. The SQL layer has no cache, handler or 429.
- `LocalStore` (`tests/usage.test.ts`): two `executeTool` calls at 49/50 and 48/50, forced to miss the cache, produced one winner and both allowed respectively; identical calls also produced one winner; a failed handler released its unit and the next call was allowed; double release was idempotent.
- `SupabaseStore` through PostgREST 16.6 over real HTTP: the 49/50 forced-cache-miss, 48/50, failed-handler and double-release cases passed. The tool boundary raises `UsageLimitError` (`usage_limit_exceeded`) for the refused call; the scripts do not assert a raw SQL 429. This proof was run twice against the same database, both passes green.

The two-session Postgres race is committed as `TEST_DATABASE_URL=... npm run quota:race`; the adapter proof is committed as `TEST_DATABASE_URL=... POSTGREST_BIN=... npm run quota:http`. Both scripts exit 2 when their required environment is unset, so a missing URL cannot look like a pass. CI still has no Postgres server, so `npm test` runs the local-store cases and the two database scripts remain opt-in.

### ADR-012 — Status readiness is a pure contract, not a second health check

**Decision:** `/api/health` owns configuration and warnings; `/status` renders that snapshot and derives its production claim from `src/lib/status-readiness.ts`.
**Why:** a dev server is healthy with the JSON store and dev auth (`ok: true`) while still being unready for production. Keeping the rule pure lets the unit suite test that exact shape without a browser, and keeps the page from claiming readiness from `ok` alone.
**Alternatives:** duplicate the checks inside the component (rejected: drifts from health); change `ok` to mean production-ready (rejected: health also answers “is the process serving?”).
**Consequence:** adding a required production service means adding it to this contract and its unit test, not only to the health route.

### ADR-013 — Activation snippets come from the registry; activation means a completed call

**Decision:** `src/lib/activation.ts` formats the MCP, connector and curl examples from the registry's first `pick_fonts` example. `/docs`, the landing page and the activation panel render that one output through `InstallTabs`. The live first-call state polls `GET /api/activation`, which reads the account's latest **completed** usage row through `loadActivation` in `src/lib/dashboard.ts`. `0007_usage_completed.sql` adds `completed_at`; `completeUsage` stamps it, `recordUsage` sets it at insert, and `reserveUsage` leaves it null. The activation surface stays mounted across the success refresh, so the one-time plaintext key in its state survives and the compact connected card can keep showing it.
**Why:** the activation screen is another front door; hand-writing its examples would recreate the drift ADR-010 removed. A reservation is a quota hold, not a successful call: a handler that fails releases it, so treating any row as activation flashes a false success. The client must not import the registry (it pulls tool implementations and `cheerio`), so the registry lookup (`activationSnippetsFor`) and the pure formatter are separate modules.
**Alternatives:** server-render the keyed snippets (impossible — the plaintext key only exists in the browser after creation); poll `/api/v1/me` (rejected: bearer auth, and it returns keys and usage the panel does not need); refresh the RSC tree on a timer without keeping the surface mounted (rejected: it destroys the only copy of the key); filter on `latency_ms > 0` (rejected: a legitimate cache hit can be 0ms).
**Consequence:** the panel is client-side and polls one small endpoint every 4s while a key exists and no completed call has landed, and the wait sits in the key card beside the copy action so it is visible at 375px. A failed completion upsert is retried once; it is keyed by the reservation id, so a lost response cannot duplicate the call, and a missing row is recreated completed. Only if both attempts fail does the call return a retryable 503 instead of a 200, so activation cannot wait on a reported success (G9). A cached call counts; a reservation does not, in `recentUsage`, `usageSummary` or `usageByDay`; `countBillableUsage` deliberately still counts it as quota capacity. The partial index is `(user_id, created_at desc)` because that is the order `recentUsage` reads. A new or rotated key restarts the poll, and only that user action moves focus to the copy button. The plaintext key stays in React state and the DOM, is never sent to the activation endpoint, and is still present after the automatic refresh.

## 9. Known gaps and debt

| ID | Gap | Impact | Next action |
| --- | --- | --- | --- |
| G1 | ~~OpenAPI, `llms.txt` and a CLI exist only in the development worktree~~ **Closed 3 Dec 2026** | All are committed and generated from the registry | Keep them generated; add a preflight check for new doors |
| G2 | ~~No `npm run lint`, no CI workflow~~ **Closed 2 Dec 2026** | ESLint 9 flat config with Next core-web-vitals + TypeScript; `npm run lint` passes with 0 problems, and the committed `.github/workflows/ci.yml` runs the gate | Keep both green; do not bypass a failing rule without a documented reason |
| G3 | No generated Supabase types | A2 type-safety rule partially met | Generate on the first live project; replace `store/types.ts` records |
| G4 | 15 source files exceed ~300 lines (20 including tests; largest: `layout-patterns.ts` 1,183, `palettes.ts` 1,137, `font-pairs.ts` 819, `audit-page.ts` 756, `checkout-flow.ts` 604) | Harder to review and change safely | Split logic files when next touched; generated data may stay large. Full source list in §9.1; 5 test files also exceed 300 |
| G5 | ~~Accessibility verified at 390px, not 375px~~ **Closed 2 Dec 2026** | Playwright tests 375px in `tests/e2e/public.spec.ts`; 32/32 tests pass from a clean clone | Keep 375 in the viewport matrix |
| G6 | Live Supabase RLS/auth, Stripe and Anthropic are unverified | Launch risk, not a code defect | Follow `LAUNCH_CHECKLIST.md` with real credentials |
| G7 | `src/config/`, `src/services/` and a top-level `src/db/` do not exist (`src/lib/db/` holds the schema contract; `src/lib/store/` is the database layer) | Cosmetic vs the diagram; dependency direction is correct | Do not create empty shells; move only with real code |
| G8 | A process crash between quota reservation and release, or a release that itself fails, can strand one billable unit | Conservative over-count; it cannot exceed the cap. The 0007 backfill and the local version-2 migration mark only rows that predate the completed_at marker (SQL: before 0007; local: version 1 without the field) completed, including a pre-marker crash-stranded hold, so such a row can appear as a call and activate once. After the marker, a stranded row has `completed_at: null` and is never a call | Add a reservation-age reaper if production ever shows stranded rows |
| G9 | A successful call's completion write can fail | `recordCompletedCall` retries an upsert keyed by the reservation id once. A retry after a committed-but-lost response updates the same row, so a 200 is never duplicated; a missing row is recreated completed. If both attempts fail, `executeTool` throws a retryable 503 (`usage_unrecorded`) without deleting the row (it may have committed), so no 200 is returned unrecorded and the cached result makes the retry free. If the write truly failed, the hold remains and the quota over-counts by one; if it committed, the call is recorded once | Logged. A reaper for a truly failed hold is the next step if production shows one |

### 9.1 Files over ~300 lines

Measured 2 December 2026 with `wc -l`. Generated data files may stay large; logic files should be split when next touched, not in a drive-by. This table is source only; the five test files over 300 lines are `tests/checkout-flow.test.ts` (568), `tests/preflight.test.ts` (562), `tests/stripe.test.ts` (483), `tests/usage.test.ts` (472) and `tests/health.test.ts` (359).

| Lines | File |
| ---: | --- |
| 1,183 | `src/data/layout-patterns.ts` |
| 1,137 | `src/data/palettes.ts` |
| 819 | `src/data/font-pairs.ts` |
| 756 | `src/lib/tools/audit-page.ts` |
| 604 | `src/lib/billing/checkout-flow.ts` |
| 595 | `scripts/verify-migrations.mjs` |
| 540 | `src/lib/store/supabase.ts` |
| 536 | `src/lib/store/local.ts` |
| 447 | `src/app/page.tsx` |
| 386 | `src/content/seo-pages.ts` |
| 383 | `src/lib/tools/schemas.ts` |
| 368 | `src/lib/billing/webhook.ts` |
| 366 | `src/content/blog.ts` |
| 371 | `src/lib/api/http.ts` |
| 350 | `src/data/image-directions.ts` |
| 310 | `src/components/live-demo.tsx` |
| 306 | `scripts/preflight-deploy.mjs` |

## 10. Change recipes

### Add a tool

1. Add input/output zod schemas and the handler to `src/lib/tools/`, then one entry in `TOOLS`. No route, MCP or doc change is needed.
2. Add `examples` to the registry entry, then tests (schema output, determinism, plan/rate behavior).
3. Check `/docs`, `/api/v1`, MCP `tools/list`, `/openapi.json`, `/llms.txt` and `node bin/taste.mjs tools` pick it up from the registry.

### Add a migration

1. Add `000N_name.sql`; update `schema-contract.json` (table/column/function + migration).
2. `npm run db:verify`; health names missing pieces on a live project.
3. Never edit an applied migration.

### Add a front door

Generate it from `TOOL_LIST`; do not duplicate names, schemas or descriptions. Public doors go in `/api/v1`'s `discovery` block, the docs sidebar and a `scripts/preflight.mjs` check. OpenAPI lives in `src/lib/openapi.ts`; `llms.txt` in `src/lib/llms.ts`; the CLI reads the catalogue rather than importing `TOOL_LIST`.

### Do not

- Add a second tool list, schema copy or route-specific handler.
- Call `getStore()` from a client component.
- Log or return secrets; add an empty catch; weaken a test.
- Change the schema contract without `db:verify` and a regression test.
