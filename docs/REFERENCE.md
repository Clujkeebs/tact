# Tact reference

The full technical reference. The front page is [README.md](../README.md); running your own copy is [SELF_HOSTING.md](../SELF_HOSTING.md).

## Why it exists

- An agent forgets your rules after a few compactions.
- The skills you installed never fire.
- Lessons get written down and never read again.
- Dozens of servers are loaded and nobody knows which ones earn their place.

Tact does not write your code, draw your logo or design your page. Your agent does. Tact makes it do the job your way, every time.

## Connect it in two minutes

**Claude Code, with the plugin.** No key to paste:

```
/plugin marketplace add clujkeebs/tact
/plugin install tact@tact
```

Then run `/mcp` and sign in.

**Claude Code, without the plugin:**

```bash
claude mcp add --transport http tact https://www.tactmcp.com/mcp
```

Run `/mcp` to sign in, or add `--header "Authorization: Bearer YOUR_KEY"` with a key from the dashboard.

**Grok Build (the app that was Cursor until 30 November 2026):** choose Add to Cursor at https://www.tactmcp.com/go?client=cursor and sign in. No key.

**VS Code:** choose Add to VS Code at https://www.tactmcp.com/go?client=vscode and sign in. No key.

**Codex and any MCP client:** copy the snippet from https://www.tactmcp.com/docs.

Then paste this as your first prompt:

> Call Tact setup with the MCP servers, skills, plugins and connectors you have installed. From now on, start every task with Tact start and end it with Tact finish. First task: <what you want done>.

Free: 50 calls a month. Pro: $7 a month. Builder: $19 a month. A run is one call.

## What it does

The loop is start, work, finish.

