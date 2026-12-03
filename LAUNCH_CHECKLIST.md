# Taste — launch checklist

This is the single setup and verification sequence. Work top to bottom; each line is verifiable.

**Verified locally without external credentials:** the full test suite, `npx tsc --noEmit`, fresh `npm run build`, 26/26 Playwright tests, 13 axe pages with zero violations, Lighthouse 97–98 performance / 100 accessibility / 100 SEO, `node scripts/smoke.mjs` 35/35, no overflow at 1440/390, and sign-up → API key → usage on the JSON store. Billing branches are covered with an injected Stripe client. `npm run db:verify` executes every migration in order against a real PostgreSQL engine (PGlite) with Supabase's `auth.uid()` and roles stubbed, then runs the schema contract checks: every table and column the health probe expects, RLS per-user isolation, `claim_checkout_lock` fresh/concurrent/expired, check constraints, dedupe uniqueness, cascades and function privileges. It needs no Supabase project or credentials.

**These results are from the development worktree, not committed HEAD.** A clean detached checkout of the shipping commit fails typecheck, lint, one SSRF unit test, the production build and Playwright, as the 3 December audit in `PROGRESS.md` records; the unit suite there is 105/106, while `db:verify` (60/60) and both quota proofs pass. Re-run this section against the commit you intend to ship.

**Not verified — requires real credentials:** Supabase's PostgREST/Auth endpoints, a delivered sign-in email, OTP login, and every live Stripe and Anthropic item below, including a real Checkout/upgrade/webhook replay and a live Claude call. The 500 components have render tests, but the real Next boundary is not triggered by the browser suite.

## 0. Host and launch blockers

- **No public deployment exists yet.**
- **Target a Node host (Vercel is the natural fit); do not use Freebuff Sites for this app.** It needs a Node runtime — `audit_page` pins DNS through an `undici` dispatcher, and that SSRF protection does not survive a Workers runtime — plus a Postgres/Supabase database rather than D1/R2. The account's 6/6 Sites quota and its paused allowance do not affect a Vercel deployment.
- **Supabase is required in production.** Without it, `/api/health` returns 503 and signup, the dashboard and the public demo cannot work. Do not set `ALLOW_DEV_AUTH` or `ALLOW_LOCAL_STORE` on a serverless host to bypass this.
- **Keys alone are not enough for sign-in.** `signInWithOtp` sends the **Magic Link** email template, whose stock body contains only `{{ .ConfirmationURL }}` — add `{{ .Token }}` or the email arrives with a link and no code. Connect custom SMTP as well: the built-in sender is rate-limited, only delivers to project team members, and newer projects keep the template editor locked until SMTP is configured. Until both are done, every signup dead-ends at "check your email".
- **Production dependency audit is clean:** after the Next 16.5 / React 19.3 / Zod 4.6 migration, `npm audit --omit=dev` reports 0 vulnerabilities. Re-run it before every deploy; the dev-only toolchain is audited separately.
- **Set `NEXT_PUBLIC_APP_URL` before `next build`.** Canonicals, sitemap, robots, docs examples and root metadata are baked into static output at build time. Setting it only at runtime leaves `http://localhost:3001` in those files.

## 1. Configuration, deploy and first signup

**Values the operator must supply:** `VERCEL_TOKEN` (or an interactive `npx vercel login`), `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` (anon/publishable) and `SUPABASE_SERVICE_ROLE_KEY` (service-role/secret). `AUTH_SECRET` and `API_KEY_PEPPER` are generated at deploy time; `NEXT_PUBLIC_APP_URL` is the final HTTPS origin.

