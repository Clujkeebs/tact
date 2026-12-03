# Taste — Phase 5 + 6 final report

**Date:** 2 December 2026  
**Scope:** empty/loading/error states, 404 and 500 pages, SEO metadata and internal links, breadcrumb schema, consent-gated analytics, three new posts, and this report.  
**Rule applied:** nothing below is marked **Done** unless it builds and the listed check passes.

## 1. What was built, fixed and added

### Empty, loading and error states — Done (500 boundary manual; see limitations)

- `src/components/status-screen.tsx` — one designed shell for 404/500 with the same grid, type and lime accent as the rest of the site.
- `src/app/not-found.tsx` — designed 404 with links back home and to the docs; `noindex`.
- `src/app/error.tsx` — segment-level 500 with a retry action, a safe message and the Next error digest.
- `src/app/global-error.tsx` — last-resort root error page with inline styling, so it still renders if the root layout fails.
- `src/app/loading.tsx`, `src/app/dashboard/loading.tsx`, `src/app/blog/[slug]/loading.tsx` and `src/components/page-skeleton.tsx` — route-level skeletons that match the page geometry.
- `src/components/empty-state.tsx` plus dashboard states for no key, no calls yet and no usage rows; the pricing page's unconfigured-billing state was kept and restyled. The blog index also has a designed zero-post state rather than an empty grid (the condition is the total post count, so a one-post blog does not show the empty message).
- The 404 is exercised by Playwright (`/this-page-does-not-exist`). Both 500 components have render tests (`tests/error-states.test.ts`): the segment page, the root fallback, the digest, the retry action and the absence of the internal error message. The real Next boundary is still triggered manually — there is no route whose normal behavior is to throw. See “Not verified” below.

### SEO — Done

- `src/lib/seo.ts` — single registry for titles, descriptions, canonicals, Open Graph/Twitter cards, robots and the sitemap. Unique metadata is now a test failure, not an editorial habit.
- 11 indexable URLs: home, pricing, docs, blog, privacy, three SEO landing pages and three posts. Login and dashboard are explicitly `noindex`.
- Visible breadcrumbs and matching `BreadcrumbList` JSON-LD on the blog index, every post, the three SEO pages, pricing, docs and privacy.
- `Article` JSON-LD on posts, `WebSite` JSON-LD on the home page, and a generated Open Graph image.
- Internal link graph both ways: each post links to relevant SEO pages and other posts; each SEO page links into the blog and docs. `tests/e2e/public.spec.ts` asserts the links exist in the rendered page, not just in data.
- `/blog`, `/blog/[slug]`, `/font-pairing-generator`, `/color-palette-generator`, `/landing-page-audit` and `/privacy` added. `sitemap.xml` and `robots.txt` list the public surface and exclude utility pages.
- Three posts chosen from gaps in the existing SEO pages:
  1. **The MCP call sequence that gives a coding agent taste** — ties the tool order to the `MCP` install path, which the tool pages described but did not sequence.
  2. **Landing page section order: what belongs after the hero** — targets the structural query behind `landing-page-audit`.
  3. **Hero copy brief: the seven fields an agent actually needs** — supports `optimize_copy` and the font/colour pages.

### Consent-gated analytics — Done

- First-party only; no third-party tracker and no analytics request before consent.
- Banner on first visit, with equally weighted **Allow analytics** and **No thanks**. The footer's **Cookie settings** reopens it.
- Consent lives in the `taste_analytics_consent` cookie (180 days) and on the account (`analytics_consent`), because an agent's API call carries no browser cookie. Declining leaves quotas, keys and tool output unchanged.
- Four events, only while consent is on:
  - `signup` — recorded at account creation only when consent was granted first.
  - `first_api_call` — recorded once, from `executeTool`, on the first successful call (cached or billable) when the account's used count is 0; database dedupe plus an in-process guard.
  - `upgrade_click` — from the pricing plan button.
  - `upgrade_success` — from the dashboard when the plan is paid and a checkout was pending or the URL is the Stripe success return; the events route also checks server-side that the account is signed in and non-free before accepting it.
