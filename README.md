# Taste

**Design and conversion intelligence for AI agents.** Tools that let a coding agent make a page look designed and convert better — exposed over **MCP** (Streamable HTTP) and a plain **REST API**, returning compact JSON with the decisions, the tokens to apply, and the reasoning.

Humans only use the website to sign up, pay, create a key, and watch usage.

- Landing page with a live, unauthenticated tool call
- Dashboard: API key create/rotate, 14-day completed-call chart, plan, Stripe portal
- Docs generated from the live schemas (no drift)
- Stripe Checkout + Customer Portal + signed webhooks
- Supabase Postgres with RLS (or a zero-dependency local JSON store)
- Unit and integration tests: every tool schema, quota enforcement, cache accounting, the full subscription-status matrix, checkout money-path branches and concurrency, Stripe webhook watermark/ordering/lifecycle, MCP handshake, SSRF protection, unique SEO metadata and breadcrumbs, consent-gated analytics, first-call dedupe, health configuration warnings and the 404/500 shells

---

## The tools

| Tool | What it returns | Engine |
| --- | --- | --- |
| `pick_fonts` | Ranked Google Fonts pairings, full type scale, CSS vars, Tailwind config, rationale | Deterministic (49 pairs) |
| `pick_colors` | Semantic palette with measured WCAG 2.2 contrast, CSS vars, Tailwind config | Deterministic (39 palettes) |
| `optimize_copy` | Headlines / CTAs / value props / subheads by named framework, with rationale | Claude, formula fallback (68 formulas) |
| `choose_images` | Art direction, Unsplash + Pexels search URLs, alt text, generation prompt | Deterministic (19 niches + generic fallback) |
| `audit_page` | 0–100 CRO score across 6 categories, 34 checks, prioritized fixes | Deterministic |
| `get_layout_patterns` | Proven section order, copy notes, conversion tips, Tailwind markup | Deterministic (16 page types) |

Every successful response uses the same envelope:

```json
{
  "ok": true,
  "tool": "pick_fonts",
  "version": "2026-12-01",
  "data": { "…": "tool output" },
  "meta": {
    "cached": false,
    "latency_ms": 12,
    "tokens": 0,
    "model": null,
    "usage": { "plan": "free", "used": 12, "limit": 50, "remaining": 38, "basis": "quota", "window": "month", "resets_at": "…" },
    "request_id": "…"
  }
}
```

---

## Quickstart (no external services)

```bash
npm install
cp .env.example .env.local     # optional for a local run
npm run dev                    # http://localhost:3001
```

Without Supabase the app uses a JSON store under `.data/` and a **dev login** (email only, no email is sent). In production the JSON store is refused unless `ALLOW_LOCAL_STORE=true`, because a serverless filesystem is read-only and ephemeral. Without Stripe the pricing buttons explain that billing is unconfigured. Without Anthropic, `optimize_copy` uses curated formulas and says so in `notes`.

1. Open <http://localhost:3001/login>, enter any email, continue.
2. On the dashboard, click **Create API key** and copy the `tsk_live_…` value.
3. Try a call:

```bash
export TASTE_API_KEY=tsk_live_...
curl -s http://localhost:3001/api/v1/pick_fonts \
  -H "Authorization: Bearer $TASTE_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"vibe":"technical, editorial","industry":"developer tools","use_case":"landing"}'
```

Health and configuration probe: `GET /api/health`.

> Dev login is only active when `NODE_ENV !== "production"`, or when `ALLOW_DEV_AUTH=true`. Never set that in production.

---

## Environment

See `.env.example` for the full annotated list. Summary:

