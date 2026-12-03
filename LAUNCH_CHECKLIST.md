# Taste — launch checklist

Work top to bottom. Each line is verifiable; nothing here is aspirational.

**Earlier development-worktree verification (initial ship, not committed HEAD):** 99 tests, `npx tsc --noEmit`, a fresh `npm run build`, `node scripts/smoke.mjs` 35/35, no overflow at 1440/390, and sign-up → API key → usage on the JSON store. Billing branches are covered with an injected Stripe client. A clean detached checkout of the current shipping commit fails typecheck, lint, the unit suite, the build and Playwright; see the clean-checkout audit in `PROGRESS.md`.

**Not verified — requires real credentials:** every live Supabase, Stripe and Anthropic item below, including applying migrations 0001–0004, OTP login, the Postgres lock RPC, a real Checkout/upgrade/webhook replay, and a live Claude call.

## 1. Configuration

- [ ] `AUTH_SECRET` set to 32+ random chars (`openssl rand -base64 32`) in production
- [ ] `API_KEY_PEPPER` set to a different 32+ random value
- [ ] `NEXT_PUBLIC_APP_URL` points at the production domain (no trailing slash)
- [ ] `ALLOW_DEV_AUTH` is **unset** in production
- [ ] Supabase URL, anon key and service-role key set; all four migrations applied (0001–0004)
- [ ] `ANTHROPIC_API_KEY` set; `ANTHROPIC_MODEL` matches an available Sonnet model
- [ ] `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRICE_PRO`, `STRIPE_PRICE_BUILDER` set
- [ ] Stripe Customer Portal enabled in the dashboard
- [ ] `GET /api/health` returns `ok: true`, `storage: "supabase"`, `auth: "supabase"`, `stripe: true`, `claude: true` (and would return 503 without a database in production)

```bash
curl -s https://YOUR-DOMAIN/api/health | jq
```

## 2. Security

- [ ] `npm test` green (99 tests) and `npm run typecheck` clean
- [ ] No secrets in `git grep -nE "sk_(live|test)_|tsk_live_|whsec_"` output
- [ ] `.env.local` and `.data/` are git-ignored
- [ ] `users` is read-only to clients: a signed-in `PATCH /rest/v1/users?id=eq.<id>` changing `email` or `stripe_customer_id` is rejected (401/403) or affects 0 rows (no `users_update_own` policy; UPDATE revoked from `anon`/`authenticated`)
- [ ] `audit_page` refuses `http://127.0.0.1`, `http://169.254.169.254` and `file://` in production
- [ ] Rotating a key invalidates the old one immediately (dashboard → Rotate → old key returns 401)
- [ ] A Stripe webhook with a tampered body returns 400
- [ ] Session cookie is `HttpOnly`, `Secure`, `SameSite=Lax` in production
- [ ] Rate limiting verified: >30 requests/min on Free returns 429 with `Retry-After`

## 3. Billing

- [ ] Test-mode purchase of Pro completes and the dashboard shows Pro within 10 seconds
- [ ] `checkout.session.completed` and `customer.subscription.updated` appear in the Stripe webhook log with 200s
- [ ] Pro→Builder upgrade swaps the price in place: one Stripe subscription, prorated invoice, no Checkout screen; any open Checkout session for the account is closed first
- [ ] Builder plan shows `audit_page` unlimited in `/api/v1/me`
- [ ] Customer portal opens from the dashboard; downgrade/cancel takes effect at period end, and any open Checkout session for the account is closed first
- [ ] Replaying the same `checkout.session.completed` event id does not reactivate a cancelled plan
- [ ] Starting Checkout with an `incomplete` subscription returns its open invoice (or cancels the dead attempt) instead of creating a second subscription
- [ ] Two incomplete subscriptions: only one payment link is returned, the other is cancelled
- [ ] An `incomplete` subscription whose invoice is already paid is never cancelled; Checkout stays blocked while it settles
- [ ] Two simultaneous Checkout clicks create only one Stripe Checkout session (one may receive `checkout_in_progress`); the lock clears after the request
- [ ] A manually created Stripe subscription with an unknown price id leaves the account on Free
- [ ] A forced webhook handler failure (bad DB permissions) returns 500 and the Stripe retry applies the event
- [ ] A newer subscription event delivered late still applies; an older one does not overwrite it
- [ ] Failed payment keeps access but shows `past_due` (test both the legacy and current Stripe invoice shapes)
- [ ] Exhaust a Free account (50 calls), confirm the 429 body contains the upgrade URL and message
- [ ] Confirm a cache hit does **not** increment `used`

## 4. Product QA

- [ ] Landing page loads in under 1.5s on a cold cache and the demo returns real JSON
- [ ] Demo rate limit holds (25/IP/day by default)
- [ ] Every tool called once over REST with the documented example body
- [ ] `GET /api/v1` lists all six tools with schemas
- [ ] `/docs` examples render and match the live responses
- [ ] MCP `initialize` + `tools/list` + `tools/call` succeed from Claude Code **and** Cursor
- [ ] Unknown MCP tool name returns an error, not a crash
- [ ] Dashboard chart updates after calls; per-tool breakdown matches
- [ ] Sign out clears the session; `/dashboard` redirects to `/login?next=/dashboard`
- [ ] Mobile: landing, pricing, docs and dashboard usable at 390px
- [ ] Audit the site itself: `audit_page({"url":"https://YOUR-DOMAIN"})` scores ≥ 80

## 5. Launch content

- [ ] Replace the footer "Built with Taste" copy if the brand brief changes (`npm run brand`)
- [ ] Support email or contact path is live and monitored
- [ ] Privacy and terms pages exist (required for Stripe and for trust) — add links to the footer
- [ ] Status/health URL is reachable
- [ ] `README.md` deployment section matches the actual host

## 6. Go-to-market (first MRR)

- [ ] Post the "why agents need a design API" teardown in 2 communities where agents are built (r/mcp, Hacker News Show HN)
- [ ] Ship a 60-second screen recording: Cursor → `pick_fonts` → page restyled → `audit_page` score
- [ ] Add a public demo link to the MCP server directories (Smithery, mcp.so, Claude Code examples)
- [ ] Publish one comparison page: "Taste vs prompting vs a design system" with real numbers from cached calls
- [ ] Set up a weekly usage email: signups, calls, cache hit rate, conversion to Pro
- [ ] Instrument checkout → activation (first tool call) and report it weekly

## 7. Post-launch watchlist (first 7 days)

- [ ] 5xx rate < 0.5%; inspect `/api/health` and platform logs daily
- [ ] Claude spend per day < $5 at current volume; if higher, check cache hit rate first
- [ ] Stripe webhook failure count = 0
- [ ] Quota-limit 429s reviewed: are they upgrade intent or runaway loops?
- [ ] Time to first successful call from signup < 5 minutes (watch the funnel)