- `POST /api/analytics/consent` stores the cookie and account flag and returns a failure instead of 200 if the account write fails; `POST /api/analytics/events` accepts only the two browser upgrade events and requires the consent cookie. Server events never trust a browser-supplied user id. The banner sets the cookie immediately, sends the account write with `keepalive`, awaits the response and shows a retryable error (restoring the previous cookie) if the write fails. `upgrade_success` derives the plan from the account and ignores the client-supplied plan.
- Migration `0005_analytics.sql` adds the consent column and the events table; RLS is enabled with no client policies, so only the service role can read or write events.

### Fixed in this pass

- **Axe:** every horizontally scrollable `<pre>` is now keyboard-focusable (`tabIndex={0}`), clearing the four `scrollable-region-focusable` violations across eight code blocks.
- **Pricing heading order:** the plans section now has a real `h2` before the `h3` plan cards, so the page goes h1 → h2 → h3 instead of h1 → h3.
- **Render-blocking fonts:** Space Grotesk, Inter and JetBrains Mono are self-hosted from `/public/fonts` with preloads, latin subsets, `font-display: swap`, a one-year immutable cache header and the OFL licences. This removed the Google Fonts stylesheet from the critical path and from the privacy surface (the live demo still loads a preview stylesheet only when a visitor runs it). Lighthouse performance moved from 82 on `/` and 88 on `/pricing` to 97–98 across the four pages measured.
- **Error bundle:** `StatusScreen` no longer imports the full marketing footer; the 404 composes it explicitly and the 500 stays minimal. The client error chunk fell from ~30 KB to 4.7 KB.
- **Docs drift:** README, launch checklist, `.env.example`, `package.json`'s `db:print`, migration references and test counts now match the code (the full suite, every migration under `supabase/migrations`).

No product behavior was changed beyond the requested states, SEO, consent analytics and the two reproducible defects above.

**Scope note:** the three SEO landing pages and the self-hosted fonts support the requested internal-link graph and the Lighthouse/privacy work; they were not separately named in the brief. They are called out here so the report does not present them as requested features.

## 2. Test results

| Check | Command | Result |
| --- | --- | --- |
| Unit + integration | `npm test` | **full suite green** |
| TypeScript | `npx tsc --noEmit` | **exit 0** |
| Production build | `next build` | **exit 0**, every route built |
| Browser / funnel | `npm run test:e2e` | **30 passed / 30** |
| Axe | `npm run audit:a11y` | **14 pages, 0 violations** |
| Smoke | `node scripts/smoke.mjs` | **35 passed / 0 failed** |

Lighthouse 12, mobile emulation with simulated throttling, production `next start` on `http://127.0.0.1:3101`:

| Page | Performance | Accessibility | Best practices | SEO |
| --- | ---: | ---: | ---: | ---: |
| `/` | 97 | 100 | 96 | 100 |
| `/pricing` | 98 | 100 | 100 | 100 |
| `/blog/mcp-design-sequence` | 97 | 100 | 100 | 100 |
| `/font-pairing-generator` | 97 | 100 | 96 | 100 |

The two 96 best-practices scores are the `font-size` advisory on small (10–11px) mono eyebrow labels; they are not axe violations and do not affect the 100 accessibility scores. The `scrollable-region-focusable` and pricing heading-order findings are gone.

### Not verified (and why)