| Variable | Required | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_APP_URL` | **production** | Origin used in upgrade links, Stripe redirects and docs; set it before `next build` or canonicals/sitemap/OG URLs keep localhost |
| `AUTH_SECRET` | **production** | Signs session cookies. `openssl rand -base64 32` |
| `API_KEY_PEPPER` | production | Pepper for API key HMACs (falls back to `AUTH_SECRET`) |
| `ALLOW_DEV_AUTH` | never in prod | Enables email-only login outside dev |
| `ALLOW_LOCAL_STORE` | never on serverless | Permits the JSON store in production on a host with a persistent disk |
| `NEXT_PUBLIC_SUPABASE_URL` | **production** | Postgres + email OTP auth (health returns 503 without it) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | **production** | Supabase auth client (health returns 503 without it) |
| `SUPABASE_SERVICE_ROLE_KEY` | **production** | Server-side Postgres access; signup and the dashboard fail without it. Anon-key fallback is rejected by health |
| `ANTHROPIC_API_KEY` | optional | Enables Claude for `optimize_copy` |
| `ANTHROPIC_MODEL` | optional | Defaults to `claude-sonnet-5-5` (Sonnet 4.5 was retired 30 Nov 2026) |
| `STRIPE_SECRET_KEY` | optional | Enables billing |
| `STRIPE_WEBHOOK_SECRET` | with Stripe | Webhook signature verification |
| `STRIPE_PRICE_PRO` / `STRIPE_PRICE_BUILDER` | with Stripe | Recurring price ids |
| `DEMO_CALLS_PER_DAY` | optional | Public demo cap per IP (default 25) |

---

## Supabase (production DB + auth)

Production uses Supabase for Postgres and email auth. The complete sequence — project, every migration, the `{{ .Token }}` Magic Link template, custom SMTP, the three keys and the real-signup check — is **step 1 of [`LAUNCH_CHECKLIST.md`](LAUNCH_CHECKLIST.md)**, which is the single launch list; it is deliberately not duplicated here.

Check the migration contract locally, with no Supabase project or credentials, via `npm run db:verify`: every migration against real PostgreSQL through PGlite, plus the schema, RLS, lock-RPC, constraint and privilege checks. For a Supabase-backed local run, put the same three keys in `.env.local` and restart; `/api/health` should then report `storage: "supabase"`.

Database history: 0001 is the initial schema; 0002 adds webhook idempotency; 0003 adds the per-account Checkout lock; 0004 adds the webhook ordering watermark; 0005 adds the analytics consent flag and events table (RLS enabled, service-role only); 0006 adds the atomic monthly quota reservation RPC; 0007 adds the completed-call marker that activation and the recent-calls list require.

**Security model.** All writes use the service-role key from trusted server code only. RLS is enabled on every table with select-only policies scoped to the signed-in user (`users` by id, every other table by user_id), so the anon key cannot read another tenant's rows. `users` is read-only to clients — the service role owns email and billing identity — so a signed-in user cannot retarget `stripe_customer_id` or change their email through PostgREST. `cache` has RLS enabled with **no** policies — service role only. API keys are stored as HMAC-SHA256 digests; the plaintext is never persisted.

Auth uses Supabase email **one-time codes** (`signInWithOtp` + `verifyOtp`) rather than magic links: no redirect URL to configure and no PKCE verifier cookie. The checklist's Supabase step covers the required template edit and SMTP setup.

---

## Stripe

Setup — the two recurring prices, the four environment values, the webhook subscription and the Customer Portal — is in [`LAUNCH_CHECKLIST.md`](LAUNCH_CHECKLIST.md) §1 Billing, so there is one launch sequence. The webhook's behavior is described below.

The webhook verifies the raw body against the signature; a bad signature returns 400 so Stripe retries. Unhandled event types return 200 so it stops retrying. `past_due` keeps access while Stripe retries the card; `canceled`/`unpaid` drop to free.

**Plan changes never create a second subscription.** An active Pro customer upgrading to Builder gets a direct `subscriptions.update` price swap with proration — no Checkout, no second subscription, no dependency on portal configuration. Same-plan changes, downgrades and subscriptions that need payment attention open the Customer Portal instead. `canceled` and `incomplete_expired` subscriptions are terminal and allow a fresh Checkout; an `incomplete` subscription is recovered or cancelled first, never bypassed.

A successful upgrade is persisted immediately, so a paying customer never waits on webhook delivery for entitlement; the webhook confirms it. Only a **configured price id** grants a plan — subscription metadata is never a fallback, so an unknown price can never grant paid access.

An `incomplete` subscription is never bypassed with a fresh Checkout. Every unfinished attempt is reconciled: one open invoice is returned to finish paying, any other incomplete attempt is cancelled, and a paid invoice is left to settle rather than cancelled. The route then pages through Stripe's subscriptions and refuses Checkout while anything live remains. Upgrades change the existing subscription in place; open Checkout sessions are reused for the same plan, expired for another, and created under an account idempotency key so two clicks cannot open two sessions. The result is at most one live subscription per account.

Late events from an old subscription are ignored, and each subscription stores the `event.created` of the last applied webhook so a newer-but-delayed event still wins while an older one cannot overwrite it. Stripe event ids go through a two-phase claim in `stripe_events`: `processing` → handler → `done`. Duplicates are acknowledged without effect, a handler failure releases the claim so Stripe's retry runs, and a claim stuck for five minutes after a crash can be reclaimed. At-least-once delivery therefore cannot replay a checkout into a cancelled account, and a transient database error cannot silently drop a payment event.

---

## MCP setup

Endpoint: `{APP_URL}/api/mcp` — Streamable HTTP, stateless. Auth: `Authorization: Bearer tsk_live_…`.

**Claude Code**

```bash
claude mcp add --transport http taste https://YOUR-APP.vercel.app/api/mcp \
  --header "Authorization: Bearer $TASTE_API_KEY"
