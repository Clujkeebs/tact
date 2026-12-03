# Taste

**Design and conversion intelligence for AI agents.** Six tools that let a coding agent make a page look designed and convert better — exposed over **MCP** (Streamable HTTP) and a plain **REST API**, returning compact JSON with the decisions, the tokens to apply, and the reasoning.

Humans only use the website to sign up, pay, create a key, and watch usage.

- Landing page with a live, unauthenticated tool call
- Dashboard: API key create/rotate, 14-day usage chart, plan, Stripe portal
- Docs generated from the live schemas (no drift)
- Stripe Checkout + Customer Portal + signed webhooks
- Supabase Postgres with RLS (or a zero-dependency local JSON store)
- 99 tests: every tool schema, quota enforcement, cache accounting, the full subscription-status matrix, checkout money-path branches and concurrency, Stripe webhook watermark/ordering/lifecycle, MCP handshake, SSRF protection

---

## The six tools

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
    "usage": { "plan": "free", "used": 12, "limit": 50, "remaining": 38, "resets_at": "…" },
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
| `NEXT_PUBLIC_APP_URL` | recommended | Origin used in upgrade links, Stripe redirects and docs |
| `AUTH_SECRET` | **production** | Signs session cookies. `openssl rand -base64 32` |
| `API_KEY_PEPPER` | production | Pepper for API key HMACs (falls back to `AUTH_SECRET`) |
| `ALLOW_DEV_AUTH` | never in prod | Enables email-only login outside dev |
| `ALLOW_LOCAL_STORE` | never on serverless | Permits the JSON store in production on a host with a persistent disk |
| `NEXT_PUBLIC_SUPABASE_URL` | optional | Enables Postgres + email OTP auth |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | optional | Supabase auth client |
| `SUPABASE_SERVICE_ROLE_KEY` | optional | Server-side Postgres access |
| `ANTHROPIC_API_KEY` | optional | Enables Claude for `optimize_copy` |
| `ANTHROPIC_MODEL` | optional | Defaults to `claude-sonnet-5-5` (Sonnet 4.5 was retired 30 Nov 2026) |
| `STRIPE_SECRET_KEY` | optional | Enables billing |
| `STRIPE_WEBHOOK_SECRET` | with Stripe | Webhook signature verification |
| `STRIPE_PRICE_PRO` / `STRIPE_PRICE_BUILDER` | with Stripe | Recurring price ids |
| `DEMO_CALLS_PER_DAY` | optional | Public demo cap per IP (default 25) |

---

## Supabase (production DB + auth)

1. Create a project at <https://supabase.com>.
2. Run all four migrations in order: [`0001_init.sql`](supabase/migrations/0001_init.sql), [`0002_stripe_events.sql`](supabase/migrations/0002_stripe_events.sql), [`0003_checkout_locks.sql`](supabase/migrations/0003_checkout_locks.sql), then [`0004_last_event_at.sql`](supabase/migrations/0004_last_event_at.sql) (or `supabase db push`). 0002 adds webhook idempotency; 0003 adds the per-account Checkout lock; 0004 adds the webhook ordering watermark.
3. Copy the project URL, anon key and service-role key into `.env.local`.
4. Restart. `/api/health` should report `"storage": "supabase"` and `"auth": "supabase"`.

**Security model.** All writes use the service-role key from trusted server code only. RLS is enabled on every table with select-only policies scoped to the signed-in user (`users` by id, every other table by user_id), so the anon key cannot read another tenant's rows. `users` is read-only to clients — the service role owns email and billing identity — so a signed-in user cannot retarget `stripe_customer_id` or change their email through PostgREST. `cache` has RLS enabled with **no** policies — service role only. API keys are stored as HMAC-SHA256 digests; the plaintext is never persisted.

Auth uses Supabase email **one-time codes** (`signInWithOtp` + `verifyOtp`) rather than magic links: no redirect URL to configure and no PKCE verifier cookie. Configure custom SMTP in Supabase before real traffic — the built-in sender is heavily rate-limited.

---

## Stripe

1. Create two recurring prices: **Pro $9/month**, **Builder $29/month**.
2. Set `STRIPE_SECRET_KEY`, `STRIPE_PRICE_PRO`, `STRIPE_PRICE_BUILDER`.
3. Add a webhook endpoint: `{APP_URL}/api/stripe/webhook`, subscribed to:
   - `checkout.session.completed`
   - `customer.subscription.created`
   - `customer.subscription.updated`
   - `customer.subscription.deleted`
   - `invoice.payment_failed`
4. Copy the signing secret into `STRIPE_WEBHOOK_SECRET`.
5. Enable the **Customer Portal** in the Stripe dashboard (Settings → Billing → Customer portal). The dashboard's "Manage billing" button opens it.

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

## Metering and caching

