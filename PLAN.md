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

**Files:** `src/lib/tools/index.ts` (examples, plan gate, rate cost), `src/lib/tools/examples.ts` (map removed), `src/lib/plans.ts` (pure config) + `src/lib/tool-plans.ts` (derived unlimited tools), `src/lib/openapi.ts`, `src/lib/llms.ts`, `src/app/openapi.json/route.ts`, `src/app/llms.txt/route.ts`, `src/app/api/v1/route.ts`, `src/app/docs/page.tsx`, `bin/tact.mjs` (+ `.d.mts`), `scripts/preflight.mjs`, tests, `package.json` (`bin`).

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

## Sixth slice — verify_fix (3 December 2026)

**Goal:** close the loop the product is named for. `audit_page` says what to fix; nothing proved the fix worked. `verify_fix` audits a baseline and the current page with the same 34 deterministic checks and diffs them by stable rule id, returning the score delta, resolved/persisting/new findings and a verdict.

**Why this before `design_page` (ranked #3):** it closes the audit → fix → verify loop using the existing deterministic engine, adds no new design corpus to curate and vet, and is fully verifiable without credentials. At the time `design_page` was expected to need a new dataset and a larger judgment surface; the seventh slice instead composed the existing helpers, so that cost did not materialise.

**Files:** `src/lib/tools/verify-fix.ts` (new: two audits in parallel, pure `compareAudits`, verdict mapping), `src/lib/tools/schemas.ts` (shared `AuditScores`/`AuditFinding` plus the `verify_fix` contract), `src/lib/tools/index.ts` (registry entry and hermetic example), `src/lib/env.ts` (one-hour cache), `src/lib/api/http.ts` (per-tool body cap) and `src/app/api/v1/[tool]/route.ts` (4MB for `verify_fix`), `src/lib/tools/audit-page.ts` (next step points at `verify_fix`), `src/lib/mcp/server.ts` (six-step sequence), `src/components/docs-tools.tsx` (short request example and notes), `src/app/page.tsx` (tool count from the registry), `README.md`, `ARCHITECTURE.md`, `LAUNCH_CHECKLIST.md`, `PROGRESS.md`, `scripts/smoke.mjs`, `tests/verify-fix.test.ts` (new) and `tests/api-boundary.test.ts` (body-limit policy).

**Design:** one source per side — `before_url`/`after_url` for two deployments, or `before_html`/`after_html` for a saved snapshot versus the live page (mixed is allowed). Inline HTML is capped at 250KB of UTF-8 per side; the REST route accepts up to 4MB for this tool so two snapshots plus JSON escaping always fit (MCP already allows 4MB). Both sides run through `auditPage`, so the comparison cannot drift from a fresh audit; findings match by rule id, not title. `verdict` comes from the comparable findings: `improved` when findings were resolved and none appeared, `mixed` when both, `regressed` when new findings appeared with none resolved, else `unchanged`. The score is reported but never decides the verdict, because response time varies between fetches; the URL-only `slow-ttfb` rule is excluded from every diff for that reason. The tool consumes one quota unit and is not unlimited on Builder, because it performs two fetches.

**Risks:** a score that rises while critical problems appear reading as a clean win; URL mode comparing a page with itself after redeploy; two sequential fetches exceeding the function budget; the registry example performing live network calls in tests and docs; duplicating the audit rule set.

**Mitigations:** the four-way verdict and the explicit summary; a same-URL note, a caller-supplied-baseline note, and inline snapshots as the supported baseline; the URL-only `slow-ttfb` rule is excluded from every diff and the verdict comes from the remaining findings, so a response-time-only difference cannot be reported as a fix; both audits run in parallel (worst case near one 8s fetch timeout); the example uses inline HTML, so docs, `tests/tools.test.ts` and `/llms.txt` stay hermetic; `verify_fix` calls `auditPage` rather than restating a rule.

**Verification:** typecheck, lint, the full unit suite, build, `db:verify` (no schema change), and Playwright. No credentials are involved.

**Not done / not claimed:** no live deployment exists to compare two real origins; URL-mode tests inject the fetch boundary, and the same-URL case is a warning rather than a hard error.

## Seventh slice — design_page (3 December 2026)

**Ranking.** Two items above this slice are blocked on access this workspace does not have: **launch** (no Vercel, Supabase or Stripe credentials, and no deployment) and **MCP OAuth + directory submission** (needs a deployed HTTPS origin, OAuth client metadata and directory accounts). `design_page` is the highest-ranked item that can be built and proven end to end here. It composes the existing deterministic engines, so it needs no new dataset, model call or credential.

**Goal:** give an agent one call that returns a coherent page design instead of five calls that can disagree with each other: the curated section order, a Google Fonts pairing and full type scale, a WCAG-checked palette, a 4px spacing scale, CSS variables, a Tailwind theme, per-section layout recipes and classes, and hero art direction. This is the capstone the individual tools lacked.

**Files:** `src/lib/tools/design-page.ts` (new: composition and tokens), `src/lib/tools/design-page-layout.ts` (new: page grid, regions, per-section placement), `src/lib/tools/design-recipes.ts` (new: generic section recipes), `src/lib/tools/design-shells.ts` (new: page-type-specific shells), `src/lib/tools/design-shells-content.ts` (new: docs top bar, AI output panel, integration grid/drawer), `src/lib/tools/schemas-design.ts` (new contract), `src/lib/tools/schemas.ts` (export the shared font, type-step and palette-role schemas), `src/lib/tools/layout-patterns.ts` (expose `resolution` so the spec can say when a page type did not match exactly), `src/lib/tools/index.ts` (registry entry and example), `src/lib/env.ts` (30-day cache), `tests/design-page.test.ts` (new), `tests/e2e/design-render.ts` and `tests/e2e/design-render.spec.ts` (new render proof), `README.md`, `ARCHITECTURE.md`, `LAUNCH_CHECKLIST.md`, `PROGRESS.md`, `scripts/smoke.mjs`, the landing `TOOL_META`, `/docs` notes and the MCP sequence.

**Design:** deterministic composition, not generation. The font, colour, layout and image helpers are called with the same brief, so `design_page` can never return a pairing that `pick_fonts` would contradict. Section recipes are chosen by section name (breadcrumb, hero, proof, features, steps, pricing, comparison, FAQ, testimonial, CTA, footer, checkout, content), with page-type-specific shells first where a name is ambiguous: article/page headers and the article image, the docs top bar/sidebar/TOC, the AI output panel, the integration grid and drawer, the dashboard KPI/chart/table shell, the PDP gallery and one-column buy box, and the minimal checkout header, payment and order summary. Every class references the returned CSS variables, spacing included, instead of hard-coded colours or sizes. `page` supplies a real wrapper, grid, regions and per-section placement for docs, dashboard, checkout and PDP (single-column elsewhere), and sections whose pattern calls for an input carry form classes. Repeating content sections alternate background and surface; fixed bands keep their own surface.

**Risks:** a large output; a page type alias silently falling back; section names that do not map to a recipe; classes that drift from the tokens; claiming more than a blueprint.

**Mitigations:** `max_sections` and a 30-day cache bound the payload; `getLayoutPatterns` now returns `resolution` and the spec names a non-exact match or a pattern goal that differs from the brief; unmatched section names fall back to the content recipe rather than disappearing; a page-type matrix test asserts every curated page type yields defined variables and complete classes, page placement is asserted for all four multi-region layouts, and waitlist/AI/integration/checkout form sections are checked for real form classes; `tests/e2e/design-render.spec.ts` compiles the returned theme and tokens and renders docs, dashboard, checkout, PDP and single-column/fallback output at 1280px, resolving every `page.regions` entry against a rendered section and asserting measured columns, the docs nav/TOC staying at their sticky offset after a long body scrolls, the dashboard sidebar row span, the sticky summary after scrolling, the side-by-side PDP pair and the narrower docs prose; notes state that this is a spec, not rendered HTML, that the render proof covers geometry rather than visual quality, and that imagery is direction, not licensed assets.

**Verification:** focused `tests/design-page.test.ts` and the six-test Playwright render proof, then typecheck, lint, the full unit suite, production build, full Playwright (38/38 at that point) and `db:verify`.

**Not done / not claimed:** no deployment and no visual-quality review. The render proof asserts page geometry at 1280px, not full typography or colour (one heading family and one background token are checked), imagery, mobile layouts or interactive states; the spec does not include rendered HTML or licensed images. The contrast numbers cover the palette's ten text pairs, not hover/focus states or the rendered page.

## Eighth slice — interface guidelines pass (4 December 2026)

**Goal:** review the public, docs and account surfaces against the Web Interface Guidelines and fix the real defects, proving each with axe, component tests or a browser flow rather than asserting it.

**Files:** `src/components/nav-menu.tsx` (new: desktop links and the small-screen disclosure), `src/components/site-nav.tsx`, `src/lib/format.ts` (new: deterministic date/time/currency formatters), `src/components/login-form.tsx`, `src/components/install-tabs.tsx`, `src/components/copy-button.tsx`, `src/components/live-demo.tsx`, `src/components/plan-button.tsx`, `src/components/key-panel.tsx`, `src/components/recent-calls.tsx`, `src/components/usage-chart.tsx`, `src/components/status-panel.tsx`, `src/components/activation-panel.tsx`, `src/components/pricing-cards.tsx`, `src/app/layout.tsx`, `src/app/page.tsx`, `src/app/globals.css`, every page's `<main>`, `tests/ui-guidelines.test.ts` (new), `tests/e2e/interface.spec.ts` (new), `tests/e2e/public.spec.ts`, the activation and analytics login helpers, and the docs above.

**Design:** add the missing landmark shortcut (skip link plus a focusable `#main-content` on every page rendered by the root layout) and the missing small-screen navigation; keep navigation state in the URL by marking the current page with `aria-current`; give the sign-in form real field names, autocomplete and error semantics, focusing the field the error concerns; use the ARIA tabs pattern for install examples instead of partial tab roles; report copy failures and demo errors through live regions; format every date and price with `Intl` in a fixed locale and UTC, so client and server markup agree; set `color-scheme: dark` and `touch-action: manipulation` where they belong; move the landing anchor offset under the sticky header.

**Risks:** a rename breaking existing end-to-end selectors; duplicate ids when a component renders twice; an announced error that is not associated with its field; formatting that drifts between server and client.

**Mitigations:** the renamed dev submit button was matched by updating the existing login helpers to the new accessible name (not by weakening an assertion), and the flow was rerun; the install tabs take ids from `useId`; errors use `role="alert"` plus `aria-describedby`/`aria-invalid`; the formatters pin `en-US` and UTC; the full axe suite and a new mobile-menu browser test cover the result.

**Verification:** typecheck, lint, `npm test` (328 tests in 27 files), production build, full Playwright (46/46, including 14 axe pages) and `db:verify` (61/61).

**Not done / not claimed:** no screenshot or visual-quality review, no deployment, and no live provider credentials. The consent bar and hover/focus colours were not re-reviewed beyond axe.

## Ninth slice — Tact identity and a self-designed site (4 December 2026)

**Goal:** give the product a name that fits an API for agents, carry it through every public identifier, and prove the product can design its own site by sourcing the site's tokens and section order from `design_page`.

**Files:** `src/data/brand-brief.ts` (new: the one brief), `src/lib/brand.ts` (new: the one builder) and `scripts/generate-brand.ts` (one `design_page` call), `tests/brand.test.ts` (new: drift contract), `src/data/brand.generated.json`, `src/app/brand.css`, `tailwind.config.ts`, `src/app/{globals,fonts}.css`, `src/app/layout.tsx`, `src/app/page.tsx`, `src/app/{icon.svg,opengraph-image.tsx,global-error.tsx}`, `src/components/{site-nav,site-footer,pricing-cards}.tsx`, `src/lib/seo.ts`, `public/fonts/*`, plus the mechanical rename across `bin/tact.mjs`, package metadata, env/cookie/key identifiers, docs, tests and scripts.

**Design:** **Tact** — one syllable; the judgement to know what fits. The rename covers the package/CLI (`tact`, `bin/tact.mjs`), env (`TACT_API_KEY`, `TACT_BASE_URL`), key prefix (`tct_live_`), MCP server name and session cookie. The old name remains only as the concept in copy ("give it taste"). The brand brief asks `design_page` for an editorial, premium, confident SaaS landing page for design tools; it returns Instrument Serif / Inter on Monochrome Press, a 4.5rem display, a warm ink palette at WCAG AAA text contrast, an 8-section order and a 4px spacing scale. The landing page renders that spec as its hero specimen and follows the spec's section order.

**Risks:** a repo-wide rename can break public contracts and tests; the generated brand can drift from the tool; the serif can fail contrast or overflow; the "designed by itself" claim can become decorative.

**Mitigations:** every renamed identifier has a test or a launch-gate check; `tests/brand.test.ts` recomputes the spec and compares the entire committed JSON and CSS (palette, type scale, spacing/container/radii and section order); the full axe suite and 375/1440 overflow test cover the new type and palette; the hero specimen renders the committed JSON rather than a mockup.

**Verification:** `npm run typecheck` (0), `npm run lint` (0), `npm test` (339 tests / 28 files), production build (0), `npm run db:verify` (61/61). Before the private access-code mode, the build was checked in Chromium at 1440×960 and 375×812 on seven public pages (including `/login`): axe 0 violations at both widths, no horizontal overflow, H1 at 400 weight, the home/OG title in the brand with no duplicate suffix, all eight registry tools, the generated 1200px container and 2/8/12/20 radii, a count-free login H1, the compact consent bar clear of both hero CTAs (708 vs. 662 at 375; 810 vs. 634 at 430), the generated OG card in the self-hosted serif, and canonical/install snippets carrying the preview origin. Playwright (46/46) passes on the current tree (test-origin build with dev auth), including axe and 375/1440 overflow. The access-mode build was separately exercised in Chromium against the public HTTPS origin: one-time tunnel notice, two-step access sign-in, dashboard, status labels and health contract, no console errors. The public launch gate passed 12/13 (only its production storage/auth requirement failed), and key creation, a live REST call and an MCP initialize plus call passed against the public origin.

**Not done / not claimed:** no production deployment and no live Supabase, Stripe or Anthropic check; the temporary public preview runs through an anonymous Pinggy tunnel from this workspace with a 60-minute session cap and a one-time "Enter site" notice for browsers (API clients are not gated), so it is not durable and dies with the session; the clean-clone gate for this uncommitted slice has not run; no Lighthouse run after the redesign; no external font-hosting audit beyond the self-hosted files.

## Tenth slice — an operable live preview (4 December 2026)

**Goal:** make the public preview reproducible in one command instead of a manual sequence that dies with the 60-minute tunnel and leaves a build pointing at a dead origin.

**Files:** `scripts/live-preview.mjs` (new: origin rewrite, gate, supervision), `scripts/preview-processes.mjs` (new: the tunnel, build and server children, one owner), `scripts/preview-smoke.mjs` (new: the end-to-end usability smoke), their `.d.mts` declarations, `tests/live-preview.test.ts` (new), `package.json` (`live`, `live:smoke`), and the docs.

**Design:** the preview's origin is baked at build time, so the command opens the tunnel first, reads the origin Pinggy announces, writes it into the two managed keys of the env file, rebuilds, serves on 3001 and then runs the same deployed-origin gate. It stays in preview mode by asserting the expected `health` values itself rather than relaxing the check. Supervision repeats that sequence when the tunnel closes or the public origin stops answering, and gives up on failures a retry cannot fix.

**Risks:** an env rewrite dropping a secret; building for a stale origin; adopting or killing a process the command does not own; retrying a failure that cannot succeed; the supervisor hiding a failing public gate.

**Mitigations:** only `NEXT_PUBLIC_APP_URL` and `APP_URL` are touched; the origin comes from the tunnel's own output and is written before the build; a busy port is refused instead of taken over; a failed build and a busy port are fatal; every child is owned by one registry, so a signal stops all of them; nothing is announced until the health contract, every non-preview deployed-origin check and the sign-in → key → REST → MCP smoke pass.

**Verification:** `npm run typecheck` (0), `npm run lint` (0), `npm test` (360/360 in 29 files, including fake-child tests for the stop lifecycle), `--help`, the busy-port and second-instance refusals, a real run that opened a tunnel, rewrote the origin, rebuilt, served and verified the public origin, a deliberate tunnel kill and a frozen tunnel that both reconnected, rebuilt and re-verified, a stop that removed the advertised origin, and `npm run live:smoke` against the live origin.

**Not done / not claimed:** no production host and no Supabase, Stripe or Anthropic credentials; the preview is not durable beyond the workspace session and its URL changes when the tunnel reconnects.