```

**Cursor** (`.cursor/mcp.json`) / **Claude Desktop** (developer config)

```json
{
  "mcpServers": {
    "taste": {
      "url": "https://YOUR-APP.vercel.app/api/mcp",
      "headers": { "Authorization": "Bearer tsk_live_YOUR_KEY" }
    }
  }
}
```

Older Claude Desktop builds that only support stdio servers can bridge with
`npx -y mcp-remote https://YOUR-APP.vercel.app/api/mcp --header "Authorization: Bearer tsk_live_…"`.

Verify the handshake without a client:

```bash
curl -s https://YOUR-APP.vercel.app/api/mcp \
  -H "Authorization: Bearer $TASTE_API_KEY" \
  -H "Content-Type: application/json" \
  -H "Accept: application/json, text/event-stream" \
  -d '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"curl","version":"1"}}}'
```

Then `tools/list` and `tools/call` with the same session-less POST.

---

## Discovery and CLI

Every capability is defined once in `src/lib/tools/` and exposed through four generated front doors:

- `GET /api/v1` — public catalogue: tool list, JSON Schemas, plans, rate costs, plan gates and examples.
- `GET /openapi.json` — OpenAPI 3.1 for every tool, including request examples and response schemas.
- `GET /llms.txt` — the agent-readable map of tools, endpoints, plans and examples.
- `node bin/taste.mjs` — a CLI that reads the catalogue instead of keeping its own tool list.

```bash
node bin/taste.mjs tools

TASTE_API_KEY=tsk_live_... node bin/taste.mjs call pick_fonts \
  --input '{"vibe":"technical, editorial","industry":"developer tools"}'

# Read a large body (for example audit_page HTML) from a file
TASTE_API_KEY=tsk_live_... node bin/taste.mjs call audit_page --input-file page.json
```

`--base-url` or `TASTE_BASE_URL` points the CLI at a deployment; the default is `http://localhost:3001`. The package also declares `bin.taste`, so `npm link` installs it as `taste`.

---

## Metering and caching

- **Free** 50 calls/month · **Pro $9** 2,000 · **Builder $29** 10,000 + unlimited `audit_page`.
- Monthly quotas are UTC calendar months, counted from billable `usage_logs` (a reservation holds its unit until it completes; a stranded hold also stays counted), and enforced **per account** across all of its keys (so rotation cannot reset a quota). Requests-per-minute limits are enforced per key. `meta.usage` labels the meter with `basis: "quota"` and `window: "month"`. Completed-call reports (the 14-day chart, and `usage.calls.summary`/`usage.calls.days` on `/api/v1/me`, with `days_window: 14` and `summary_window: "month"`) filter on `completed_at`; `usage.quota` is the cap.
- **Cache hits are free**: they are logged with `billable: false`, so repeat calls never consume quota. Deterministic tools cache 14–30 days, `audit_page` 1 hour, `optimize_copy` 7 days.
- Per-key rate limits: 30 / 120 / 300 requests per minute by plan. These are in-process; on multi-instance serverless the effective RPM is per instance. The monthly quota is the authoritative ceiling and is always consistent.
- When the quota is exhausted the API returns **429** with `code: "usage_limit_exceeded"` and an `upgrade` block whose `message` is written to be quoted by the agent. MCP returns the same payload with `isError: true`.

---

## Security

- API keys: HMAC-SHA256 with a server-side pepper, constant-time comparisons, prefix-only display. Rotation revokes immediately.
- Session cookies: HMAC-signed, `httpOnly`, `SameSite=Lax`, `Secure` in production, 30-day expiry.
- Stripe: raw-body signature verification; no secret reaches the client.
- Input: zod schemas on every tool; 1.1MB JSON body cap (4MB for MCP) so the 1MB `audit_page` HTML limit is reachable; 64KB cap on the public demo.
- SSRF: `audit_page` resolves DNS, rejects private/loopback/link-local ranges, **pins the validated IP for the actual connection** (no rebinding window), re-checks every redirect, refuses non-HTML, caps bodies at 600KB and times out at 8s.
- Same-origin checks on cookie-authenticated mutations (keys, login, checkout, portal).
- No secrets in client code: only `NEXT_PUBLIC_APP_URL` and the Supabase anon key are public.

---

## Tests