**Where they go:** in this Freebuff workspace, **Settings → Project settings → Secrets** (saved values reach the next turn's commands). On a host you operate yourself, the Vercel project's Environment Variables, set for Production *and* Preview. Never commit them or paste them into chat.

### Supabase (the only hard dependency)

- [ ] Create the project and wait for it to finish provisioning
- [ ] **SQL Editor** → paste the entire output of `npm run db:print` (all migrations, in order) → **Run**. Expect "Success. No rows returned". Do not paste one file at a time out of order.
- [ ] **Authentication → Email Templates → Magic Link**: add `{{ .Token }}`, e.g. `Your Taste sign-in code: {{ .Token }}`. The stock template only contains `{{ .ConfirmationURL }}`, so without this the email has no code.
- [ ] **Authentication → SMTP Settings**: connect a real provider (Resend, Postmark, SES…). The built-in sender only emails project team members and is rate-limited; if the template editor is locked, connect SMTP first.
- [ ] Copy **Project URL**, the **anon/publishable** key and the **service-role/secret** key
- [ ] Leave **Authentication → Email OTP length** at its default (6 or 8 digits); the form accepts either

### App environment (set before the first deploy)

- [ ] Create or link the Vercel project first: `npx vercel link --yes --project taste` (add `--scope <team>` if you belong to more than one). Without this the CLI names the project after the workspace folder.
- [ ] `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` set for **Production and Preview** on the Vercel project. Freebuff Secrets only feed the agent's shell; the running app reads the Vercel project's values, so the agent copies them there before deploying.
- [ ] `AUTH_SECRET` and `API_KEY_PEPPER` set to two different 32+ character random values (`openssl rand -base64 32`); the agent can generate these at deploy time. Generate once and reuse them on every deploy: rotating `API_KEY_PEPPER` revokes every existing API key.
- [ ] `NEXT_PUBLIC_APP_URL` points at the final production origin only — HTTPS, no path, query or trailing slash. With no custom domain it is unknown until the first deploy, so it is set in *Deploy and verify* once the project URL is printed.
- [ ] `ALLOW_DEV_AUTH` and `ALLOW_LOCAL_STORE` are **unset** in production
- [ ] Stripe and Anthropic are **optional for the first deploy**. Set them before charging or before promising live AI calls; `stripe: true` and `claude: true` appear in health only once configured.
- [ ] Anthropic (optional): set `ANTHROPIC_API_KEY` and the exact `ANTHROPIC_MODEL`, run one live `optimize_copy` call, and set a spend cap in the Anthropic console

### Deploy and verify

- [ ] `VERCEL_TOKEN` is available (or authenticate with `npx vercel login`); commercial use needs a Vercel Pro plan. This checkout has no Git remote, so deploy from the CLI.
- [ ] **First deploy without a custom domain:** `npx vercel deploy --prod --yes` publishes the linked project and prints its `*.vercel.app` URL. The first build may contain localhost or VERCEL_URL values; the next build fixes them.
- [ ] Set `NEXT_PUBLIC_APP_URL` to that origin, then audit every production value before the real build: put them in `.env.production.local` (git-ignored, also loaded by Next in production) and run `npm run launch:check -- --env-file .env.production.local`. It fails on a missing or non-HTTPS origin, a short or development `AUTH_SECRET`, an incomplete Supabase pair, a partial Stripe setup, or `ALLOW_DEV_AUTH`/`ALLOW_LOCAL_STORE` left on, and it never prints a secret value.
- [ ] Deploy again with the origin set: `npx vercel deploy --prod --yes`. If you already know the final domain, audit before the first deploy and deploy once.
- [ ] `GET /api/health` returns 200 with `ok: true`, `storage: "supabase"`, `auth: "supabase"` — it returns 503 without a database, `AUTH_SECRET`, or a Supabase anon key in production, and when dev auth is enabled in production:

```bash
curl -s https://YOUR-DOMAIN/api/health | jq
```

- [ ] Post-deploy gate: `npm run launch:check -- --url https://YOUR-DOMAIN`. It checks health (200, Supabase storage and auth, no warnings), the baked canonical origin, security headers, sitemap/robots, the sign-in page, the dashboard redirect, the JSON catalogue, `/openapi.json`, `/llms.txt`, the REST and MCP auth gates, and the 404. Fix anything it names before inviting users.
- [ ] Sign up for real on the deployed origin: request a code, confirm the email contains a numeric code (not just a link), verify it, create an API key, then make one REST call **and** one MCP `tools/call`. This is the only check covering Supabase Auth, the template, SMTP and the PostgREST store together; health alone does not.

```bash
export TASTE_API_KEY=tsk_live_...
curl -s -X POST https://YOUR-DOMAIN/api/v1/pick_colors \
  -H "Authorization: Bearer $TASTE_API_KEY" -H "Content-Type: application/json" \
  -d '{"mood":"calm, premium","scheme":"dark"}'

curl -s https://YOUR-DOMAIN/api/mcp \
  -H "Authorization: Bearer $TASTE_API_KEY" \
  -H "Content-Type: application/json" \
  -H "Accept: application/json, text/event-stream" \
  -d '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"launch-check","version":"1"}}}'
```

- [ ] If a new-format `sb_secret_…` key returns 401 from PostgREST, put the legacy `service_role` JWT (Project Settings → API → JWT settings) in `SUPABASE_SERVICE_ROLE_KEY` and redeploy.
- [ ] Point DNS at the host, force HTTPS and one canonical host (apex or `www`, not both), set `NEXT_PUBLIC_APP_URL` to that origin and redeploy so canonicals, the sitemap and OG URLs are rebuilt.
- [ ] If Stripe is configured, set the webhook URL to the production domain.

### Billing (optional until you charge)

- [ ] Create two recurring prices: **Pro $9/month** and **Builder $29/month**
- [ ] Set `STRIPE_SECRET_KEY`, `STRIPE_PRICE_PRO` and `STRIPE_PRICE_BUILDER` for Production and Preview, then redeploy
- [ ] Add webhook `{NEXT_PUBLIC_APP_URL}/api/stripe/webhook` subscribed to `checkout.session.completed`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted` and `invoice.payment_failed`
- [ ] Copy the signing secret into `STRIPE_WEBHOOK_SECRET` and redeploy
- [ ] Enable the **Customer Portal** (Stripe → Settings → Billing → Customer portal); the dashboard's "Manage billing" button opens it

## 2. Security and local checks

- [ ] `npm test` green, `npm run typecheck` clean, `npm run build` clean, `npm run test:e2e` 26/26, `npm run audit:a11y` clean (13 pages) and `npm run db:verify` passes
- [ ] `node -v` reports 24.x, matching `.nvmrc` and `engines`, so local, CI and Vercel run the same major
- [ ] `.vercelignore` excludes `.data/`, `.logs/`, `.next/`, test output and env files, so a CLI deploy cannot upload local state
- [ ] Once the workflow is committed, CI runs those same commands (including `npm run db:verify`) on every push; `.github/workflows/ci.yml` is development-worktree only today
- [ ] No secrets in `git grep -nE "sk_(live|test)_|tsk_live_|whsec_"` output
- [ ] `.env.local` and `.data/` are git-ignored
- [ ] Sign in as two real accounts: each dashboard and `/api/v1/me` shows only its own key, usage and plan (live PostgREST RLS; `db:verify` simulates the policies but cannot prove the deployed project)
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
- [ ] A real signup email contains a numeric code (not just a link); entering it signs in; a wrong or expired code shows an error; the field accepts the project's configured code length
- [ ] Sign out clears the session; `/dashboard` redirects to `/login?next=/dashboard`
- [ ] Mobile: landing, pricing, docs, dashboard, blog and SEO pages usable at 375px with no horizontal overflow
- [ ] A missing URL renders the designed 404; a forced server error renders the designed 500 with its retry action. If the host serves that page with HTTP 200, add `X-Robots-Tag: noindex` at the proxy
- [ ] Audit the site itself: `audit_page({"url":"https://YOUR-DOMAIN"})` scores ≥ 80

## 5. SEO and analytics

- [ ] All 11 indexable URLs have a unique title, description and canonical; `/login` and `/dashboard` are `noindex`
- [ ] `sitemap.xml` lists the 11 URLs and `robots.txt` points at it; both use the production origin
- [ ] Search Console/Bing sitemap submitted; Breadcrumb and Article rich results validate; OG preview renders
- [ ] Every post links to relevant SEO pages and every SEO page links back into the blog and docs
- [ ] Lighthouse on the deployed origin: performance ≥ 90, accessibility 100, SEO 100 on `/`, `/pricing`, a post and an SEO page
- [ ] Consent declined: signup and a tool call create **no** analytics rows and the browser sends no event
- [ ] Consent allowed: exactly one `signup`, one `first_api_call`, one `upgrade_click` and one `upgrade_success`; a second call does not duplicate `first_api_call`
- [ ] Turning consent off in the footer stops events; the account flag suppresses server events from agent calls
- [ ] `analytics_events` and `cache` have RLS enabled with no client policies; only the service role can read them

## 6. Launch content and legal

- [ ] **Gate:** Stripe live mode stays off until the Terms page below exists and `privacy@taste.example` is replaced with a monitored mailbox; test mode is fine before that
- [ ] Replace the footer "Built with Taste" copy if the brand brief changes (`npm run brand`)
- [ ] Support email or contact path is live and monitored
- [ ] `/privacy` is linked in the footer; replace `privacy@taste.example` with a monitored mailbox and fill in the legal entity, address, jurisdiction, host and Supabase region
- [ ] A reviewed **Terms of Service** page exists and is linked in the footer (required for Stripe and for trust; not yet built); add a Data Processing Agreement/subprocessor list if selling to businesses
- [ ] A monitored support address is published (the pricing page promises email support)
- [ ] Privacy and consent copy reviewed for the jurisdictions you sell into; analytics retention period set
- [ ] Status/health URL is reachable
- [ ] Define and test account deletion: keys, subscription and usage cascade; analytics events keep their counters with `user_id` set null; billing records may be retained

## 7. Go-to-market (first MRR)

- [ ] Post the "why agents need a design API" teardown in 2 communities where agents are built (r/mcp, Hacker News Show HN)
- [ ] Ship a 60-second screen recording: Cursor → `pick_fonts` → page restyled → `audit_page` score
- [ ] Add a public demo link to the MCP server directories (Smithery, mcp.so, Claude Code examples)
- [ ] Publish one comparison page: "Taste vs prompting vs a design system" with real numbers from cached calls
- [ ] Set up a weekly usage email: signups, calls, cache hit rate, conversion to Pro
- [ ] Instrument checkout → activation (first tool call) and report it weekly

## 8. Post-launch watchlist (first 7 days)

- [ ] 5xx rate < 0.5%; inspect `/api/health` and platform logs daily
- [ ] Claude spend per day < $5 at current volume; if higher, check cache hit rate first
- [ ] Stripe webhook failure count = 0
- [ ] Quota-limit 429s reviewed: are they upgrade intent or runaway loops?
- [ ] Time to first successful call from signup < 5 minutes (watch the funnel)
- [ ] Error tracking and uptime monitoring watch `/api/health`; alerts fire on Stripe webhook failures, the 5xx rate and database backup failures