- **500 boundary and metadata:** the segment and root components have passing render tests (including the no-leak assertion), but no route intentionally throws, so the actual Next error boundary is not exercised in E2E. Trigger one real 500 on a preview deployment before launch and confirm the retry action. A client `error.tsx` cannot export Next metadata; the response is HTTP 500 (not indexed) and `global-error.tsx` carries `noindex`, but the segment 500 has no page-level robots tag. If the host or proxy ever serves that page with HTTP 200, add an `X-Robots-Tag: noindex` at the proxy.
- **Live services:** no Supabase, Stripe or Anthropic credentials were available. `npm run db:verify` applies every migration to real PostgreSQL (PGlite) and passes the full schema, RLS, lock-RPC and constraint checks, but Supabase Cloud's Kong/PostgREST/Auth layer (the adapter was later proved against a local PostgREST; see the quota section), a delivered OTP email, real Checkout, the webhook, in-place upgrade and a live Claude call are still unverified against the real services.
- **Legal:** the privacy copy is a product description, not legal advice; see placeholders.

## 3. Placeholders to fill in

| Placeholder | Where | What to replace it with |
| --- | --- | --- |
| `privacy@taste.example` | `src/app/privacy/page.tsx` (visible contact link) | A monitored privacy/deletion mailbox on the production domain |
| Operator identity | Privacy “Who operates this deployment” | Legal entity name, registered address and jurisdiction of the data controller |
| Hosting/database description | Privacy “Processors” | The actual host and Supabase region (the page currently says “a hosting provider”) |
| Support address | Pricing promises “Email support” but no address is published | A monitored support mailbox or a contact form URL |
| Terms of service | No `/terms` route exists and the footer has no terms link | A reviewed terms page, linked beside privacy, before charging customers |
| Analytics retention | Privacy “Retention” | A concrete retention period for analytics events (currently only “while the account is active”) |
| Account deletion | No delete route; privacy says deletion requests are handled by email | An operator runbook or endpoint that removes keys/subscription/usage and leaves analytics `user_id` null; test it once against Supabase |
| Production origin | `NEXT_PUBLIC_APP_URL` / `APP_URL` | The real HTTPS domain; this drives canonicals, sitemap, OG URLs and Stripe redirects |
| Model id | `ANTHROPIC_MODEL` (default `claude-sonnet-5-5`) | The exact model enabled on the Anthropic account |
| Blog authorship | `src/lib/seo.ts` `articleSchema` and the post byline | A named author and bio if the blog is used for E-E-A-T; today it is the organization “Taste” |

The privacy page itself flags the legal review and mailbox replacement. No secrets or production identifiers are committed.

## 4. Launch setup

The single setup, deploy and verification sequence is [`LAUNCH_CHECKLIST.md`](LAUNCH_CHECKLIST.md): Supabase (project, all migrations, the `{{ .Token }}` Magic Link template, custom SMTP), app environment, Vercel deploy, the real signup check, Stripe test mode, the legal gate and the post-launch watchlist. This report no longer restates it.

The database contract is rerunnable from the repo with `npm run db:verify`: every migration in order against real PostgreSQL (PGlite) plus the schema, RLS, lock-RPC, constraint, cascade and privilege checks. No Supabase project or credentials needed.

## 5. Top 5 next improvements, ranked by revenue impact

1. **Turn signup into a first API call in under five minutes.** A dedicated post-signup “connect your agent” screen with a copy-ready MCP config, a curl example, the new key and a live “waiting for your first call” state. Activation is the gate in front of every paid conversion; the current dashboard explains the key but does not walk the user through the first call. Instrument the already-built `first_api_call` event as the activation metric.
2. **Put the upgrade where usage happens.** Show the monthly meter in the dashboard and at 80%/100%, with a one-click upgrade and an annual option. The API already returns a quotable upgrade message at the quota boundary; the missing piece is the in-product path and annual pricing, which raises expansion revenue from accounts that already see value.
3. **Reduce checkout friction and recover abandoned checkouts.** Embedded Stripe Checkout (or Payment Links) on `/pricing`, Apple/Google Pay, a 14-day trial or money-back guarantee, and an abandoned-checkout email. This is the shortest path from existing intent to cash and is independent of acquisition.
4. **Build the programmatic SEO surface.** The three tool pages prove the pattern; add 12–20 intent pages (font pairings by industry, palettes by mood, landing-page teardowns by vertical), each with a real generated example and links to the blog and docs. Track signups per landing page in the analytics table so content spend follows revenue, not sessions.
5. **Retain and expand teams.** Shared workspaces, saved brand profiles, monthly usage reports and a Builder+ tier with overage or SSO. This raises lifetime value after acquisition and checkout are working; it is lower priority than activation because the current single-player product has no team surface yet.