| When | Tool | What happens |
| --- | --- | --- |
| Once per client | `setup` | You list your MCP servers, skills, plugins and connectors. Tact maps them to what they can do, flags overlaps and gaps, and tracks which ones get used. Free. |
| First, on every task | `start` | Returns the rules and lessons that apply, the skills to follow (yours and Tact's), which of your installed tools to use and what is missing, a plan with checks, and the definition of done. One call from the monthly quota. |
| In between | none | Your agent does the work. |
| Last, also when it failed | `finish` | Records the outcome, what worked, what went wrong and what fixed it. The next start begins with that lesson. Free. |
| Any time | `save_skill`, `remember` | Keep a way of doing a job, or one rule, preference or lesson. start hands both back when they apply. Free. |

What it manages:

- **Skills:** yours (`save_skill`) and the built-in library (`find_skills`, `get_skill`).
- **Servers, plugins and connectors:** `setup` records what you have installed, and `find_mcp_servers` searches the official MCP Registry when something is missing.
- **Rules and memory:** `remember`, `recall` and `forget`, and `export_rules` to write them into the rules file your client reads.
- **Design:** `design_page`, `pick_fonts`, `pick_colors`, `get_layout_patterns`, `optimize_copy`, `choose_images`, `design_logo` (a brief and a review of the mark your agent draws) and `make_creatives`.
- **Plans and checks:** `review_plan`, mission mode (`start_mission`, `next_step`), `audit_page`, `verify_fix`, `check_sources`, and checkpoints for long jobs. In a mission, a page step counts as done only when the audit grades it B or better.

A lean endpoint, `https://www.tactmcp.com/mcp?tools=lean`, exposes six tools instead of the full list: start, finish, setup, remember, save_skill and one `use` tool that reaches everything else.

Studio is a shared editor where you and your agent work on the same page, starting from an audited template or from your own site with `remix_site`.

Questions: hello@tactmcp.com. Support: support@tactmcp.com.

---

## About this repository

This is the full source of the hosted service: a Next.js app with the MCP server, REST API, website and tests.

Humans only use the website to sign up, pay, create a key, and watch usage.

- Landing page with a live, unauthenticated tool call
- Template library: **3,072 generated, audit-gated pages** across 16 page types and eight art directions (each a different layout, with its own graphics, photography and motion), each with a live preview, HTML download and its own page
- Studio: shared page editing where you and your agent work on the same Postgres-backed project, with a version history
- Remix: rebuild a public page as a Tact template in a chosen style, then keep editing it in Studio
- Guided prompts, reprompting and saved prompts for agents
- Dashboard: API key create/rotate, 14-day completed-call chart, plan, Stripe portal
- Docs generated from the live schemas (no drift)
- Stripe Checkout + Customer Portal + signed webhooks
- First-touch campaign attribution and a tested paid-ads operator (plan, exports, guardrails, decisions)
- Postgres with RLS and per-user row ownership (Postgres on Railway in production, Supabase supported) or a zero-dependency local JSON store
- Unit and integration tests: every tool schema, quota enforcement, cache accounting, the full subscription-status matrix, checkout money-path branches and concurrency, Stripe webhook watermark/ordering/lifecycle, MCP handshake, SSRF protection, unique SEO metadata and breadcrumbs, consent-gated analytics, first-call dedupe, health configuration warnings and the 404/500 shells

---

## The tools

**The run loop and the tools that manage the agent** are MCP only and are listed in `src/lib/mcp/workspace-catalogue.ts`. All of them are free to call except `start`, which costs one call from the monthly quota.

| Tool | What it does |
| --- | --- |
| `start` | Opens a task: rules, lessons, skills, which installed tools to use, a plan with checks, the definition of done |
| `finish` | Closes a task: outcome, what worked, what went wrong and the fix, what the user corrected |
| `setup` | Records the servers, skills, plugins and connectors a client has installed, once per client |
| `save_skill` | Keeps a way of doing a job so start hands it back for the same kind of job |
| `remember`, `recall`, `forget`, `export_rules` | The account's memory, and the rules file written from it |
| `marketing_plan` | One marketing plan every connected assistant follows: product, offer, campaigns, drafts, the user's approvals and results. It never posts or spends |
| `double_check` | Compares the agent's reading of a request, a risky action or a draft reply with the user's words, rules and the evidence. Stores nothing |
| `digest_text` | Cuts a long document, transcript, log, test run, JSON or diff down to what matters, with sections readable word for word |
| `find_skills`, `get_skill` | The skills library: yours and the built-in ones |
| `find_mcp_servers`, `check_sources` | Search the official MCP Registry; confirm a quote is on the page it is cited from |
| `review_plan`, `start_mission`, `next_step` | Check a plan before work starts; run a goal one checked step at a time |
| `save_checkpoint`, `load_checkpoint`, `context_budget` | Carry a long job across compactions and sessions |
| `waiting_on_user` | What only the user can do. The reminder comes back in every reply until they do it, say later or say stop |
| `open_asks` | Everything the user asked for that is not done yet, per project; closes or reopens an ask with a reason |
| `tact_guide` | The map of Tact: each need, the tools that answer it and the order to call them in |
| `session_check` | Called by a client's hooks, not by the agent: ties a session to its run, holds a turn while asks are open, reloads them after a compaction |
| `list_templates`, `create_project`, `remix_site`, `list_projects`, `get_project`, `update_project`, `export_project` | Studio: a page you and your agent edit together |

**Digesting a long text over REST**

`digest_text` is also at `POST /api/v1/digest_text` with an API key, so a script can send a log or document without an agent. It is free. The body takes the same fields as the MCP tool, with up to 400,000 characters of `text`. Documents and transcripts are kept for 24 hours, 8 per account. Send `"keep": false` to store nothing. An account can make 240 digest calls an hour over MCP and REST together. Every other endpoint keeps its own smaller body limit.

```sh
jq -Rs '{text: ., purpose: "why the build failed"}' build.log | curl https://www.tactmcp.com/api/v1/digest_text \
  -H "Authorization: Bearer $TACT_API_KEY" -H 'Content-Type: application/json' -d @-
```

**Keeping a long job in the right project**

Pass the same `project` to `start` and `save_checkpoint`. For example, save a billing task with `{"project":"atlas","name":"atlas-billing","goal":"Fix invoice rounding"}`. The next `start` for Atlas can suggest that job even though the goal omits the project name. An older checkpoint without a project can still match by name or goal. Mentioning the checkpoint name in a request brings it to the front.

Checkpoint names are account-wide. Saving the same name again replaces the previous save, so use distinct names across projects. You can always call `load_checkpoint` with the name directly.

When a job stops partway through, call `finish` with `outcome` set to `partial`, a summary of completed work, and an ordered `left` list. For example, after building the billing API, save `["Render invoices", "Check currency formatting"]`. A request to “continue the billing dashboard” can then surface the summary and up to three unfinished items in `handoff` for seven days, including on the same client. A project check-in shows the first unfinished item. Omit the project for an account-wide check-in.

**Automatic prompt optimization**

Try [the browser optimizer](https://www.tactmcp.com/prompts) without an account. Enter a request, inspect the detected constraints and copy the prompt. The optimizer uses local rules. It only sees the text you enter.

In MCP, `start` can return `optimized_prompt` alongside the original contract. Automatic mode covers requests of three words or more, skipping check-ins, tuning, loops and continuations. Above 600 characters Tact returns a compact goal with selected constraints. Use `optimize_prompt: true` for the full prompt or `false` to omit it. The model calling the tool already has the original request. Treat the optimized version as guidance and honor the original instructions if they differ. A request to edit a prompt leaves the embedded job untouched. A request for social drafts ends at copy review without requesting publishing access.

### Compare website designs before building

[Redesign](https://www.tactmcp.com/redesign) previews the same brand, headline and button in Editorial, Index and Cinema. Use the Reference library to choose sources, then copy a comparison prompt or choose one direction and download its `DESIGN.md`. The sample photography and layouts are local. Changing a checkbox changes the brief. It does not import external designs.

Ask `start` to “Show three distinct visual directions for a coffee website before building.” The response includes `design.directions` and `design.references` with one role per gallery. Adapt each concept to the user’s goal, show a tradeoff and a mobile treatment, then wait for the user to choose. A regular website build asking for design references keeps its execution plan. A post shared for evaluation keeps the example prompt separate from the task.

The same workflow is available as `design_directions` through MCP `prompts/get` or the REST prompt endpoint. Supply `product` and optionally `audience` and `keep`.

```sh
curl https://www.tactmcp.com/api/v1/prompts/design_directions \
  -H 'Content-Type: application/json' \
  -d '{"arguments":{"product":"A coffee subscription","audience":"home brewers","keep":"the logo"}}'
```

The six directories cover visual systems (Refero Styles), interaction (React Bits), scroll motion (Scrolltide), page structure (Landingfolio), navigation (Navbar Gallery) and calls to action (CTA Gallery). Only cite material you could inspect. Some libraries include paid content.

### Checking a draft

On [/prompts](https://www.tactmcp.com/prompts), choose **Check a reply** and **Try a sample answer**. Paste a revision to compare its score. Typed prompts and answers stay in the tab. Speak uses the browser’s speech service, which may process audio online.

In MCP, `start.response_checks` lists up to eight measurable requirements when detected. For example, “Write exactly 2 bullets under 5 words each. No hashtags.” produces three checks. An agent can pass a non-sensitive draft (up to 12,000 characters) to `finish` with the run token from `start`.

```json
{
  "run": "<run from start>",
  "outcome": "done",
  "summary": "Drafted two launch bullets",
  "response_text": "- Try the optimizer\n- Check a reply #launch"
}
```

The hashtag fails. With `recorded: false` and `needs: "revision"`, follow `response_check.prompt` and submit the corrected text on the same run. A failed check leaves the run open. Repeating the same misses with identical measurements or failing a third time returns `stop`. Report unresolved issues as `partial` or get clarification. After a failed check, omitting the draft cannot close the run as done.

Checks count whitespace-separated words, Unicode code points and bullet lines. Use a dash for each bullet or a blank line between separate posts. Links count as typed. Phrase checks ignore case. JSON must parse without surrounding commentary. A pass covers only the listed checks. Verify accuracy and intent separately. Tact omits `response_text` from the run log, which keeps extracted request rules and retry measurements. Avoid including draft content in summaries.


**Search and answer discovery**

`design_page` returns `discovery` with a suggested indexing policy, schema type and a page-specific question to answer. Supply `canonical_url` when you know the final URL. `export_project` takes that same optional field and writes the canonical link, social URL and WebPage JSON-LD into its HTML. Give the HTML to `audit_page` to inspect the canonical, robots meta restrictions, adjacent question and answer pairs, dated bylines, absolute reference links and JSON-LD parsing errors in `discovery`. These are HTML observations. Check HTTP headers, robots.txt, actual indexing and source quality separately. No result promises ranking or citation.

**Quick questions and reviewed missions**

A short question gets a one-step answer prompt. For “Should I use SQLite or Postgres for a small local app and why?”, Tact asks for the deciding tradeoff and when the choice would change. A long dictated request can produce a shorter goal. Keep the original request available to check constraints and exact names.

For a complex implementation, `start` can add two reviews before the report. Set `review` to `true` on `start` or `start_mission` to request these checks explicitly, or to `false` for the standard plan. For example, call `start` with the following input.

```json
{"request":"Implement CSV import for invoices","project":"atlas","kind":"feature","review":true}
```

1. Follow `plan.first.prompt`, then call `next_step` after each step. Use the newest returned mission token every time. The executor makes changes and runs the checks.
2. At `review_scope`, the requirements reviewer checks the original request. The regression reviewer checks a boundary case and existing behavior. Each works read-only against the same revision.
3. In a single chat, report each pass separately with `outcome` set to `done` and a concrete observation in `note`. Use `failed` with a reproducible finding for a problem. If the client supports parallel agents and the user permits them, the coordinator can dispatch the two prompts under `step.reviewers` and submit both results together. Tact supplies the prompts and tracks the steps. The client runs the agents.

A paired call to `next_step` can look like this. Replace the token and observations with the actual results.

```json
{
  "mission": "<current mission token>",
  "outcome": "done",
  "evidence": {
    "reviews": {
      "requirements": {"verdict": "pass", "note": "A valid upload produced one invoice."},
      "regressions": {"verdict": "changes", "note": "An empty file produced a blank invoice."}
    }
  }
}
```

Here `done` means both reviews finished. The second finding triggers a repair. Follow the returned prompt, rerun verification, and review the changed result again. A repeated finding or a third repair request stops the loop with `needs_user`. Save the latest token with `save_checkpoint` to resume mid-repair. After verification and both checks pass, `verified_repair` pairs the finding with the executor’s fix and Tact updates the project lesson. Tact relies on the client’s reported results, so include what you actually ran and observed.

**The design tools** are served over MCP and REST from one registry, `src/lib/tools/index.ts`.

| Tool | What it returns | Engine |
| --- | --- | --- |
| `pick_fonts` | Ranked Google Fonts pairings, full type scale, CSS vars, Tailwind config, rationale | Deterministic |
| `pick_colors` | Semantic palette with measured WCAG 2.2 contrast, CSS vars, Tailwind config | Deterministic |
| `optimize_copy` | Headlines, CTAs, value props and subheads by named framework, with rationale | Language model, formula fallback |
| `choose_images` | Art direction, Unsplash and Pexels search URLs, alt text, generation prompt | Deterministic |
| `audit_page` | A score from 0 to 100 across six categories, with prioritised fixes | Deterministic |
| `verify_fix` | Before and after audit diff: score change, resolved, persisting and new findings | Deterministic |
| `plan_site` | Pages to build, a setup checklist with pass or fail checks, and the owner's part | Deterministic |
| `audit_seo` | Grade for search, answer engines and AI citations, and what to fix first | Fetches the page, robots.txt and llms.txt when given a URL |
| `make_seo_files` | robots.txt, sitemap.xml, llms.txt, head tags and JSON-LD from the facts you pass | Deterministic |
| `plan_post` | A brief for a blog post: format, titles, outline, proof each section needs | Deterministic |
| `grade_post` | A draft marked line by line, with the first fixes to make | Deterministic |
| `make_image_prompt` | A finished image prompt, variations, an edit pattern and checks for the result | Deterministic |
| `plan_game` | Core loop, first version, engine, starting tuning numbers, build steps with playtests | Deterministic |
| `review_diff` | Findings in a diff with file, line and fix, what to run, and a commit message | Deterministic, never cached |
| `match_writing_style` | How a person writes, measured from samples, and where a draft does not sound like them | Deterministic, never cached |
| `compare_products` | True totals, unit prices, real or fake discounts, a pick and what would change it | Deterministic, never cached |
| `get_layout_patterns` | Section order for a page type, copy notes, Tailwind markup | Deterministic |
| `design_page` | One complete page spec: page grid and regions, layout, type scale, WCAG palette, spacing tokens, form and section classes, hero art direction | Deterministic |
| `design_logo` | A brief for the mark your agent draws, a review of that mark, and the logo files built around it | Deterministic |
| `make_creatives` | Social and ad images as SVG at each placement's size, from your copy and your own mark | Deterministic |

Every successful response uses the same envelope:

```json
{
  "ok": true,
  "tool": "pick_fonts",
  "version": "2026-12-03",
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

## Design references, Studio and remix

**Design references.** See [the review procedure](reference-review.md). Generated template pages are retired. Old template HTML and REST listings return 410. The legacy `list_templates` tool returns an empty retirement notice. Existing Studio documents keep their saved content.

**Studio is the shared workspace.** A project is one `PageDoc` in Postgres (`projects`, migration `0012_projects.sql`) with a version and an activity feed. A person edits it at `/studio/{id}` with a live preview; their agent edits the same project over MCP. Both send small patches (`src/lib/projects/patch.ts`), the server applies each patch to the latest version and retries a version conflict, so edits to different fields both land. Every path is allow-listed and the result is re-validated before it is saved.

**Remix.** `remix_site` (MCP), `POST /api/v1/projects/remix` and the Studio form read a page with the same SSRF-safe fetcher as `audit_page`, keep its own words and structure, and rebuild it as an editable project in a new style. It never copies scripts, markup or images, and it drops a section rather than inventing content for it. Pass `reference_url` (say `https://www.apple.com`) to borrow a site's look: `src/lib/projects/reference.ts` reads design traits only — light or dark, colour family, type class, corner radius, hero style and section order — and never the reference's words, images or logo. With no page yet, pass `business` (name, description, optional offers, steps and FAQs) instead of `url`. The result includes `image_briefs`: prompts for the hero and detail photographs, which an agent with an image tool can generate and set with `update_project` (`images.hero`, `images.detail`). Rate limit: 20 an hour.

**Agent tools over MCP** (unmetered, scoped to the key's account): `list_templates`, `create_project`, `remix_site`, `list_projects`, `get_project`, `update_project`, `export_project`.

---

## Quickstart (no external services)

```bash
npm install
cp .env.example .env.local     # optional for a local run
npm run dev                    # http://localhost:3001
```

With no database configured, a local run uses a JSON store under `.data/` and a **dev login** (email only, no email is sent). In production the JSON store is refused unless `ALLOW_LOCAL_STORE=true`, because a serverless filesystem is read-only and ephemeral. Production uses Postgres: set `DATABASE_URL` (or `POSTGRES_URL`) and sign-in becomes email + password; `npm run db:migrate` applies the migrations (the Vercel `vercel-build` also runs it). Supabase remains a supported adapter when its three variables are set. For a private hosted preview without an identity provider, set `TACT_ACCESS_CODE` (16+ characters) and `ALLOW_LOCAL_STORE=true` on a host with a persistent disk: sign-in asks for an email and that shared code, with no email sent. This is a beta gate, not a substitute for per-user sign-in. Without Stripe the pricing buttons explain that billing is unconfigured. Without Anthropic, `optimize_copy` uses curated formulas and says so in `notes`.

1. Open <http://localhost:3001/login>, enter any email, continue.
2. On the dashboard, click **Create API key** and copy the `tct_live_…` value.
3. Try a call:

```bash
export TACT_API_KEY=tct_live_...
curl -s http://localhost:3001/api/v1/pick_fonts \
  -H "Authorization: Bearer $TACT_API_KEY" \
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
| `TACT_ACCESS_CODE` | private preview | Shared sign-in code (16+ chars) for a hosted beta without Supabase; not a substitute for per-user email verification |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase path | Postgres + email OTP auth when Supabase is the backend; not used by the Postgres and password deployment |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase path | Supabase auth client; not used by the Postgres and password deployment |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase path (or `DATABASE_URL`) | Server-side Supabase access. The production deployment uses `DATABASE_URL` instead |
| `DATABASE_URL` | **production** (or Supabase) | Plain Postgres such as Neon. Enables the Postgres store and email + password sign-in; `npm run db:migrate` (run by `vercel-build`) applies the schema |
| `ANTHROPIC_API_KEY` | optional | Enables Claude for `optimize_copy` |
| `ANTHROPIC_MODEL` | optional | Defaults to `claude-sonnet-5-5` (Sonnet 4.5 was retired 30 Nov 2026) |
| `STRIPE_SECRET_KEY` | optional | Enables billing |
| `STRIPE_WEBHOOK_SECRET` | with Stripe | Webhook signature verification |
| `STRIPE_PRICE_PRO` / `STRIPE_PRICE_BUILDER` | with Stripe | Recurring price ids |
| `DEMO_CALLS_PER_DAY` | optional | Public demo cap per IP (default 25) |

---

## Supabase (optional DB + auth)

Production uses Postgres on Railway with email + password sign-in; Supabase remains a supported alternative (Postgres + email codes). The complete sequence (project, every migration, the `{{ .Token }}` Magic Link template, custom SMTP, the three keys and the real-signup check) is **step 1 of [`LAUNCH_CHECKLIST.md`](../LAUNCH_CHECKLIST.md)**, which is the single launch list; it is deliberately not duplicated here.

Check the migration contract locally, with no Supabase project or credentials, via `npm run db:verify`: every migration against real PostgreSQL through PGlite, plus the schema, RLS, lock-RPC, constraint and privilege checks. For a Supabase-backed local run, put the same three keys in `.env.local` and restart; `/api/health` should then report `storage: "supabase"`.

Database history: 0001 is the initial schema; 0002 adds webhook idempotency; 0003 adds the per-account Checkout lock; 0004 adds the webhook ordering watermark; 0005 adds the analytics consent flag and events table (RLS enabled, service-role only); 0006 adds the atomic monthly quota reservation RPC; 0007 adds the completed-call marker that activation and the recent-calls list require; 0008 adds the deletion tombstone; 0009 adds password sign-in; 0010 adds first-touch campaign attribution.

**Security model.** All writes use the service-role key from trusted server code only. RLS is enabled on every table with select-only policies scoped to the signed-in user (`users` by id, every other table by user_id), so the anon key cannot read another tenant's rows. `users` is read-only to clients — the service role owns email and billing identity — so a signed-in user cannot retarget `stripe_customer_id` or change their email through PostgREST. `cache` has RLS enabled with **no** policies — service role only. API keys are stored as HMAC-SHA256 digests; the plaintext is never persisted.

Auth uses Supabase email **one-time codes** (`signInWithOtp` + `verifyOtp`) rather than magic links: no redirect URL to configure and no PKCE verifier cookie. The checklist's Supabase step covers the required template edit and SMTP setup.

---

## Stripe

Setup — the two recurring prices, the four environment values, the webhook subscription and the Customer Portal — is in [`LAUNCH_CHECKLIST.md`](../LAUNCH_CHECKLIST.md) §1 Billing, so there is one launch sequence. The webhook's behavior is described below.

The webhook verifies the raw body against the signature; a bad signature returns 400 so Stripe retries. Unhandled event types return 200 so it stops retrying. `past_due` keeps access while Stripe retries the card; `canceled`/`unpaid` drop to free.

**Plan changes never create a second subscription.** An active Pro customer upgrading to Builder gets a direct `subscriptions.update` price swap with proration — no Checkout, no second subscription, no dependency on portal configuration. Same-plan changes, downgrades and subscriptions that need payment attention open the Customer Portal instead. `canceled` and `incomplete_expired` subscriptions are terminal and allow a fresh Checkout; an `incomplete` subscription is recovered or cancelled first, never bypassed.

A successful upgrade is persisted immediately, so a paying customer never waits on webhook delivery for entitlement; the webhook confirms it. Only a **configured price id** grants a plan — subscription metadata is never a fallback, so an unknown price can never grant paid access.

An `incomplete` subscription is never bypassed with a fresh Checkout. Every unfinished attempt is reconciled: one open invoice is returned to finish paying, any other incomplete attempt is cancelled, and a paid invoice is left to settle rather than cancelled. The route then pages through Stripe's subscriptions and refuses Checkout while anything live remains. Upgrades change the existing subscription in place; open Checkout sessions are reused for the same plan, expired for another, and created under an account idempotency key so two clicks cannot open two sessions. The result is at most one live subscription per account.

Late events from an old subscription are ignored, and each subscription stores the `event.created` of the last applied webhook so a newer-but-delayed event still wins while an older one cannot overwrite it. Stripe event ids go through a two-phase claim in `stripe_events`: `processing` → handler → `done`. Duplicates are acknowledged without effect, a handler failure releases the claim so Stripe's retry runs, and a claim stuck for five minutes after a crash can be reclaimed. At-least-once delivery therefore cannot replay a checkout into a cancelled account, and a transient database error cannot silently drop a payment event.

---

## MCP setup

Production endpoint: `https://www.tactmcp.com/mcp`. On any deployment it is `{APP_URL}/mcp`, also served at `{APP_URL}/api/mcp`. Streamable HTTP, stateless. Auth: an OAuth sign-in, or `Authorization: Bearer tct_live_…`.

**Claude Code, with the plugin** (the first way to install; the plugin lives in `claude-plugin/` and the marketplace file in `.claude-plugin/marketplace.json`)

```
/plugin marketplace add clujkeebs/tact
/plugin install tact@tact
```

Then `/mcp` to sign in.

**Claude Code, without the plugin**

```bash
claude mcp add --transport http tact https://www.tactmcp.com/mcp
# or, with a key instead of the sign-in:
claude mcp add --transport http tact https://www.tactmcp.com/mcp \
  --header "Authorization: Bearer $TACT_API_KEY"
```

**Grok Build** (`.cursor/mcp.json`) / **Claude Desktop** (developer config)

```json
{
  "mcpServers": {
    "tact": {
      "url": "https://www.tactmcp.com/mcp",
      "headers": { "Authorization": "Bearer tct_live_YOUR_KEY" }
    }
  }
}
```

Older Claude Desktop builds that only support stdio servers can bridge with
`npx -y mcp-remote https://www.tactmcp.com/mcp --header "Authorization: Bearer tct_live_…"`.

Verify the handshake without a client:

```bash
curl -s https://www.tactmcp.com/mcp \
  -H "Authorization: Bearer $TACT_API_KEY" \
  -H "Content-Type: application/json" \
  -H "Accept: application/json, text/event-stream" \
  -d '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"curl","version":"1"}}}'
```

Then `tools/list` and `tools/call` with the same session-less POST.

---

### Sign in with OAuth

Clients that connect to remote MCP servers by signing in (no pasted key) work against the same `/mcp` endpoint:
OAuth 2.1 authorization code with PKCE, dynamic client registration at `/api/oauth/register`, discovery at
`/.well-known/oauth-protected-resource` and `/.well-known/oauth-authorization-server`. The user approves on
`/oauth/authorize`; connected apps are listed on the dashboard and can be disconnected at once. Access tokens last an
hour, refresh tokens 60 days (single-use, rotated). State lives in the cache table, so there is no migration. Code:
`src/lib/oauth/`.

### Memory, plan review and rules

`recall`, `remember` and `forget` keep a private per-account memory (rules, preferences, stack, brand facts,
permissions, lessons). `review_plan` challenges a plan before work starts and `export_rules` writes the memory into
the client's rules file. Failed mission steps save a lesson automatically. Code: `src/lib/agent/memory.ts`.

## Logos, creatives, waitlist and operator view

- **`design_logo`** (`src/lib/tools/design-logo.ts`): a logo coach. The first call returns `brief` (`logo-brief.ts`): notes on the name, three directions, clichés to avoid and construction rules. Send the mark the agent drew as `mark_svg` and `logo-review.ts` checks it against nine gates read from the markup, strips anything unsafe, and the tool builds the lockups, app icon, favicon and one-colour file around it with the name outlined in the real typeface (`logo-type.ts`). Tact returns no artwork of its own: without a mark the response is the brief and nothing drawn.
- **`make_creatives`** (`make-creatives.ts`): SVG creatives at each placement's exact size (OG, X, LinkedIn, Instagram square/story, Reddit, Google Display 300×250/728×90/160×600); headline fitted inside the safe zone, subhead dropped rather than overlapped; checks for contrast, length and truncation; copy only from the caller's words. `npm run ads:export` uses it to draw Tact's own Reddit and social creatives into `ads/out/creatives/`.
- **Live demo** (`src/components/live-demo.tsx`, `demo-results.tsx`): Logo, Creatives, Fonts, Colour and Audit tabs on `/api/demo/*`, rendered visually (SVG via `<img>` data URLs, never injected), with downloads, copy-as-curl and the audit's `meta.reprompt`.
- **Leads** (migration `0012_leads.sql`): the paid-plan waitlist on `/pricing` (while checkout is closed) and the `/contact` form post to `/api/leads` (same-origin, honeypot, 5 per 10 minutes per address); waitlist rows are unique per email. `/admin` and `/api/admin/leads` (JSON, CSV with formula-injection guard, status toggle) are visible only to admins: the owner account (built in, `OWNER_EMAIL` in `src/lib/support.ts`) plus any `ADMIN_EMAILS`. The public contact address is hello@tactmcp.com. Admins are also on the Builder plan without a subscription, their tool calls are recorded but never count against the monthly cap, and they get 500 Studio projects and 200 remixes an hour. Leads under a deleted account's email are deleted with it.
- **Pages:** `/about`, `/contact`, `/security`, `/logo-coach` (the old `/logo-maker` address redirects), `/ad-creative-generator`; the footer links every public page and endpoint.

## Prompts, reprompting and saved prompts

Agents do better with a brief than with a bare tool list, so Tact ships one for each common job. `src/lib/prompts/library.ts` is the registry. `run` comes first: setup if this client has not done it, start with the task as written, follow what comes back, finish at the end. The others are `mission_mode`, `build_landing_page`, `waitlist_page`, `redesign_page`, `fix_audit_findings`, `brand_system`, `brand_identity`, `launch_creatives`, `conversion_copy` and `reprompt`. Each names the tools to call in order (with argument names a test checks against the real schemas), a definition of done and the no-invented-proof rules. They are MCP prompts (slash commands in Claude Code, e.g. `/mcp__tact__waitlist_page`), REST at `GET /api/v1/prompts` and `POST /api/v1/prompts/{name}`, and the `/prompts` page.

**Reprompting** (`src/lib/prompts/reprompt.ts`) turns an `audit_page` or `verify_fix` result, or a Tact error body, into the next instruction: up to five findings in priority order, a check per fix, and a status (`done`, `retry`, `revert`, `fix_input`, `escalate`) with a three-attempt budget. It rides on those tools' envelopes as `meta.reprompt` and is also `POST /api/v1/reprompt`. Deterministic, free, per-IP limited (60/min).

**Saved prompts** are full stack: `saved_prompts` table (migration `0011_saved_prompts.sql`), `listSavedPrompts`/`upsertSavedPrompt`/`deleteSavedPrompt` on all three stores, session routes `/api/prompts` (same-origin, `private, no-store`), the dashboard's "Your prompts" panel, and MCP/REST exposure to the owner's key as `my_<name>`. 50 per account, 8,000 characters each, deleted with the account.

The product **changelog** lives in `src/data/changelog.ts` and renders `/changelog`, `/changelog.xml` (RSS) and `CHANGELOG.md` (`npm run changelog`; a test fails when the file is stale).

## Discovery and CLI

Every capability is defined once in `src/lib/tools/` and exposed through four generated front doors:

- `GET /api/v1` — public catalogue: tool list, JSON Schemas, plans, rate costs, plan gates and examples.
- `GET /openapi.json` — OpenAPI 3.1 for every tool, including request examples and response schemas.
- `GET /llms.txt` — the agent-readable map of tools, endpoints, plans and examples.
- `node bin/tact.mjs` — a CLI that reads the catalogue instead of keeping its own tool list.
- [Bounded local intake and GitHub, GitLab or Bitbucket reads](scoped-reads.md)

```bash
node bin/tact.mjs tools
# Read recent unfinished work without starting a Tact run
node bin/tact.mjs work --json

TACT_API_KEY=tct_live_... node bin/tact.mjs call pick_fonts \
  --input '{"vibe":"technical, editorial","industry":"developer tools"}'

# Read a large body (for example audit_page HTML) from a file
TACT_API_KEY=tct_live_... node bin/tact.mjs call audit_page --input-file page.json
```

`tact work` uses your existing `TACT_API_KEY` to read the account’s retained, ranked open, partial, failed, and saved work from `GET /api/v1/work`. It does not start or close a run or deduct a call. It is not a complete historical task list.

`--base-url` or `TACT_BASE_URL` points the CLI at a deployment; the default is `http://localhost:3001`. The package also declares `bin.tact`, so `npm link` installs it as `tact`.

---

## Metering and caching

- **Free** 50 calls/month · **Pro $7** 2,000 · **Builder $19** 10,000 + unlimited `audit_page`.
- Monthly quotas are UTC calendar months, counted from billable `usage_logs` (a reservation holds its unit until it completes; a stranded hold also stays counted), and enforced **per account** across all of its keys (so rotation cannot reset a quota). Requests-per-minute limits are enforced per key. `meta.usage` labels the meter with `basis: "quota"` and `window: "month"`. Completed-call reports (the 14-day chart, and `usage.calls.summary`/`usage.calls.days` on `/api/v1/me`, with `days_window: 14` and `summary_window: "month"`) filter on `completed_at`; `usage.quota` is the cap.
- **Cache hits are free**: they are logged with `billable: false`, so repeat calls never consume quota. Deterministic tools cache 14–30 days, `audit_page` and `verify_fix` 1 hour, `optimize_copy` 7 days.
- Per-key rate limits: 30 / 120 / 300 requests per minute by plan. These are in-process; on multi-instance serverless the effective RPM is per instance. The monthly quota is the authoritative ceiling and is always consistent.
- When the quota is exhausted the API returns **429** with `code: "usage_limit_exceeded"` and an `upgrade` block whose `message` is written to be quoted by the agent. MCP returns the same payload with `isError: true`.

---

## Security

- API keys: HMAC-SHA256 with a server-side pepper, constant-time comparisons, prefix-only display. Rotation revokes immediately.
- Session cookies: HMAC-signed, `httpOnly`, `SameSite=Lax`, `Secure` in production, 30-day expiry.
- Stripe: raw-body signature verification; no secret reaches the client.
- Input: zod schemas on every tool; 1.1MB JSON body cap (4MB for MCP, and for `verify_fix`'s two inline snapshots) so the 1MB `audit_page` HTML limit is reachable; 64KB cap on the public demo.
- SSRF: `audit_page` and `verify_fix` resolve DNS, rejects private/loopback/link-local ranges, **pins the validated IP for the actual connection** (no rebinding window), re-checks every redirect, refuses non-HTML, caps bodies at 600KB and times out at 8s.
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

- `tests/brand.test.ts` — the site's tokens are the product: the entire committed brand JSON and CSS equal a fresh build from the committed brief (palette, type scale, spacing/container/radii and section order), and the palette is still WCAG AA.
- `tests/tools.test.ts` — every tool's output against its published zod schema, determinism, WCAG AA guarantees, audit scoring (good page > bad page, priorities reference real findings), layout aliases.
- `tests/design-page.test.ts` — the composition contract: the spec parses its own published schema, is deterministic, and its font, palette and section order match `pick_fonts`, `pick_colors` and `get_layout_patterns` for the same brief; every CSS variable its classes reference is defined and the spacing values match the structured scale; page-level placement is asserted for docs, dashboard, checkout and the PDP; form and prose classes are checked; the Tailwind roles and 4px spacing scale are complete; hero-only imagery matches `choose_images`; unknown page types are reported as `none` instead of hidden; `max_sections` truncates and says so; `base_color` derives and stays at AA; light and dark differ; and the registry example runs and validates.
- `tests/e2e/design-render.spec.ts` — the render proof: builds docs, dashboard, checkout, PDP, single-column and unknown-type output, compiles the returned `tokens.css` and Tailwind theme with the repo's Tailwind/PostCSS, renders the returned `page.wrapper`, `page.grid` and section classes in Chromium, checks that every `page.regions` entry resolves to the rendered section with that region, and measures layout instead of matching class strings: the docs header/sidebar/prose/TOC occupy distinct columns, the prose column is narrower than its container, and nav/TOC stay at the sticky offset after a long body is scrolled; the dashboard sidebar occupies column one through the KPI row; checkout payment and summary are separate columns and the summary stays at its sticky offset after scrolling; the PDP gallery and buy box share a row; the single-column and fallback pages stack full-width sections. It does not judge visual quality.
- `tests/ui-guidelines.test.ts` — the interface contract: dates, times and prices format deterministically in `en-US`/UTC; unparseable strings are returned unchanged and an invalid `Date` renders empty; the sign-in fields carry names, autocomplete hints and no autocorrect; every install tab is wired to its single panel with one tab stop; the default site header marks the current page and ships a collapsed, labelled mobile menu.
- `tests/e2e/interface.spec.ts` — the interaction contract in Chromium: the skip link moves focus to `#main-content` and the next Tab enters the page content; the small-screen menu closes on an outside pointer, on Escape (restoring focus) and on navigation; install tabs move with Arrow/Home/End and point at their panel; a rejected sign-in announces the error, marks the field, focuses it, and the code step focuses the code field; a refused clipboard write reports failure in the button and a live region; and a 375×320 viewport still leaves the header clickable below the capped consent card.
- `tests/verify-fix.test.ts` — the before/after contract: findings partition into resolved, persisting and introduced by stable rule id, the four findings-based verdicts (including a mixed result where the score rose while a new finding appeared, and a TTFB-only difference that must stay `unchanged`), URL and inline-HTML sides, the same-URL warning, side-named fetch failures, and one fetch per URL.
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
- `tests/acquisition.test.ts` — first-touch parsing and normalisation, the cookie round-trip, rejection of tampered cookies, first-touch persistence and deletion clearing.
- `tests/ads.test.ts` — the plan's budgets and copy policy, Google/Reddit exports, UTM construction, metrics aggregation and every pause/hold/scale path.
- `tests/client-ip.test.ts` — a spoofed forwarding chain cannot create a fresh demo or login bucket.

---

## Deployment

**Freebuff Sites (current production).** `freebuff sites prepare_next` builds the Worker with OpenNext (webpack build, set in `open-next.config.ts`), then `freebuff sites deploy` uploads `freebuff-sites-build/manifest.json`. The public origin comes from a git-ignored `.env.production.local` holding only `NEXT_PUBLIC_APP_URL`/`APP_URL`; `DATABASE_URL`, `AUTH_SECRET` and `API_KEY_PEPPER` are Sites secrets. Three constraints keep the Worker build working, each noted at its source: Next is pinned to **16.4.6** (OpenNext 1.20.12 predates 16.5's runtime manifest lookup), the dashboard guard is Edge `src/middleware.ts` (Workers do not run Node `proxy.ts` reliably), and the social card is a static `public/opengraph-image.png` (`npm run og`) because `next/og` adds WASM and a font module Sites rejects. On Workers, Postgres uses one short-lived client per query and `audit_page` relies on Cloudflare's public-only outbound fetch instead of DNS pinning.

Tact also runs on any Node host; Vercel was the first reference. The deploy sequence — environment values, the `NEXT_PUBLIC_APP_URL` build-time requirement, the deploy command, DNS and the post-deploy real-signup check — is **step 1 of [`LAUNCH_CHECKLIST.md`](../LAUNCH_CHECKLIST.md)**, kept in one place so it cannot drift.

One command covers either side of the deploy: `npm run launch:check -- --env-file .env.live.local` audits the production values once the final origin is known, and `npm run launch:check -- --url https://YOUR-DOMAIN` verifies the live origin (health, canonical origin, security headers, sitemap/robots, sign-in page, dashboard redirect, catalogue, OpenAPI, llms.txt, REST and MCP auth gates, 404). It exits 1 on any failure and never prints a secret.

While no Node host is available, `npm run live` runs the private access-code preview in one command: it opens the tunnel, reads the announced origin, rewrites `NEXT_PUBLIC_APP_URL`/`APP_URL` in the env file, rebuilds so the canonicals match, serves on port 3001 and runs the same deployed-origin gate — in preview mode, where `health` must report exactly `storage: "local"`, `auth: "access"`, `local_store_allowed: true` and the tunnel origin. It refuses to announce an origin until `/api/health` reports exactly the preview contract, every other deployed-origin check passes, and a browserless smoke (`scripts/preview-smoke.mjs`, so it can run on every reconnect) has signed in, loaded the dashboard, created or rotated a key, completed a REST call and finished the MCP handshake. It then supervises: a closed tunnel or three failed public probes repeat that sequence, while a busy port or a failed build exits with the reason. The access code goes to `.logs/live-access.txt` (mode 600) once the origin passes, and is never printed.

Runtime: Next.js 16.4.6 (pinned for the Workers adapter), React 19.3, Zod 4.6. `npm audit --omit=dev` is clean; the `/api/v1` JSON schemas are generated with Zod's native converter.

---

## Project structure

Engineering docs: [`knowledge.md`](../knowledge.md) — operating rules and repo facts; [`ARCHITECTURE.md`](../ARCHITECTURE.md) — decisions, compliance and gaps; [`PLAN.md`](../PLAN.md) — the current slice and blockers.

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
    ads/                     campaign plan, policy, exports, metrics and decisions
    acquisition.ts           first-touch attribution parsing and cookie handling
    usage.ts                 quotas, upgrade payloads
    wcag.ts                  contrast maths
    fetch-safe.ts            SSRF-safe fetcher
supabase/migrations/             0001 init … 0007 completed calls, 0008 deletion, 0009 password auth, 0010 attribution
ads/                            operator brief, attribution SQL, sample metrics, generated import kit
scripts/ads.ts                  npm run ads (plan, check, export, decide)
bin/tact.mjs                    CLI over the public catalogue
tests/
scripts/generate-brand.ts
scripts/live-preview.mjs          npm run live (origin rewrite, health contract, gate, supervision)
scripts/preview-processes.mjs     the owned tunnel, build and server children
scripts/preview-smoke.mjs         npm run live:smoke (sign-in, key, REST, MCP)
scripts/preflight*.mjs           npm run launch:check (env, origin, CLI facade)
scripts/verify-migrations.mjs    npm run db:verify (Postgres migration + RLS checks)
```

---