```bash
npm test          # full unit and integration suite
npm run typecheck
npm run lint      # ESLint 9 flat config (Next core-web-vitals + TypeScript)
# CI runs the same checks plus build and db:verify (.github/workflows/ci.yml)

# Browser, funnel and axe checks (build with the test origin first)
NEXT_PUBLIC_APP_URL=http://127.0.0.1:3101 npm run build
npm run test:e2e
npm run audit:a11y

# Lighthouse needs a production server already running on 3101
npm run audit:lighthouse
```

Coverage highlights:

- `tests/tools.test.ts` — every tool's output against its published zod schema, determinism, WCAG AA guarantees, audit scoring (good page > bad page, priorities reference real findings), layout aliases.
- `tests/usage.test.ts` — 51st call blocked with an upgrade payload, cache hits free, Builder unlimited audits, upgrade copy and reset dates, API key auth and revocation, rate limiting, SSRF refusal, and the quota `basis`/`window` labels.
- `tests/completion-recovery.test.ts` — a real store with injected write failures: a failed first write is retried; a write that commits but loses its response updates the same row; two lost responses still leave exactly one row and return a retryable 503; two failed writes return no 200 and leave the hold (quota over-count, never a hidden call).
- `tests/call-reporting.test.ts` — `/api/v1/me` keeps the monthly quota meter separate from completed calls, includes a completed call outside the 14-day window in the monthly summary and excludes it from `days`.
- `tests/stripe.test.ts` — signature verification (valid, tampered, missing, wrong secret), price→plan mapping, checkout linking, unpaid async checkout rejection, upgrades/downgrades, `past_due` retention in both legacy and current invoice shapes, one-off invoice isolation, watermark ordering, stale-event and replay protection, and a failure-injection test proving a transient error releases the claim so the retry applies the plan.
- `tests/plan-change.test.ts` — the full status matrix (`none`, `active`, `trialing`, `past_due`, `paused`, `unpaid`, `incomplete`, `incomplete_expired`, `canceled`) decides checkout / recover / in-place upgrade / portal, and only a terminal or absent subscription can ever start Checkout.
- `tests/portal-route.test.ts` — the dashboard portal shares one expiry/creation owner with the checkout flow: it closes open sessions before opening the portal, and returns typed 503s when Stripe is unavailable or billing is unconfigured.
- `tests/checkout-flow.test.ts` — the injected-Stripe money path: open-invoice recovery, never cancelling a paid/processing/open invoice, cancelling extra incomplete attempts, an orphan live subscription blocking Checkout, pagination, in-place upgrade persistence and watermark advance, expiring open sessions before any non-checkout action (including the dashboard portal), a final live-subscription check under the lock, open-session reuse/expiry, completed/expired replay handling, lock TTL, and concurrent requests creating exactly one session.
- `tests/mcp.test.ts` — `tools/list`, `tools/call`, usage-limit tool errors, validation errors.
- `tests/openapi.test.ts` / `tests/llms.test.ts` — every registry tool appears in both generated documents with its schemas, plan gate, rate cost and first example, and the routes serve the configured origin.
- `tests/cli.test.ts` — the CLI lists the catalogue, sends the bearer key and parsed or file-read input, and exits 2 for usage errors and 1 for API errors.
- `tests/preflight.test.ts` — production env audit and the deployed-origin gate, including OpenAPI and llms.txt.
- `tests/auth.test.ts` — signed session round-trip, tampering/expiry, key hashing.
- `tests/seo.test.ts` — unique titles/descriptions across every indexable page, canonical and sitemap coverage, breadcrumb and article schema.
- `tests/analytics.test.ts` — consent gating, event allowlist/property sanitisation, signup/first-call dedupe and the four-event funnel.
- `tests/analytics-route.test.ts` — the consent and browser-event routes reject missing consent and unknown event names, and a signed-out `upgrade_success` is ignored.
- `tests/error-states.test.ts` — the segment and root 500 shells render, show the digest and retry action, and never echo the internal error message.
- `tests/activation.test.ts` — the activation snippets use the registry's example (the curl body round-trips, a new key replaces both placeholders, apostrophes cannot break the shell command) and the live snapshot parser rejects contradictory or malformed payloads.
- `tests/activation-store.test.ts` — activation counts completed calls only: a quota reservation does not activate the panel or appear in the call summary and daily chart, `completeUsage` does, a released hold leaves it inactive, a cache hit is complete at insert, the marker survives a store reopen, and a row written before migration 0007 is backfilled on load.
- `tests/analytics.test.ts` also proves a failed consent write propagates so the banner can retry instead of claiming success.

---

## Launch status (2 December 2026; reviewed 3 December 2026)