- **Free** 50 calls/month · **Pro $9** 2,000 · **Builder $29** 10,000 + unlimited `audit_page`.
- Monthly quotas are UTC calendar months, counted from billable `usage_logs`, and enforced **per account** across all of its keys (so rotation cannot reset a quota). Requests-per-minute limits are enforced per key.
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
npm test          # 99 tests
npm run typecheck
```

Coverage highlights:

- `tests/tools.test.ts` — every tool's output against its published zod schema, determinism, WCAG AA guarantees, audit scoring (good page > bad page, priorities reference real findings), layout aliases.
- `tests/usage.test.ts` — 51st call blocked with an upgrade payload, cache hits free, Builder unlimited audits, upgrade copy and reset dates, API key auth and revocation, rate limiting, SSRF refusal.
- `tests/stripe.test.ts` — signature verification (valid, tampered, missing, wrong secret), price→plan mapping, checkout linking, unpaid async checkout rejection, upgrades/downgrades, `past_due` retention in both legacy and current invoice shapes, one-off invoice isolation, watermark ordering, stale-event and replay protection, and a failure-injection test proving a transient error releases the claim so the retry applies the plan.
- `tests/plan-change.test.ts` — the full status matrix (`none`, `active`, `trialing`, `past_due`, `paused`, `unpaid`, `incomplete`, `incomplete_expired`, `canceled`) decides checkout / recover / in-place upgrade / portal, and only a terminal or absent subscription can ever start Checkout.
- `tests/portal-route.test.ts` — the dashboard portal shares one expiry/creation owner with the checkout flow: it closes open sessions before opening the portal, and returns typed 503s when Stripe is unavailable or billing is unconfigured.
- `tests/checkout-flow.test.ts` — the injected-Stripe money path: open-invoice recovery, never cancelling a paid/processing/open invoice, cancelling extra incomplete attempts, an orphan live subscription blocking Checkout, pagination, in-place upgrade persistence and watermark advance, expiring open sessions before any non-checkout action (including the dashboard portal), a final live-subscription check under the lock, open-session reuse/expiry, completed/expired replay handling, lock TTL, and concurrent requests creating exactly one session.
- `tests/mcp.test.ts` — `tools/list`, `tools/call`, usage-limit tool errors, validation errors.
- `tests/auth.test.ts` — signed session round-trip, tampering/expiry, key hashing.

---

## Launch status (2 December 2026)

**Earlier development-worktree verification (initial ship; not committed HEAD):** The current committed tree is not green; see the clean-checkout audit in `PROGRESS.md`.

- 99 tests in 8 files, `npx tsc --noEmit`, `npm run build` and `node scripts/smoke.mjs` (35/35) on a clean server.
- Landing, `/docs`, `/dashboard` and `/pricing` render without horizontal overflow at 1440px and 390px.
- JSON-store sign-up → API-key rotation → REST calls → usage dashboard (billable vs cached) works end to end.
- Billing branches run against an injected Stripe: status matrix, recovery, paid/processing invoices, in-place upgrade, unknown prices, webhook watermark, retries and concurrent checkout.

**Requires real credentials before charging anyone:**

- Supabase: apply migrations 0001–0006 and verify RLS, OTP login and the `claim_checkout_lock` function on PostgreSQL.
- Stripe test mode: two recurring prices, webhook events, Customer Portal, a real Checkout, an in-place upgrade, and a cancelled-subscription replay. The lock SQL has not run against Postgres here.
- Anthropic: a live `optimize_copy` call with the configured Sonnet model.
- Vercel: environment variables, `/api/health` showing `storage: "supabase"`, `stripe: true`, `claude: true`, and the production-domain smoke test.

Work through [`LAUNCH_CHECKLIST.md`](LAUNCH_CHECKLIST.md) for the exact steps.

---

## Deployment (Vercel)

1. Push the repo and import it in Vercel. Framework preset: Next.js.
2. Add the environment variables above (Production + Preview). `AUTH_SECRET` and `API_KEY_PEPPER` are required.
3. Deploy. The MCP and REST endpoints are ordinary Node route handlers — no separate service is needed, so Railway is unnecessary unless you want to host the app outside Vercel (`next start` works there too).
4. Set the Stripe webhook URL to the production domain and re-run the health check.
5. Verify:
   ```bash
   curl -s https://YOUR-APP.vercel.app/api/health
   curl -s -X POST https://YOUR-APP.vercel.app/api/v1/pick_colors \
     -H "Authorization: Bearer $TASTE_API_KEY" -H "Content-Type: application/json" \
     -d '{"mood":"calm, premium","scheme":"dark"}'
   ```
6. Publish `LAUNCH_CHECKLIST.md` as an issue and work through it.

---

## Dogfooding

The site's type pairing (`Space Grotesk` / `Inter`) and palette (`Signal Lime`) are generated by the product, not hand-picked. `npm run brand` runs `pick_fonts`, `pick_colors` and `optimize_copy` with a fixed brief and writes:

- `src/data/brand.generated.json` — the exact tool responses
- `src/app/brand.css` — CSS variables from the palette
- `tailwind.config.ts` consumes the same JSON

Changing the brief and re-running regenerates the whole visual system. The landing page also follows the `get_layout_patterns` section order for `saas_landing`.

---

## Project structure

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
    tools/                   schemas, registry, executor, six tools, examples
    store/                   Store interface + Supabase & JSON adapters
    billing/                 Stripe client + webhook handler
    auth/                    session signing + Supabase OTP
    api/                     envelope, auth, HTTP helpers
    usage.ts                 quotas, upgrade payloads
    wcag.ts                  contrast maths
    fetch-safe.ts            SSRF-safe fetcher
supabase/migrations/             0001 init, 0002 webhook events, 0003 checkout lock, 0004 event watermark
tests/
scripts/generate-brand.ts
```

---

## Licence

Proprietary. All rights reserved.