---

**Bottom line:** the requested states, SEO, consent analytics, three posts and report are built and verified by the unit suite, 30 browser tests, 14 axe pages, a production build and 35 smoke checks. Lighthouse is 97–98 performance / 100 accessibility / 100 SEO across the measured pages. The blockers to charging are credentials, legal copy (including terms and a real privacy mailbox), and the live-service checks listed above — not code that is known to fail.

---

## Appendix — engineering operating system adopted (2 December 2026)

- Added `knowledge.md` with MASTER PROMPT v5 Part A verbatim, plus the stack, commands, layout, infrastructure reality and the deviation index a new session needs.
- Added `ARCHITECTURE.md`: request pipelines, the single tool registry, layer mapping, security model, schema contract, nine ADRs, seven tracked gaps and change recipes.
- Added `PLAN.md`; added a docs pointer to the README.
- **In that documentation pass, no product code, test, migration, dependency or configuration changed.** Existing checks remained green: `npm run typecheck`, `npm test`, `npm run build`, `npm run db:verify` (55/55) and the launch gate (11/11 against a real `next start` with Supabase stubbed).
- **Self-provisioning is blocked, not done.** No Vercel, Supabase or Stripe MCP server or integration is connected in this workspace, and no infrastructure credentials are present. The token-based sequence in `LAUNCH_CHECKLIST.md` remains the path; no deployment, migration or price is claimed.
- **Next slice at the time (now done):** generate OpenAPI, `llms.txt` and a CLI from the single registry (gap G1); then add ESLint + CI (G2). That lint gap is closed; the config and CI workflow are committed.

---

## Appendix — many front doors from one registry (2 December 2026)

**Commit boundary (3 December 2026; resolved by `6f773d1`):** the appendix below recorded development-worktree work. The reconciliation commit contains `src/lib/openapi.ts`, `src/lib/llms.ts`, the two discovery routes, `bin/taste.mjs`, `eslint.config.mjs`, `.github/workflows/ci.yml`, the Playwright harness and `scripts/preflight*.mjs`, so those claims are now committed. See the clean-clone gate below.