Taste is **not deployed yet**: this checkout has no host token and no Supabase credentials. [`LAUNCH_CHECKLIST.md`](LAUNCH_CHECKLIST.md) is the single setup and verification sequence; it lists what is verified locally and what still needs real credentials (live Supabase Auth/PostgREST, a delivered OTP email, Stripe, Anthropic). The privacy copy is a product description, not legal advice: keep Stripe in test mode until a reviewed Terms page and a monitored mailbox exist.

**The committed tree is green for these local checks.** A fresh clone of the committed state with `npm ci` passes typecheck, lint, the full unit suite (286 tests in 24 files), the production build and Playwright (32/32), and `db:verify` is 61/61; the tree stays clean after the build. Live Supabase, Stripe and Anthropic checks still need real credentials (see [`LAUNCH_CHECKLIST.md`](LAUNCH_CHECKLIST.md)) and are not claimed green.

Re-run the database contract without any credentials: `npm run db:verify`.

---

## Deployment

Taste runs on any Node host; Vercel is the reference. The deploy sequence — environment values, the `NEXT_PUBLIC_APP_URL` build-time requirement, the deploy command, DNS and the post-deploy real-signup check — is **step 1 of [`LAUNCH_CHECKLIST.md`](LAUNCH_CHECKLIST.md)**, kept in one place so it cannot drift.

One command covers either side of the deploy: `npm run launch:check -- --env-file .env.production.local` audits the production values once the final origin is known, and `npm run launch:check -- --url https://YOUR-DOMAIN` verifies the live origin (health, canonical origin, security headers, sitemap/robots, sign-in page, dashboard redirect, catalogue, OpenAPI, llms.txt, REST and MCP auth gates, 404). It exits 1 on any failure and never prints a secret.

Runtime: Next.js 16.5, React 19.3, Zod 4.6. `npm audit --omit=dev` is clean; the `/api/v1` JSON schemas are generated with Zod's native converter.

---

## Dogfooding

The site's type pairing (`Space Grotesk` / `Inter`) and palette (`Signal Lime`) are generated by the product, not hand-picked. `npm run brand` runs `pick_fonts`, `pick_colors` and `optimize_copy` with a fixed brief and writes:

- `src/data/brand.generated.json` — the exact tool responses
- `src/app/brand.css` — CSS variables from the palette
- `tailwind.config.ts` consumes the same JSON

Changing the brief and re-running regenerates the whole visual system. The landing page also follows the `get_layout_patterns` section order for `saas_landing`.

---

## Project structure

Engineering docs: [`knowledge.md`](knowledge.md) — operating rules and repo facts; [`ARCHITECTURE.md`](ARCHITECTURE.md) — decisions, compliance and gaps; [`PLAN.md`](PLAN.md) — the current slice and blockers.

```
src/
  app/
    page.tsx                 landing (live demo, install, pricing, FAQ)
    pricing/                 pricing + billing FAQ
    login/                   email OTP / dev login
    dashboard/               key, usage, plan, portal
    docs/                    generated docs for every tool
    brand.css                AUTO-GENERATED palette + fonts
    api/
      v1/route.ts            public tool catalogue
      v1/[tool]/route.ts      REST tool execution
      openapi.json/route.ts   generated OpenAPI 3.1
      llms.txt/route.ts       generated agent map
      v1/me/route.ts          account + usage snapshot
      mcp/route.ts            Streamable HTTP MCP endpoint
      keys/…                  create / rotate
      auth/…                  login / logout
      stripe/…               checkout / portal / webhook
      demo/[tool]/route.ts    unauthenticated landing demo
      health/route.ts         config probe
  components/                landing, dashboard and form UI
  data/                      font pairs, palettes, layouts, copy formulas, brand
  lib/
    tools/                   schemas, registry, executor, tool handlers, examples
    store/                   Store interface + Supabase & JSON adapters
    billing/                 Stripe client + webhook handler
    auth/                    session signing + Supabase OTP
    api/                     envelope, auth, HTTP helpers
    usage.ts                 quotas, upgrade payloads
    wcag.ts                  contrast maths
    fetch-safe.ts            SSRF-safe fetcher
supabase/migrations/             0001 init, 0002 webhook events, 0003 checkout lock, 0004 event watermark, 0005 analytics, 0006 quota reservation, 0007 completed calls
bin/taste.mjs                    CLI over the public catalogue
tests/
scripts/generate-brand.ts
scripts/preflight*.mjs           npm run launch:check (env, origin, CLI facade)
scripts/verify-migrations.mjs    npm run db:verify (Postgres migration + RLS checks)
```

---

## Licence

Proprietary. All rights reserved.