- Moved per-tool `examples`, `planGate.unlimitedFor` and `rateCost` onto `ToolDefinition`; removed the parallel `EXAMPLE_INPUTS` map and `PLANS.unlimitedTools`. `unlimitedToolsFor(plan)` now derives from `TOOL_LIST`.
- Added `GET /openapi.json` (OpenAPI 3.1, input and output schemas, examples, plan gates, rate costs, error envelopes) and `GET /llms.txt` (tools, REST/MCP, plans, examples), both from the registry.
- Added `bin/taste.mjs` (+ `bin` entry and `.d.mts`): `tools` reads `/api/v1`; `call <tool>` accepts `--input` or `--input-file`, `TASTE_API_KEY` and `TASTE_BASE_URL`/`--base-url`; exit 2 for usage errors and 1 for API errors.
- Extended the catalogue, `/docs` and the README with discovery metadata; split `scripts/preflight.mjs` into `preflight-{util,env,deploy,cli}.mjs` with a stable facade; added OpenAPI and `llms.txt` checks to the launch gate (11 → 13).
- Replaced the last nine empty `.catch(() => {})` calls with `logSuppressed` (`src/lib/suppressed.ts`), so every non-critical cleanup failure is logged; ADR-009 records the register.
- Added ESLint 9 flat config (`eslint.config.mjs`), `npm run lint` and `.github/workflows/ci.yml` (typecheck, lint, tests, build, `db:verify`). Moved the overflow test from 390px to **375px**.
- Split `/docs` into `docs-tools`, `docs-errors`, `docs-limits` and `docs-discovery`; the page is now 255 lines. Removed the last duplicated plan-gate copy and documented `rateCost` as published metadata.
- **Quota proof (2 December 2026):** exercised the reservation path against both stores under real concurrency. PostgreSQL 17.12 with two independent sessions proved: at 49/50 exactly one `reserve_usage` succeeded and one was refused, count 50; at 48/50 both succeeded, count 50; two identical `reserve_usage` calls produced one allowed and one refused row, count 50; and double release left the count stable, with the next reservation allowed at 50. The failed-handler case (the next call allowed after release) was exercised against `LocalStore` and `SupabaseStore`, not the SQL RPC in isolation. The same five cases now live in `tests/usage.test.ts` against `LocalStore`, which raises `UsageLimitError` (`usage_limit_exceeded`) for a refused call. `SupabaseStore` was driven end to end through PostgREST 16.6 and real HTTP for the 49/50, 48/50, identical-cache, failed-handler and double-release cases; the HTTP proof was run twice against the same database and both passes were green. The SQL layer itself has no cache, handler or 429. Both database proofs are committed as opt-in scripts on a disposable migrated database: `npm run quota:race` (two sessions; set `TEST_DATABASE_URL`) and `npm run quota:http` (the real `SupabaseStore` through PostgREST; also set `POSTGREST_BIN`). Both exit 2 when their required environment is unset, so a missing URL cannot look like a pass. They are not in `npm test` because CI has no Postgres server or PostgREST binary. This added `pg` and `@types/pg` as dev-only dependencies; no runtime dependency changed.
- **Verification:** `npm run typecheck` (exit 0), `npm run lint` (**0 problems**), `npm test` (**230 tests / 18 files**), `npx next build` (exit 0, `/openapi.json` and `/llms.txt` present), `npm run db:verify` (**60/60**), and public Playwright spec (**8/8**, including 375px overflow). An earlier `npm run launch:check -- --url http://127.0.0.1:3101` against a real `next start` with Supabase stubbed passed **13/13**; this final gate did not rerun the launch check.
- **Clean-checkout audit (3 December 2026):** the verification counts above describe the development worktree, not committed HEAD. A detached checkout of `88a9f93` (the code at `dc4bd0b`; the later commits are documentation only) with `npm ci` fails typecheck in `src/app/api/v1/[tool]/route.ts`, `src/app/api/v1/route.ts`, `src/app/docs/page.tsx` and `src/lib/auth/server.ts`; lint exits 2 because `eslint.config.mjs` is not committed; `npm test` is 105/106 (the SSRF IPv6 case fails against committed `src/lib/fetch-safe.ts`); the production build fails at typecheck; public Playwright cannot start because its scripts and spec are not committed. `npm run db:verify` is 60/60 and both quota proofs pass in that checkout, with both missing-environment checks exiting 2. Pre-build typecheck has 6 source errors; after `next build` generates `.next/types`, the same run reports 8 because the generated validator adds the stale route-handler errors. The build also rewrites tracked `tsconfig.json` (Next changes `jsx` to `react-jsx` and adds `.next/dev/types`), so the checkout is clean before the gate but has `M tsconfig.json` after it. The omitted UI/API/test files were unrelated worktree work, so that HEAD was not green; only `src/lib/suppressed.ts`, `src/lib/tool-plans.ts` and `scripts/migrations.mjs` had been added to make the proof runnable. **Superseded by the clean-clone gate below:** the worktree was committed, and the full gate passes from a fresh clone.
- **Still not done:** no deployment, Supabase project, Stripe product/price or webhook was created. No Vercel/Supabase/Stripe MCP server or integration is connected and no infrastructure credentials are present. Generated Supabase types remain absent (G3); live Supabase RLS/auth, Stripe and Anthropic remain unverified (G6). The RPM limiter is process-local, so on multi-instance serverless it is per instance; the monthly quota is the database-enforced limit. A hard process crash between reservation and release, or a release that itself fails, can strand one unit (G8), which over-counts but cannot exceed the cap.

---

## Appendix — MASTER PROMPT v5 re-check (3 December 2026)

- **Part A is copied verbatim.** `knowledge.md` §PART A was diffed against the re-issued prompt: the A1–A5 text is byte-identical apart from the blank line before the separator (the prompt's decorative `====` rules are not reproduced). It has been in place since `d772e2f`; this pass needed no re-copy.
- **No Part B arrived.** The re-issued prompt contains Part A only, so no feature was invented or started; `PLAN.md` records the same scope limit.
- **Self-provisioning remains blocked, not done.** No Vercel, Supabase or Stripe MCP integration is connected in this workspace and the environment exposes none of their credentials. No project, migration, product, price, webhook or deployment was created, and no provider receipt is claimed.
- **This pass changed documentation only** and did not re-run the gate. That audit was superseded the same day: the worktree was committed and a clean clone of the result is green (see below); the README and launch checklist now reflect it.

---

## Clean-clone gate (3 December 2026)

The worktree was committed with no test deleted, skipped or weakened and no check bypassed. The only lint suppressions are the documented root-error anchor exception (plain `<a>` in `src/app/global-error.tsx`, where `next/link` cannot be used once the root layout has failed) and two inline `no-html-link-for-pages` false positives for `/api/v1` JSON links; every other rule is active. A fresh clone of that state (cloned from a Git bundle of HEAD, then `npm ci`) passed, in this order: `npm run typecheck` (exit 0), `npm run lint` (exit 0), `npm test` (**246 tests / 20 files**), `NEXT_PUBLIC_APP_URL=http://127.0.0.1:3101 npm run build` (exit 0; `git status` stayed clean), `npm run test:e2e` (**30/30**) and `npm run db:verify` (**60/60**). The two opt-in database proofs exit **2** with `quota:race requires TEST_DATABASE_URL (a disposable, migrated database).` and `quota:http requires TEST_DATABASE_URL and POSTGREST_BIN.` because no disposable Postgres or PostgREST binary is present; they are not part of this gate. Still not green, because they need credentials absent here: live Supabase Auth/PostgREST/RLS and a delivered OTP email, Stripe Checkout/webhook/portal, a live Anthropic `optimize_copy`, and the deployed-origin `npm run launch:check -- --url https://…` (there is no deployment). None of those was mocked or is claimed green.

---

## Status page and deployment checklist (3 December 2026)

- `GET /status` is a real page now, not the raw `/api/health` JSON the footer used to link to. It shows the live health contract (API, storage, auth, billing, Claude, MCP, demo, origin), every warning, and a required/optional setup checklist with the exact env vars and migration command. It is `noindex`, not in the sitemap, and displays no secret.
- The overall state is derived from required readiness, not `/api/health` alone: a dev server with the JSON store is healthy but still says “Needs configuration”, so the page cannot claim production is ready when the database and auth are local.
- Added `tests/e2e/public.spec.ts` behaviour coverage (page 200, live warning, setup item, machine-readable link, and a failed-health retry) and `/status` to the axe page list. Readiness is extracted to `src/lib/status-readiness.ts` and unit-tested for the dev shape, the production shape, the persistent local store and malformed warnings. A no-JavaScript test covers the fallback link to `/api/health`, and `/status` is in the 375px overflow matrix. Playwright is **30/30** and axe is **14 pages, 0 violations**; the 246-test unit suite, typecheck, lint and production build remain green.
- This does not provision anything. Supabase, Vercel and Stripe are still unconnected and no provider credential exists in this workspace; the page names what is missing instead of pretending it is configured.

---

## Post-signup activation flow (3 December 2026)

**Goal:** take a new account from “no key” to its first successful API call without leaving the dashboard.

- The dashboard now always renders `ActivationPanel` above the analytics. While the account has no completed call it is a two-step flow: create/reveal the key, then copy and run an MCP or curl example built from the registry's `pick_fonts` example. The live waiting/error block is passed into the key card as a footer, immediately beside the copy action, and the E2E asserts it is in the viewport at 375×812 after creation. `GET /api/activation` is polled every 4 seconds; the panel flips to a compact “Agent connected” card in place, then refreshes the server-rendered meter and history once after 2.5 seconds. The surface stays mounted, so the one-time plaintext key is still visible after that refresh.
- Activation means a **completed** call. `0007_usage_completed.sql` adds `usage_logs.completed_at` and a partial index on `(user_id, created_at desc)`; `reserveUsage` inserts a hold with null, `completeUsage` and `recordUsage` stamp it, and `recentUsage`, `usageSummary` and `usageByDay` return completed rows only. Only `countBillableUsage` still counts holds, because it enforces the monthly cap. `loadActivation`/`loadDashboardData` in `src/lib/dashboard.ts` share one `activationFrom` predicate, so the endpoint, the panel and the server render cannot disagree. This closes a reproduced false positive: a slow failing `audit_page` call could previously flash “First call received” while its reservation existed, and the 14-day card and `/api/v1/me` could count it as a call.
- `src/lib/activation.ts` owns the snippet builder and the snapshot parser. The key created in the browser is injected client-side and never sent to the activation endpoint. Shell examples read `$TASTE_API_KEY`; JSON configs and the Claude Desktop connector fields show `tsk_live_YOUR_KEY` until a key exists. Claude Desktop now shows the custom-connector name, URL and request header instead of an unusable `claude_desktop_config.json` entry.
- `src/lib/tools/examples.ts` exports `activationSnippetsFor`; `/docs`, the landing page and the activation surface all render its output through `InstallTabs`. The docs page's hand-written JSON-RPC example is gone, so no front door keeps a second copy of a tool example.
- `GET /api/activation` is session-authenticated, read-only and `no-store`; it returns `{ ok, activated, latest }` with no key, hash or email. A malformed or contradictory payload is rejected by the parser instead of polling forever. A late poll result cannot undo a connected state. The dashboard's “Quota used” card counts holds because it is the cap, while the “Calls, last 14 days” header now sums that 14-day window instead of the month.
- `KeyPanel` gained `initialPlain`, a `step` variant and an `onChange` callback. It moves focus to its Copy button and announces “API key ready” only when it creates or rotates a key, never when the activation poll remounts it with the existing plaintext. A new or rotated key restarts the poll.
- A successful call whose completion write fails is retried as an idempotent upsert keyed by the reservation id; if both attempts fail the API returns 503 instead of 200. See the call-reporting section below (G9).
- Tests: 32 new unit tests across `tests/activation.test.ts` and `tests/activation-store.test.ts`, and two Playwright tests. The store test proves a reservation is absent from activation, the call summary and the daily chart while the quota meter still counts it; it also reopens the store and backfills an old-format row. The flow test creates a key in the UI at 375×812 (asserting focus lands on Copy key and the waiting line is in the viewport), reads the keyed snippets, makes a real billable `pick_fonts` call with that key, observes the in-place transition and automatic refresh, verifies the key is still on screen and focus is not stolen, and sees `1 / 50` plus the call row. It runs axe on the active panel before and after activation and checks 375px overflow in both states.

**Verification (this worktree):** `npm run typecheck` exit 0, `npm run lint` 0 problems, `npm test` **278/278 in 22 files**, `NEXT_PUBLIC_APP_URL=http://127.0.0.1:3101 npm run build` exit 0, `npm run test:e2e` **32/32**, `npm run db:verify` **61/61**.

**Not done / not claimed:** no Supabase project, deployment, domain or provider credential; the flow ran against the JSON store and dev auth in this workspace. Migration 0007 is proved against PGlite and the JSON store, not yet applied to a live Supabase database; the `SupabaseStore` completed-call path is covered by the opt-in `npm run quota:http` harness (extended to assert a hold is not a call, completion is, and the summary/chart follow), which needs `TEST_DATABASE_URL` and `POSTGREST_BIN` and was not run here. An in-flight call is excluded from completed-call reports and appears only in the explicitly labeled monthly quota meter. The activation endpoint has no rate limit beyond session authentication and the 4-second client interval; it is one indexed read per poll.

---

## Call reporting and completion recovery (3 December 2026)

**Goal:** every usage figure says exactly what it counts, and a billable call that returns 200 is never lost.

- One completed-call predicate per adapter: `LocalStore.completedUsage` and `SupabaseStore.completedUsage`; `recentUsage`, `usageSummary` and `usageByDay` all read through it. The activation endpoint, dashboard, `/api/v1/me` and the 14-day chart now share the rule instead of three `completed_at` filters that could drift.
- Dashboard wording: **Quota used this month** is the only hold-aware figure, and it says “Includes billable calls that have not completed (in flight or stranded)” when `quota.used` exceeds the completed billable count. **Calls, last 14 days** sums that same 14-day window through `windowTotals`. The monthly by-tool chips moved out of the 14-day card into their own **This month by tool** card, sublabeled **Completed calls · YYYY-MM**; **Cache hits this month** and **Recent completed calls** name their windows. The chart's accessible label and tooltips say completed calls.
- `usageMeta` adds `basis: "quota"` and `window: "month"` to every tool envelope. `/api/v1/me` nests `usage.quota` (the cap, holds included) and `usage.calls` (`basis: "completed"`, period, `summary`, `days`), so an agent cannot read `used` as a completed-call count. `/docs`, the limits section and the README state the same distinction.
- `recordCompletedCall` (new `src/lib/tools/complete-usage.ts`) retries `completeUsage` once. `completeUsage` is now a single idempotent upsert keyed by the reservation id (local replace-by-id; Supabase `upsert` on `id`), so a retry after a committed-but-lost response updates the same row, a missing row is recreated completed, and a 200 can never produce two rows. If both attempts fail it throws a retryable 503 `usage_unrecorded` without deleting the row, which may have committed. The result is cached before this point, so the retry is a free cache hit that records a completed call.
- Exact residuals: if both upserts fail and neither committed, the hold remains, so the quota over-counts by one and the retry cache hit activates (G9); if a write committed but reported failure, the call is recorded once and the 503 retry is a free cached call. The local store bumps its schema to version 2 and backfills only version-1 rows that lack `completed_at`; a hold written after the marker has `completed_at: null` and stays a hold, so it is never a call (G8).
- Tests: 4 completion tests in `tests/completion-recovery.test.ts` (retry, lost response updates one row, two lost responses still one row plus 503 and a free cached retry, two failed writes no 200 and the hold remains), the released-reservation upsert recovery and both the version-2 hold and 20-day completed window in `tests/activation-store.test.ts`, and a `/api/v1/me` route test in `tests/call-reporting.test.ts`. The activation E2E asserts the relabeled quota meter, completed-call history and the monthly by-tool card.

**Verification:** `npm run typecheck` exit 0, `npm run lint` 0 problems, `npm test` **286/286 in 24 files**, `NEXT_PUBLIC_APP_URL=http://127.0.0.1:3101 npm run build` exit 0, `npm run test:e2e` **32/32**, `npm run db:verify` **61/61**.

**Not done / not claimed:** no live Supabase/Stripe/Anthropic credential and no deployment; the recovery tests use the real `LocalStore` with injected write failures, not a live PostgREST outage. The opt-in `quota:http` harness still needs `TEST_DATABASE_URL`/`POSTGREST_BIN`. The 503 path is covered by the unit test, not by Playwright. The preview still cannot accept bearer headers through its proxy, so the UI flip is verified against the local origin.
