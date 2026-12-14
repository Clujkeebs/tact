# Tact MCP: launch kit for 50 sites

Everything needed to list Tact MCP on the founder's 50-site list: shared copy, a four-week order, and one section per site with the submit link, cost, requirements and copy to paste.

Submit links were checked on 14 December 2026. "Confirmed" means the page loaded for an anonymous request, or the site's own page showed the link. "Submit link not confirmed" means the site blocked the check or no submit page was found, so the home page is given instead. Prices change often, so paid options say "check current price" instead of a number.

## Before you paste anything: four things to check

1. **GitHub link.** `https://github.com/clujkeebs/tact` returned 404 to a signed-out request on 14 December 2026, and `DIRECTORIES.md` says the repo is private. Make it public, or publish a small public repo (README, `server.json`, install notes, logo, licence, no source), before using the link anywhere. Until then, leave the GitHub field empty.
2. **Checkout.** `README.md` (launch status, 9 December 2026) says Stripe was not configured and `/pricing` showed a waitlist. Confirm a Pro plan can be bought on the live site before writing "Pro is $7 a month" on a site whose readers will try to buy on the day.
3. **Template count.** The library holds 3,072 audited pages in eight art directions (16 page types × 24 brands × 8 directions). Use that number everywhere.
4. **Endpoint path.** This kit uses `https://www.tactmcp.com/mcp` (it answers 401 without a key, as expected). `server.json` and the README install lines use `/api/mcp`. Pick one for all listings. The kit assumes `/mcp`.

---

## 1. Shared assets

### Name

- **Product name:** Tact MCP
- **Byline:** Tact MCP by Cluj Keebs
- **Short name (where a site strips "MCP"):** Tact
- **Maker:** Cluj Keebs

### Taglines

| Limit | Tagline | Length |
|---|---|---|
| 40 | Design & conversion coach for AI agents | 39 |
| 60 | MCP server that gives coding agents design sense and memory | 59 |
| 80 | One MCP server that coaches any coding agent: rules, plans, design specs, audits | 80 |
| Canonical tagline (41, use wherever the limit allows) | Design and conversion coach for AI agents | 41 |
| Site tagline | Bring any model. Tact makes it your agent. | 42 |

### One-line pitch (94 characters, same as `server.json`)

Coach any coding agent: memory, plan review, missions, design specs and a graded quality gate.

### 50-word description

Tact MCP is an MCP server that coaches any coding agent. It remembers your rules, stack and brand, reviews plans before work starts, and runs goals as checked steps. For UI work it returns fonts, colours, layouts, logos and a 34-check page audit. It is free for 50 calls a month.

### 150-word description

Tact MCP is a design and conversion coach for coding agents such as Claude Code, Cursor and Codex. It is one MCP server (Streamable HTTP) with a matching REST API, and it returns compact JSON: the decision, the tokens to apply and the reasoning.

It keeps an agent on task: a private memory for your rules, stack and brand, a plan review before work starts, mission mode that turns a goal into checked steps, checkpoints that survive a context compaction, and a library of 200+ skills.

For design, `design_page` returns a full page spec. `pick_fonts` and `pick_colors` return type scales and palettes with measured WCAG 2.2 contrast. `audit_page` scores a page from 0 to 100 across 34 checks with a fix list. `design_logo` and `make_creatives` draw logos and ad images as SVG.

Free for 50 calls a month. Pro is $7 a month and Builder is $19 a month.

### 300-word description

Tact MCP is a design and conversion coach for coding agents. You connect it once to Claude Code, Cursor, Codex or any other MCP client, and your agent gets 31 tools over one endpoint. The same tools are a REST API.

Coding agents are good at writing code and weak at two things: staying on the task you gave them, and making a page look designed. Tact works on both.

For staying on task, Tact keeps a private memory per account: rules, preferences, stack, brand facts and lessons. `review_plan` challenges a plan before work starts. Mission mode (`start_mission`, `next_step`) turns a goal into steps that are each checked before the next one begins. `save_checkpoint` and `load_checkpoint` keep the thread when the context is compacted. `export_rules` writes the memory into your client's rules file. A library of 200+ skills gives the agent a playbook, with steps and a check, for design, copy, conversion, accessibility, SEO and launch work.

For design, `design_page` returns one complete page spec: grid, layout, type scale, palette, spacing tokens and section order. `pick_fonts` chooses from 49 font pairings and `pick_colors` from 39 palettes, each with measured WCAG 2.2 contrast, CSS variables and a Tailwind config. `audit_page` scores a live page from 0 to 100 across six categories and 34 checks, and `verify_fix` shows what changed after a fix. `design_logo` draws logo concepts as SVG, and `make_creatives` draws ad and social images at each placement's exact size.

There is also a library of audited page templates in eight art directions, and Studio, an editor where you and your agent edit the same page.

Most tools are deterministic, so the same brief gives the same answer.

Pricing: Free with 50 calls a month, Pro at $7 a month for 2,000 calls, Builder at $19 a month for 10,000 calls.

### 10 keyword tags

`mcp` · `mcp-server` · `ai-agents` · `claude-code` · `cursor` · `developer-tools` · `design-system` · `landing-page` · `conversion-optimization` · `accessibility`

### Categories (pick the closest the site offers)

1. Developer tools
2. AI coding agents / AI agents
3. Design tools
4. Productivity
5. Marketing / conversion optimisation (second choice on SaaS directories)

### Links

| What | URL |
|---|---|
| Site | https://www.tactmcp.com |
| Docs | https://www.tactmcp.com/docs |
| Pricing | https://www.tactmcp.com/pricing |
| MCP endpoint | https://www.tactmcp.com/mcp |
| GitHub | https://github.com/clujkeebs/tact (see check 1 above) |
| Templates | https://www.tactmcp.com/templates |
| Skills | https://www.tactmcp.com/skills |
| Prompts | https://www.tactmcp.com/prompts |
| Changelog | https://www.tactmcp.com/changelog |
| Privacy / Terms | https://www.tactmcp.com/privacy · https://www.tactmcp.com/terms |
| Security | https://www.tactmcp.com/security |
| Contact | https://www.tactmcp.com/contact |
| Agent-readable map | https://www.tactmcp.com/llms.txt · https://www.tactmcp.com/openapi.json |

Install line (Claude Code):

```bash
claude mcp add --transport http tact https://www.tactmcp.com/mcp --header "Authorization: Bearer YOUR_KEY"
```

### Pricing line

Free: 50 calls a month. Pro: $7 a month, 2,000 calls. Builder: $19 a month, 10,000 calls and unlimited `audit_page`. Cache hits are free on every plan.

### What makes it different

- **It returns decisions, not suggestions.** Each tool answers with the choice, the tokens to apply (CSS variables, Tailwind config) and the reason.
- **It is measured.** Palettes come with WCAG 2.2 contrast figures. `audit_page` gives a 0 to 100 score across 34 checks, and `verify_fix` shows the before and after.
- **Most tools are deterministic.** The same brief returns the same answer. Only `optimize_copy` can call a language model, and it has a formula fallback.
- **It invents nothing.** Copy and creatives use only the caller's words. No made-up testimonials, numbers or logos.
- **It works with any model and any MCP client.** One endpoint, OAuth 2.1 sign-in or an API key. The same tools are a REST API.
- **It covers the work around the design.** Memory, plan review, mission mode, checkpoints and 200+ skills keep the agent on the task.
- **Mission mode, skills, checkpoints and Studio tools are unmetered.** Cache hits never use quota.
- **The site is built with it.** Tact's own design tokens come from one `design_page` call, and a test fails if they drift.

### Images to prepare once

| Asset | Size | Source |
|---|---|---|
| Logo, square | 512 x 512 PNG and SVG | `src/app/icon.svg`, or `design_logo` output |
| Social card | 1200 x 630 | `public/opengraph-image.png` |
| Product Hunt thumbnail | 240 x 240 | square logo |
| Gallery screenshots (4 to 6) | 1270 x 760 is a safe size for most sites | home page demo, `/templates`, Studio, an `audit_page` result, `/pricing`, the install panel |
| Demo video | about 60 seconds | Cursor or Claude Code: `pick_fonts`, page restyled, `audit_page` score (planned in `LAUNCH_CHECKLIST.md` section 7) |

Take real screenshots of the live site. Do not use mock-ups that show features or numbers the product does not have.

---

## 2. Launch order

The order is by effort and by what each site needs first: a public repo and company profile, a queue slot, a launch day, or real customers.

### Week 1: foundations and queues (12 sites)

Low effort, permanent listings, and sites with a waiting line. Do these first so the links exist when launch-day readers search for the product, and so the queued launches land in weeks 2 and 3.

- [ ] GitHub (make the repo public, add topics; many other sites ask for this link)
- [ ] Crunchbase (company profile; other profiles link to it)
- [ ] AlternativeTo
- [ ] SaaSHub
- [ ] Launch Llama Tools
- [ ] Launching Next
- [ ] StartupBase
- [ ] SideProjectors
- [ ] BetaList (queue: submit now)
- [ ] Uneed (queue: submit now)
- [ ] DevHunt (queue: submit now)
- [ ] Peerlist (pick a Launchpad week)

### Week 2: launch days (6 sites)

High effort. Each needs you online and answering comments for the whole day. Do not run two on the same day.

- [ ] Hashnode (publish the article first; it is the long read you link from the others)
- [ ] Hacker News (Show HN, a weekday morning US time)
- [ ] Reddit (three posts, on three different days)
- [ ] Product Hunt (schedule ahead; be present from 00:01 Pacific)
- [ ] Indie Hackers
- [ ] GeekNews (Hada)

### Week 3: launch platforms and AI directories (25 sites)

Many small forms. Batch them in two or three sittings using the shared assets. Decide per site whether a paid fast track is worth it; the free option is enough for a listing.

- [ ] What Launched Today
- [ ] Nick Launches
- [ ] Confetti SaaS
- [ ] Aura++
- [ ] Microlaunch
- [ ] BetterLaunch
- [ ] FoundrList
- [ ] PeerPush
- [ ] Twelve Tools
- [ ] Shipybara
- [ ] SaaS City
- [ ] 500 Tools
- [ ] Startup Fame
- [ ] Pitchwall
- [ ] Scroll Launch
- [ ] Rank in Public
- [ ] TinyLaunch
- [ ] Tiny Startups
- [ ] Rank Anything
- [ ] Futurepedia
- [ ] There's An AI For That
- [ ] Toolify
- [ ] Future Tools
- [ ] Crazy About AI
- [ ] AI Directories

### Week 4: review sites and company profiles (7 sites)

These need a vendor account, a company profile and, to be worth anything, reviews from real customers. Leave them until people have used the product for a few weeks.

- [ ] G2
- [ ] Capterra
- [ ] GetApp
- [ ] TrustRadius
- [ ] SourceForge
- [ ] Slashdot (comes with the SourceForge listing)
- [ ] Wellfound

**Rule for all four weeks:** reviews, upvotes and comments must come from real people who used the product. Never write a review yourself, never pay for one, never ask a friend who has not used it. Review sites remove fake reviews and can remove the listing.

---

## 3. One section per site

### 1. Hacker News

- **Submit:** https://news.ycombinator.com/submit (confirmed; needs login). Rules: https://news.ycombinator.com/showhn.html
- **Cost:** Free.
- **Needs:** A title that starts with "Show HN:", the URL, and a first comment from you. Show HN is for things people can try, so link the home page, where the demo runs without sign-up. No marketing language, no asking for upvotes, no sharing the link in groups to collect votes.

**Title (74 characters, limit 80):**

```
Show HN: Tact, an MCP server that gives coding agents a page audit to pass
```

**URL:** https://www.tactmcp.com

**First comment:**

```
Hi HN. I built Tact. It is an MCP server (Streamable HTTP, plus the same tools as REST) for coding agents such as Claude Code and Cursor.

It does two things.

1. Design decisions as data. pick_fonts and pick_colors return a type scale and a palette with measured WCAG 2.2 contrast, as CSS variables and a Tailwind config. design_page composes those with a layout into one page spec. audit_page fetches a page and scores it 0 to 100 across 34 checks, with fixes in priority order, and verify_fix diffs two audits so the agent can tell whether its change helped.

2. Keeping the agent on task. A per-account memory (rules, stack, brand facts, lessons), a plan review before work starts, and a mission mode that hands the agent one checked step at a time, with checkpoints it can reload after a context compaction.

Some details that may interest people here:

- Most tools are deterministic lookups and maths, not model calls: 49 font pairings, 39 palettes, 16 page types. Same brief, same answer. Only optimize_copy can call a model, and it falls back to formulas.
- audit_page fetches arbitrary URLs, so the fetcher resolves DNS, rejects private ranges, pins the validated IP for the connection and re-checks every redirect.
- The site's own tokens come from one design_page call, and a test fails if the committed CSS drifts from it.
- Cache hits are not billed.

What it does not do: it does not write your page for you, and the audit is a set of rules, not a prediction of your conversion rate.

The demo on the home page runs without an account. The free plan is 50 calls a month, paid plans are $7 and $19 a month.

I would like to hear where the audit is wrong on your pages, and which checks you think are missing.
```

Stay in the thread for the day and answer every question plainly. If someone finds a bug, say so and fix it.

---

### 2. Reddit

- **Submit:** https://www.reddit.com/submit (confirmed; needs login)
- **Cost:** Free.
- **Needs:** An account with some history in each subreddit. **Before each post, read that subreddit's rules and its self-promotion rule. They differ and they change.** Some require a flair, some only allow self-promotion on set days or in a weekly thread, some ban it. Post on three different days, write each post for that community, and reply to comments. Say clearly that you built it.

**Post A: r/mcp** (check the self-promotion and showcase rules first)

```
Title: I built an MCP server that gives coding agents memory, plan review and a design audit (31 tools, Streamable HTTP, OAuth or API key)

I built Tact MCP and would like feedback from people who run a lot of servers.

What it exposes:
- Memory: recall, remember, forget, export_rules (writes the memory to your client's rules file)
- Planning: review_plan, start_mission, next_step, save_checkpoint, load_checkpoint, context_budget
- Research: find_skills, get_skill (200+ skills), find_mcp_servers, check_sources
- Design: design_page, pick_fonts, pick_colors, get_layout_patterns, optimize_copy, choose_images, audit_page, verify_fix, design_logo, make_creatives
- Studio: list_templates, create_project, remix_site, list_projects, get_project, update_project, export_project

Transport is Streamable HTTP, stateless. Auth is OAuth 2.1 (authorization code with PKCE, dynamic client registration) or a bearer API key. Every tool has a title and read-only or destructive hints. Prompts are exposed as MCP prompts too.

Endpoint: https://www.tactmcp.com/mcp
Docs: https://www.tactmcp.com/docs

Free plan is 50 calls a month. Mission mode, skills and checkpoints are unmetered.

Questions for this sub: is 31 tools on one server too many for your client's context, and would you rather have it split into two servers?
```

**Post B: r/ClaudeAI** (check the rules first; r/ClaudeCode is an alternative with its own rules)

```
Title: I made an MCP server so Claude Code stops shipping the same default-looking page

I built this, so this is self-promotion. Posting because the problem is common here.

The problem: Claude Code writes working UI, but it picks fonts, colours and section order from habit, and it loses the thread after a compaction.

What Tact MCP does about it:
- design_page gives Claude one page spec (grid, type scale, palette with measured WCAG contrast, spacing tokens, section order) before it writes anything
- audit_page scores the result 0 to 100 on 34 checks and returns fixes in priority order, and verify_fix tells it whether the fix worked
- remember / recall keep your rules, stack and brand between sessions
- start_mission / next_step hand it one checked step at a time, and save_checkpoint / load_checkpoint bring it back after a compaction

Install:
claude mcp add --transport http tact https://www.tactmcp.com/mcp --header "Authorization: Bearer YOUR_KEY"

The workflow prompts show up as slash commands, for example /mcp__tact__build_landing_page.

Free plan is 50 calls a month. Site: https://www.tactmcp.com

If you try it, tell me where the audit disagrees with your own judgement. That is the part I most want to improve.
```

**Post C: r/SideProject** (check the rules first)

```
Title: I built a design coach for coding agents: fonts, palettes, page audits, logos and ad images over one API

What it is: Tact MCP. You connect it to Claude Code, Cursor or Codex and the agent asks it for design decisions instead of guessing.

What you get as a solo builder:
- a full page spec for a landing page, pricing page, docs or dashboard
- a landing-page audit with a score out of 100 and a fix list
- logo concepts as SVG (mark, lockups, app icon, favicon)
- ad and social images at the exact size for Open Graph, X, LinkedIn, Instagram, Reddit and Google Display
- a library of audited page templates in eight art directions that you can download or edit in a shared editor with your agent

The logo maker, ad creative generator and landing page audit also run on the site without an account.

Pricing: free for 50 calls a month, then $7 or $19 a month.

https://www.tactmcp.com

I built it alone. Happy to answer anything about how it works, and I would like to know what you would want it to check that it does not check today.
```

---

### 3. Product Hunt

- **Submit:** https://www.producthunt.com (submit link not confirmed: the site blocked the automated check; the usual path is "Submit" in the top bar, which leads to `/posts/new`). `DIRECTORIES.md` says a draft is already prepared.
- **Cost:** Free to launch. Paid promotion exists; check current price.
- **Needs:** A personal account (not a company account), name, tagline of at most 60 characters, description of at most 260 characters, up to three topics, a 240 x 240 thumbnail, gallery images, an optional video, pricing type, and a maker's first comment. Launches start at 00:01 Pacific. Do not ask for upvotes; ask people to look and comment.

**Name:** Tact MCP

**Tagline (59 characters, limit 60):**

```
MCP server that gives coding agents design sense and memory
```

**Description (under 260 characters):**

```
One MCP server that coaches Claude Code, Cursor or Codex. It remembers your rules, reviews plans, runs goals as checked steps, and returns design specs, palettes, logos and a page audit with 34 checks. Free for 50 calls a month.
```

**Topics:** Developer Tools, Artificial Intelligence, Design Tools

**Pricing type:** Free plan available (paid plans from $7 a month)

**Maker's first comment:**

```
Hi Product Hunt. I'm the maker of Tact MCP.

Coding agents write working pages, but they choose fonts, colours and section order from habit, and they drift from the task on long jobs. Tact is one MCP server that works on both.

What your agent gets:
- Design: a full page spec, font pairings, palettes with measured WCAG 2.2 contrast, logo concepts and ad images as SVG, and a page audit that scores 0 to 100 on 34 checks with a fix list
- Focus: a private memory for your rules and brand, a plan review before work starts, mission mode with one checked step at a time, and checkpoints that survive a context compaction
- A library of 200+ skills and a set of audited page templates in eight art directions

It works with any MCP client, and the same tools are a REST API. Most tools are deterministic, so the same brief gives the same answer.

You can try the demo on the home page without an account. The free plan is 50 calls a month. Pro is $7 a month and Builder is $19 a month.

I'd like to know which check the audit is missing for your pages, and which client you would connect it to first.
```

---

### 4. Launch Llama Tools

- **Submit:** https://tools.launchllama.co/submit (confirmed)
- **Cost:** The site says it is free to submit. Paid placement: check current price.
- **Needs:** Account, name, URL, short description, logo. The best launches each week are picked for the newsletter, whose readers are founders.

```
Name: Tact MCP
Tagline: Design and conversion coach for AI agents
Description: Tact MCP is one MCP server that coaches the coding agent you already use. It remembers your rules and brand, reviews plans before work starts, and gives the agent design specs, palettes, logos and a landing-page audit with a score out of 100. Founders use it to ship pages that look designed without hiring a designer for every change. Free for 50 calls a month, then $7 a month.
Category: Developer tools / AI
```

---

### 5. What Launched Today

- **Submit:** https://whatlaunched.today/dashboard/submit (confirmed; needs sign-up)
- **Cost:** Several tiers were shown (quick launch, skip the line, premium spot, product review). Check current price and whether a free tier is offered.
- **Needs:** Account, name, URL, tagline, description, logo, screenshots, launch date.

```
Tagline: MCP server that gives coding agents design sense and memory
Description: Tact MCP connects to Claude Code, Cursor or Codex over one endpoint. Your agent can ask it for a page spec, fonts, a palette with measured contrast, a logo, ad images and a page audit, and it keeps your rules and brand in memory between sessions. Free plan with 50 calls a month.
```

---

### 6. Nick Launches

- **Submit:** https://nicklaunches.com/submit/ (confirmed; needs sign-in)
- **Cost:** Check current price.
- **Needs:** Account, name, URL, tagline, description, logo, category.

```
Tagline: Design and conversion coach for AI agents
Description: One MCP server for builders who ship with a coding agent. It gives the agent a design spec before it writes a page, audits the page after (0 to 100 across 34 checks), and keeps your rules, stack and brand in memory. Works with Claude Code, Cursor and Codex. Free for 50 calls a month.
```

---

### 7. BetaList

- **Submit:** https://betalist.com/submissions/new (confirmed; `betalist.com/submit` redirects there)
- **Cost:** A free queue and a paid faster option. Check current price and the current waiting time.
- **Needs:** BetaList is for early-stage startups. It asks for a landing page with a sign-up, a short pitch, a description, a logo and screenshots, and it has selection criteria, so read them first. Write for early adopters.

```
Pitch: A design and conversion coach for coding agents.
Description: Tact MCP is an MCP server you connect to Claude Code, Cursor or Codex. It gives your agent the things it lacks on UI work: a full page spec, font pairings, palettes with measured contrast, and an audit that scores each page out of 100. It also keeps your rules and brand in a private memory and runs long jobs as checked steps. You can sign up and start on the free plan today: 50 calls a month, no card.
```

---

### 8. Uneed

- **Submit:** https://www.uneed.best/submit-a-tool (confirmed)
- **Cost:** A free waiting line, plus paid options to launch sooner. The site says a free launch needs a minimum launch-day upvote score to stay published, so read the current rule. Check current price.
- **Needs:** Account, name, URL, tagline, description, logo, screenshots, category, launch date.

```
Tagline: MCP server that gives coding agents design sense and memory
Description: Tact MCP coaches the coding agent you already use. Before the agent builds a page it can ask for a spec: layout, type scale, palette and spacing. After, it can audit the page on 34 checks and fix what failed. It also remembers your rules and brand, and runs long jobs one checked step at a time. Works over MCP and REST. Free for 50 calls a month.
```

---

### 9. Peerlist

- **Submit:** https://peerlist.io (submit link not confirmed: the site blocked the automated check; Launchpad is the product-launch area)
- **Cost:** Check on the site.
- **Needs:** A personal Peerlist profile, then a project with name, tagline, description, logo, images and a link. Launchpad runs in weekly rounds, so pick a week. The audience is designers and engineers.

```
Tagline: Design and conversion coach for AI agents
Description: I built Tact MCP so a coding agent can make design decisions the way a designer would hand them over: as tokens with reasons. It returns a page spec, font pairings and palettes with measured WCAG 2.2 contrast, and it audits the finished page on 34 checks. The site's own design tokens come from one call to the product, and a test fails if they drift. Stack: Next.js, Postgres, MCP over Streamable HTTP.
```

---

### 10. DevHunt

- **Submit:** https://devhunt.org/account/tools/new (confirmed; `devhunt.org/submit` redirects there after login)
- **Cost:** A free queue, plus paid options. Check current price.
- **Needs:** Login, name, tagline, description, logo, screenshots or a demo video, pricing type, and a launch week. DevHunt is only for developer tools, and a GitHub link helps. Write for engineers.

```
Tagline: MCP server and REST API for design specs, page audits and agent memory
Description: Tact MCP exposes 31 tools over Streamable HTTP and the same tools over REST with one bearer key. Design tools return JSON with CSS variables and a Tailwind config. audit_page scores a URL or inline HTML from 0 to 100 on 34 checks, and verify_fix diffs two audits. Agent tools cover memory, plan review, missions and checkpoints. Auth is OAuth 2.1 or an API key. There is an OpenAPI 3.1 document, an llms.txt and a CLI. Most tools are deterministic.
```

---

### 11. Launching Next

- **Submit:** https://www.launchingnext.com/submit/ (confirmed)
- **Cost:** Free submission with a paid faster option. Check current price.
- **Needs:** Startup name, URL, a one-line description, a longer description, tags, your email.

```
Headline: Tact MCP: a design and conversion coach for coding agents
Description: Tact MCP is one MCP server that makes a coding agent better at two things: staying on the task and making pages look designed. It returns page specs, fonts, palettes, logos and ad images, audits pages on 34 checks, and keeps your rules and brand in memory. Works with Claude Code, Cursor and Codex. Free for 50 calls a month, Pro at $7 a month.
Tags: mcp, ai agents, developer tools, design, landing pages
```

---

### 12. AlternativeTo

- **Submit:** https://alternativeto.net (submit link not confirmed: the site blocked the automated check; its FAQ says to use "Suggest new application" in the top-right menu after signing in)
- **Cost:** Free.
- **Needs:** Account, name, URL, description, platforms, licence type, tags, icon, screenshots, and the apps it is an alternative to. Entries are reviewed by people. Write a neutral description; promotional wording gets edited or rejected.

```
Name: Tact MCP
Platforms: Online / Web-based, Software as a Service (SaaS)
Licence: Proprietary, Freemium
Tags: mcp, mcp-server, ai-agent, design-system, color-palette, font-pairing, landing-page, website-audit, logo-maker, developer-tools

Description: Tact MCP is an MCP server and REST API that gives coding agents design and planning tools. It returns page specifications, font pairings, colour palettes with measured WCAG contrast, layout patterns, logo concepts and ad images as structured data, and audits web pages on 34 checks with a score from 0 to 100. It also provides a per-account memory, plan review, step-by-step missions and checkpoints for agents. It works with MCP clients such as Claude Code and Cursor. A free plan includes 50 calls a month.
```

**List it as an alternative to** (partial overlap in each case; add only the ones you can defend, and say what differs):

| App | Overlap | Difference to state |
|---|---|---|
| v0 | Design help for generated UI | v0 generates the UI; Tact gives your own agent the spec and audits the result |
| Magic MCP (21st.dev) | Design tools for coding agents over MCP | Magic supplies components; Tact supplies tokens, page specs and an audit |
| shadcn/ui MCP server | Design resources for agents over MCP | Component registry versus design decisions and scoring |
| Coolors | Colour palettes | Tact returns palettes to an agent as tokens with measured contrast |
| Fontjoy | Font pairing | Tact returns a pairing with a full type scale and config |
| Looka | Logo maker | Tact draws SVG concepts from an agent call or the free logo maker page |
| Mem0 / OpenMemory MCP | Memory for agents | Tact's memory is one part of a wider coaching server |
| Task Master | Task planning for coding agents | Tact's missions check each step and save lessons from failed ones |

---

### 13. SaaSHub

- **Submit:** https://www.saashub.com (submit link not confirmed: the site blocked the automated check; a third-party guide gives `https://www.saashub.com/services/submit`)
- **Cost:** A free route exists according to third-party guides. Paid options: check current price.
- **Needs:** URL, name, tagline, description, categories, competitors or alternatives, pricing, logo. You can claim the listing as the vendor afterwards.

```
Tagline: Design and conversion coach for AI agents
Description: Tact MCP is an MCP server and REST API for coding agents. It returns design decisions as data (page specs, fonts, palettes with measured contrast, logos, ad images), audits pages on 34 checks, and gives the agent memory, plan review and step-by-step missions. Free plan: 50 calls a month. Pro: $7 a month. Builder: $19 a month.
Categories: Developer Tools, AI, Design Tools
Alternatives: use the table in the AlternativeTo section
```

---

### 14. G2

- **Submit:** https://sell.g2.com/create-a-profile (confirmed)
- **Cost:** G2 describes the basic profile as free. Paid plans: check current price.
- **Needs:** A work email on the product's domain, then a vendor profile reviewed by G2.

**Vendor-profile fields:**

| Field | Value |
|---|---|
| Product name | Tact MCP |
| Vendor / seller | Cluj Keebs [use the legal entity name once it is set; `LAUNCH_CHECKLIST.md` section 6 lists it as still to fill in] |
| Website | https://www.tactmcp.com |
| Category | Closest available to AI coding or developer tools; second choice: design or conversion optimisation software [check G2's current category list] |
| Short description | Design and conversion coach for AI agents |
| Long description | Use the 150-word description |
| Pricing | Free: 50 calls a month. Pro: $7 a month. Builder: $19 a month. Link: https://www.tactmcp.com/pricing |
| Free trial / free plan | Free plan, no card |
| Deployment | Cloud, SaaS |
| Support | Contact form at https://www.tactmcp.com/contact; a person replies within two working days |
| Features to list | MCP server, REST API, page specifications, font pairing, colour palettes with WCAG contrast, landing-page audit, logo generation, ad creative generation, agent memory, plan review, missions and checkpoints, skills library, page templates, shared editor (Studio) |
| Integrations | Claude Code, Cursor, Codex, Claude Desktop, any MCP client |
| Company size, founded year, HQ, social links | [fill in; not in the repo] |
| Logo, screenshots, video | From the shared assets |

**Reviews:** G2 only has value with reviews from real, verified users. Ask paying or active customers after they have used the product, send them G2's own review link, and let them write what they think. Never write a review yourself, never offer payment or a discount for a positive review, and never post under another person's name. G2 checks reviewers and removes fake reviews.

---

### 15. Capterra

- **Submit:** https://www.capterra.com/vendors/ (confirmed; "Get Your Product Listed")
- **Cost:** A free basic listing is described by vendor guides; paid lead and click programmes exist. Check current price and terms on the vendor page.
- **Needs:** A vendor account, a business email, and a product that fits one of Capterra's software categories. The listing is reviewed. The audience is business software buyers, so describe outcomes in plain terms.

**Vendor-profile fields:** use the G2 table above. Capterra-specific wording:

```
Short description: Tact MCP helps teams that build with AI coding agents ship web pages that look designed and convert better.
Who uses it: Developers, founders and small product teams that build websites and landing pages with AI coding agents.
What it is: Tact MCP is a cloud service that connects to an AI coding agent and supplies design decisions (page layout, fonts, colours, logos, ad images), checks finished pages against 34 rules with a score out of 100, and keeps the team's rules and brand facts in memory for the agent.
Pricing: Free plan (50 calls a month). Paid plans from $7 a month.
Deployment: Cloud, SaaS, web-based
Support: Email / help desk, documentation
```

**Reviews:** same rule as G2. Real customers only. Never faked, never bought.

---

### 16. GetApp

- **Submit:** https://www.getapp.com (submit link not confirmed: no vendor sign-up page was found on getapp.com). Vendor guides say GetApp shares a vendor account with Capterra and Software Advice and that each site's listing is requested from that account. Confirm this in the Capterra vendor portal.
- **Cost:** Check current price in the vendor portal.
- **Needs:** The same vendor account and profile as Capterra.

**Vendor-profile fields:** the Capterra copy above, unchanged. Keeping it identical helps the canonical facts stay consistent.

**Reviews:** real customers only. Never faked.

---

### 17. TrustRadius

- **Submit:** https://www.trustradius.com/resources/claim-your-profile (confirmed from the site's own page; "Claim My Free Profile" leads to the vendor login)
- **Cost:** TrustRadius states there is no charge to list a product. Premium profile: check current price.
- **Needs:** A vendor account with a work email, then the product listing. Reviewers are verified, and reviews are long-form.

**Vendor-profile fields:** use the G2 table. TrustRadius-specific wording:

```
Product description: Tact MCP is a design and conversion coach for AI coding agents, delivered as an MCP server and REST API. It supplies page specifications, font pairings, colour palettes with measured WCAG 2.2 contrast, logo concepts and ad creatives, audits web pages on 34 checks, and gives agents a memory, plan review and step-by-step missions.
Features and integrations: see the G2 table
Pricing: Free plan with 50 calls a month; Pro $7 a month; Builder $19 a month
```

**Reviews:** real customers only, in their own words. Never faked, never paid for.

---

### 18. Slashdot

- **Submit:** https://sourceforge.net/software/vendors/ (confirmed from SourceForge's own pages, which say every product page includes a listing on Slashdot). There is no separate Slashdot form that was found. Slashdot's software directory is at https://slashdot.org/software/
- **Cost:** See SourceForge. Check current price.
- **Needs:** The SourceForge business software listing in section 40. Use identical copy.

```
Short description: Design and conversion coach for AI agents
Description: use the SourceForge copy in section 40
```

Slashdot also accepts story submissions from readers. Do not submit a product announcement as a story; it reads as an advert and will be rejected.

---

### 19. GeekNews (Hada)

- **Submit:** https://news.hada.io/write (confirmed; redirects to login). Show GN, the section for introducing your own service or open-source project: https://news.hada.io/show. Guidelines: https://news.hada.io/guidelines
- **Cost:** Free.
- **Needs:** An account. GeekNews is a Korean-language news site for developers and startups, similar to Hacker News. Posts are in Korean: a title, a URL and a short summary in bullet points. Read the guidelines first. Ask a native Korean speaker to check the text below before posting.

```
제목: Show GN: Tact MCP - 코딩 에이전트를 위한 디자인/전환율 코치 MCP 서버

URL: https://www.tactmcp.com

본문:
- Claude Code, Cursor, Codex 같은 코딩 에이전트에 연결하는 MCP 서버입니다 (Streamable HTTP, 동일한 도구를 REST API로도 제공)
- 디자인: design_page가 페이지 스펙(그리드, 타입 스케일, 팔레트, 간격 토큰, 섹션 순서)을 반환하고, pick_fonts / pick_colors는 WCAG 2.2 대비를 측정한 값과 CSS 변수, Tailwind 설정을 반환합니다
- 검수: audit_page가 페이지를 34개 항목으로 검사해 0~100점과 우선순위별 수정 목록을 주고, verify_fix가 수정 전후를 비교합니다
- 에이전트 관리: 계정별 메모리(규칙, 스택, 브랜드), 작업 전 계획 리뷰, 단계별로 확인하는 미션 모드, 컨텍스트 압축 후에도 이어갈 수 있는 체크포인트
- 대부분의 도구는 결정적(deterministic)이라 같은 입력에는 같은 결과가 나옵니다
- 무료 플랜: 월 50회 호출. Pro 월 $7, Builder 월 $19
- 직접 만들었습니다. 피드백 환영합니다.
```

English source of the Korean text, for checking: an MCP server for coding agents; design_page returns a page spec; pick_fonts and pick_colors return measured WCAG 2.2 contrast, CSS variables and a Tailwind config; audit_page checks 34 items and returns a 0 to 100 score with prioritised fixes; verify_fix compares before and after; per-account memory, plan review, mission mode, checkpoints; most tools are deterministic; free plan 50 calls a month, Pro $7, Builder $19; I built it and welcome feedback.

---

### 20. Futurepedia

- **Submit:** https://www.futurepedia.io (submit link not confirmed: a third-party guide cites `https://www.futurepedia.io/submit-tool`, but that address returned 404 on 14 December 2026; look for "Submit a tool" in the site footer)
- **Cost:** Check current price.
- **Needs:** Tool name, URL, category, pricing model, short and long description, logo, screenshot. The audience is general AI tool users, not only developers, so say what the AI does for them.

```
Short description: A design coach for AI coding agents: page specs, palettes, logos and page audits.
Description: Tact MCP connects to AI coding agents such as Claude Code, Cursor and Codex. When the agent builds a web page, Tact gives it a design to follow: layout, fonts, a colour palette with measured contrast, and section order. When the page is done, Tact scores it out of 100 on 34 checks and lists what to fix. It can also draw logo concepts and ad images, and it remembers your brand and rules between sessions.
Category: Code assistant / developer tools; second choice: design
Pricing model: Freemium (free plan, paid from $7 a month)
```

---

### 21. There's An AI For That

- **Submit:** https://theresanaiforthat.com/launch/ (confirmed). Other options: https://theresanaiforthat.com/get-featured/
- **Cost:** The launch page shows paid plans. Check current price.
- **Needs:** Tool name, URL, the task the tool does, description, pricing, logo, screenshots. TAAFT organises tools by task, so lead with the task.

```
Task: Design coaching for AI coding agents
Tagline: Design and conversion coach for AI agents
Description: Tact MCP gives an AI coding agent design decisions it can apply: a page spec, font pairings, colour palettes with measured WCAG contrast, logo concepts and ad images. It audits finished pages on 34 checks with a score out of 100, and keeps your rules and brand in memory. Works with Claude Code, Cursor, Codex and other MCP clients.
Pricing: Freemium. Free plan with 50 calls a month, paid from $7 a month.
```

---

### 22. Toolify

- **Submit:** https://www.toolify.ai/submit (confirmed from search results for the site's own page; it blocked the direct check)
- **Cost:** Paid submission is the norm here. Check current price.
- **Needs:** Tool name, URL, short tagline, description, logo (square), categories, pricing. A third-party guide suggests a tagline of about 60 characters and a description of about 250 characters.

```
Tagline: MCP server that gives coding agents design sense and memory
Description (under 250 characters): Tact MCP coaches AI coding agents. It returns page specs, fonts, palettes, logos and ad images, audits pages on 34 checks, and remembers your rules and brand. Works with Claude Code, Cursor and Codex. Free plan available.
Categories: AI developer tools, AI design
```

---

### 23. Future Tools

- **Submit:** https://futuretools.io/submit-a-tool (confirmed from search results for the site's own page)
- **Cost:** Check on the form. The site is curated, so a submission is not a guarantee of a listing.
- **Needs:** The form asks for the tool URL and pricing, plus a short description. Keep it short; the editor writes the listing.

```
Tool name: Tact MCP
URL: https://www.tactmcp.com
Pricing: Freemium
Short description: An MCP server that coaches AI coding agents. It gives the agent design specs, palettes, logos and a page audit with 34 checks, and keeps your rules and brand in memory.
```

---

### 24. Confetti SaaS

- **Submit:** https://confettisaas.com/submit (confirmed)
- **Cost:** A pricing page exists. Check current price and whether a free listing is offered.
- **Needs:** Project name, URL, tagline, description, logo, category. A SaaS directory for startups and founders.

```
Tagline: Design and conversion coach for AI agents
Description: Tact MCP is a SaaS for teams that build with coding agents. One endpoint gives the agent design specs, palettes, logos, ad images and a 34-check page audit, plus memory and step-by-step missions. Plans: Free (50 calls a month), Pro $7 a month, Builder $19 a month.
```

---

### 25. Crazy About AI

- **Submit:** https://crazyaboutai.com (submit link not confirmed: the domain answers but the page content could not be read, so it is not certain this is the directory on the founder's list or where its form is. Open it in a browser and look for "Submit")
- **Cost:** Check current price.
- **Needs:** Expect the usual AI-directory fields: name, URL, category, pricing model, description, logo.

```
Short description: A design coach for AI coding agents.
Description: Tact MCP connects to Claude Code, Cursor or Codex and gives the agent design decisions to apply: page layout, fonts, colours with measured contrast, logos and ad images. It scores finished pages out of 100 on 34 checks and remembers your brand and rules. Free plan with 50 calls a month.
Category: Developer tools / coding
Pricing model: Freemium
```

---

### 26. Rank Anything

- **Submit:** https://www.rankanything.online (submit link not confirmed: the site's bot check blocked the automated request; a third-party directory review describes it as free to submit)
- **Cost:** Check on the site.
- **Needs:** A general directory where items are ranked by votes. Expect name, URL, category and a short description.

```
Name: Tact MCP
Category: Developer tools / AI tools
Description: A design and conversion coach for AI coding agents. One MCP server that returns page specs, fonts, palettes, logos and a page audit with 34 checks, and keeps your rules and brand in memory. Free for 50 calls a month.
```

---

### 27. Crunchbase

- **Submit:** https://www.crunchbase.com (submit link not confirmed: the site blocked the automated check; the home page has a "Create Profile" link, and you need a free account to add an organisation)
- **Cost:** Adding a company profile is free for a registered user as far as is known. Check on the site.
- **Needs:** A Crunchbase account, ideally verified with a social account, then an organisation profile. Edits are reviewed. Enter facts only; leave a field empty if you do not have the fact.

**Company-profile fields:**

| Field | Value |
|---|---|
| Organisation name | Tact MCP [or the legal entity name once set, with "Tact MCP" as the product] |
| Also known as | Tact |
| Website | https://www.tactmcp.com |
| Short description (one line) | Tact MCP is a design and conversion coach for AI coding agents, delivered as an MCP server and REST API. |
| Full description | Use the 150-word description |
| Industries | Developer Tools, Artificial Intelligence, SaaS, Web Design |
| Company type | For profit |
| Operating status | Active |
| Founders | Cluj Keebs [use the founder's public name] |
| Founded date | [fill in; not in the repo] |
| Headquarters | [fill in; not in the repo] |
| Number of employees | [fill in] |
| Funding | Leave empty unless there is a real round to report |
| Contact email | The support address shown on https://www.tactmcp.com/contact |
| Social links | [fill in: X, LinkedIn, GitHub once public] |
| Logo | Square logo from the shared assets |

Do not enter funding, investors, employee counts or dates you cannot back up.

---

### 28. Aura++

- **Submit:** https://auraplusplus.com/projects/submit (confirmed; redirects to sign-in)
- **Cost:** A pricing page and a premium launch option exist. Check current price.
- **Needs:** Account, project name, URL, tagline, description, logo, images, launch date. A launch platform for tech products with comments and votes.

```
Tagline: MCP server that gives coding agents design sense and memory
Description: Tact MCP gives your coding agent a design spec before it builds a page and an audit after. It also remembers your rules and brand, and runs long jobs as checked steps. 31 tools over one MCP endpoint, plus REST. Free for 50 calls a month.
```

---

### 29. StartupBase

- **Submit:** https://startupbase.io/launch (confirmed). `https://startupbase.io/submit` also exists and redirects to login.
- **Cost:** A pricing page with a premium option exists. Check current price.
- **Needs:** Account, product name, URL, tagline, description, logo, images, topics, launch date.

```
Tagline: Design and conversion coach for AI agents
Description: Tact MCP is a launch-ready service for builders who use Claude Code, Cursor or Codex. The agent asks Tact for a page spec, fonts, a palette, a logo or ad images, then audits the page on 34 checks and fixes what failed. Free for 50 calls a month, then $7 a month.
```

---

### 30. SideProjectors

- **Submit:** https://www.sideprojectors.com/project/submit (confirmed)
- **Cost:** Check on the site. Free and paid listing types have existed.
- **Needs:** Account, project name, URL, summary, description, tags, images, and a listing type. SideProjectors is a marketplace where projects are listed for sale or for showcase. Choose the showcase type unless you are selling the project.

```
Listing type: Showcase (not for sale)
Summary: A design and conversion coach for coding agents, as an MCP server.
Description: I built Tact MCP as a solo project. It is one MCP server and REST API with 31 tools. Design tools return page specs, fonts, palettes, logos and ad images as data. audit_page scores a page out of 100 on 34 checks. Agent tools add memory, plan review, missions and checkpoints. Built with Next.js and Postgres. Free plan with 50 calls a month, paid plans at $7 and $19 a month.
Tags: mcp, ai agents, developer tools, design, saas
```

---

### 31. Microlaunch

- **Submit:** https://microlaunch.net (submit link not confirmed: `microlaunch.net/submit` redirected to the Premium pricing page on 14 December 2026, so look for the free launch option after signing in)
- **Cost:** Check current price and whether the free launch is still offered.
- **Needs:** Account, product name, URL, tagline, description, logo, images. Launches run over a period with votes and feedback.

```
Tagline: Design and conversion coach for AI agents
Description: Tact MCP coaches the coding agent you already use. It returns a design spec for the page, checks the result on 34 rules with a score out of 100, and keeps your rules and brand in memory. I would like feedback on the audit: tell me where it is wrong about your page.
```

---

### 32. BetterLaunch

- **Submit:** https://www.betterlaunch.co/submit (confirmed; redirects to sign-in)
- **Cost:** A pricing page exists. Check current price.
- **Needs:** Account, product name, URL, tagline, description, logo, images, category.

```
Tagline: MCP server that gives coding agents design sense and memory
Description: Connect Tact MCP to Claude Code, Cursor or Codex and your agent can ask for a page spec, fonts, a palette with measured contrast, a logo and ad images, then audit the page on 34 checks. Memory, plan review and missions keep it on the task. Free for 50 calls a month.
```

---

### 33. FoundrList

- **Submit:** https://foundrlist.com (submit link not confirmed: `foundrlist.com/submit` redirected to a page for the site's own launch agent on 14 December 2026; look for the listing form after signing in)
- **Cost:** A pricing page exists. Check current price.
- **Needs:** Expect product name, URL, tagline, description, logo.

```
Tagline: Design and conversion coach for AI agents
Description: Tact MCP is for founders who build their product pages with a coding agent. It gives the agent a design to follow, scores the finished page out of 100 with a fix list, and draws logos and ad images as SVG. Free for 50 calls a month, then $7 a month.
```

---

### 34. PeerPush

- **Submit:** https://peerpush.com/submit (confirmed; `peerpush.net` redirects to `peerpush.com`)
- **Cost:** A free option and a sponsored option are shown. Check current price.
- **Needs:** Account, product name, URL, tagline, description, logo, category. The site says listings are meant to be found by people and by AI assistants, so use the canonical facts word for word.

```
Tagline: Design and conversion coach for AI agents
Description: Tact MCP is a design and conversion coach for coding agents, delivered as an MCP server and REST API. It provides 31 tools: page specs, font pairings, colour palettes with measured WCAG 2.2 contrast, a page audit with 34 checks, logo and ad creative generation, agent memory, plan review, missions and checkpoints. Pricing: Free (50 calls a month), Pro $7 a month, Builder $19 a month.
```

---

### 35. Twelve Tools

- **Submit:** https://twelve.tools/submit (confirmed; the page is titled "Pricing", so expect a paid listing)
- **Cost:** Check current price.
- **Needs:** Tool name, URL, short description, logo.

```
Name: Tact MCP
Description: Design and conversion coach for AI agents. One MCP server with page specs, palettes, logos, a 34-check page audit and agent memory. Free plan available.
```

---

### 36. Shipybara

- **Submit:** https://shipybara.com/projects/submit (confirmed; redirects to sign-in)
- **Cost:** A pricing page exists. Check current price.
- **Needs:** Account, project name, URL, tagline, description, logo, images.

```
Tagline: MCP server that gives coding agents design sense and memory
Description: Tact MCP helps a coding agent ship pages that look designed. It hands the agent a page spec, audits the result on 34 checks, and remembers your rules and brand. Works with Claude Code, Cursor and Codex over one endpoint. Free for 50 calls a month.
```

---

### 37. Hashnode

- **Submit:** https://hashnode.com/onboard (confirmed; create an account and a blog, then write a post)
- **Cost:** Free.
- **Needs:** A personal blog on Hashnode, a cover image, up to five tags. This is an article, not a listing. Teach something a reader can use without buying anything, and mention the product once near the end. Set the canonical URL if you also publish it on `tactmcp.com/blog`.

**Title:** How I gave a coding agent a design system over MCP, and what I had to measure

**Subtitle:** Fonts, palettes and a 34-check page audit as tool calls instead of prompt text

**Tags:** `mcp`, `ai`, `design-systems`, `webdev`, `accessibility`

**Outline:**

1. **The problem.** A coding agent writes a working page, but the fonts, colours and section order come from habit. Longer prompts do not fix it reliably. [Add one real before-and-after from your own work.]
2. **Why tools instead of prompts.** A tool call returns the same structured answer every time. Show the response envelope from the README (`ok`, `tool`, `data`, `meta`).
3. **Design decisions as data.** Walk through one `pick_colors` call and one `pick_fonts` call: the input, the tokens that come back, and how contrast is measured against WCAG 2.2 instead of guessed. Include the CSS variables and the Tailwind config.
4. **Composing a page spec.** How `design_page` combines fonts, palette, layout pattern and spacing into one spec, and why the pieces must agree with the single-purpose tools.
5. **The quality gate.** What `audit_page` checks (six categories, 34 checks, a 0 to 100 score), why fixes are returned in priority order, and how `verify_fix` tells the agent whether a change helped or introduced a new problem.
6. **Fetching untrusted URLs safely.** The SSRF protections: DNS resolution, private-range rejection, pinning the validated IP, re-checking redirects, body and time limits.
7. **Keeping the agent on task.** Memory, plan review, missions with one checked step at a time, and checkpoints for context compaction.
8. **What did not work.** [Write this from your own experience. Honest limits make the article worth reading.]
9. **Try it.** The MCP install line, the docs link, the free plan (50 calls a month). One paragraph, no more.

**Closing line:** "The server is at https://www.tactmcp.com/mcp and the docs are at https://www.tactmcp.com/docs. If the audit is wrong about your page, I want to know."

---

### 38. SaaS City

- **Submit:** https://saascity.io/saascity?submit=1 (confirmed; the submit form opens on the site's map page)
- **Cost:** A pricing page exists. Check current price and whether a free listing is offered.
- **Needs:** Product name, URL, tagline, description, logo, category. A SaaS directory and launch platform.

```
Tagline: Design and conversion coach for AI agents
Description: Tact MCP is a SaaS that connects to AI coding agents over MCP. It supplies page specs, fonts, palettes, logos and ad images, audits pages on 34 checks, and gives the agent memory and step-by-step missions. Free (50 calls a month), Pro $7 a month, Builder $19 a month.
Category: Developer tools / AI
```

---

### 39. 500 Tools

- **Submit:** https://500.tools/submit (confirmed)
- **Cost:** Check current price on the form.
- **Needs:** Tool name, URL, short description, logo.

```
Name: Tact MCP
Description: Design and conversion coach for AI agents. An MCP server that gives coding agents page specs, palettes, logos, a 34-check page audit and memory. Free for 50 calls a month.
```

---

### 40. SourceForge

- **Submit:** https://sourceforge.net/software/vendors/ (confirmed from search results for the site's own page; it blocked the direct check). Plans: https://sourceforge.net/software/vendors/pricing/
- **Cost:** SourceForge publishes listing plans. Check current price and whether the basic listing is free.
- **Needs:** This is the business software directory, not open-source project hosting, so a public repo is not required. A vendor account, company details, product description, categories, pricing, features, integrations, logo and screenshots. SourceForge says product pages also appear on Slashdot (section 18). User reviews are shown on the listing.

**Vendor-profile fields:** use the G2 table. SourceForge-specific wording:

```
Product name: Tact MCP
Short description: Design and conversion coach for AI agents
Description: Tact MCP is a design and conversion coach for AI coding agents, delivered as an MCP server and REST API. It gives agents such as Claude Code, Cursor and Codex page specifications, font pairings, colour palettes with measured WCAG 2.2 contrast, layout patterns, logo concepts and ad creatives as structured data. It audits web pages on 34 checks with a score from 0 to 100, and provides agent memory, plan review, step-by-step missions and checkpoints. A library of audited page templates and a shared editor are included.
Categories: AI coding assistants or developer tools; second choice: web design or conversion optimisation [check the current category list]
Pricing: Free plan (50 calls a month). Pro $7 a month. Builder $19 a month.
Deployment: SaaS / cloud
Support: Online, documentation
API: Yes (REST, OpenAPI 3.1, MCP)
```

**Reviews:** real users only. Never faked.

---

### 41. AI Directories

- **Submit:** https://www.aidirectori.es/submit-ai-tool (confirmed)
- **Cost:** The page says submitting your AI tool is free. The site also sells a service that submits your tool to many other directories; that is optional. Check current price before buying it, and note that it would duplicate the work in this kit.
- **Needs:** Tool name, URL, description, category, logo.

```
Name: Tact MCP
Description: A design coach for AI coding agents. Tact MCP gives Claude Code, Cursor or Codex page specs, fonts, palettes with measured contrast, logos and ad images, audits pages on 34 checks, and remembers your rules and brand. Free plan with 50 calls a month.
Category: Developer tools
```

---

### 42. Startup Fame

- **Submit:** https://startupfa.me (submit link not confirmed: the site's bot check blocked the automated request)
- **Cost:** The site's FAQ says it is free. A third-party guide says the free listing requires adding a Startup Fame badge to your home page, and that paid highlight options exist. Check current price and decide whether you want the badge on the site.
- **Needs:** Startup name, URL, tagline, description, logo, image, and the badge if you take the free route.

```
Tagline: Design and conversion coach for AI agents
Description: Tact MCP is one MCP server that coaches any coding agent. It gives the agent design specs, palettes, logos and a page audit with 34 checks, and keeps your rules and brand in memory. Free for 50 calls a month.
```

---

### 43. GitHub

- **Submit:** https://github.com/clujkeebs/tact (returned 404 to a signed-out request on 14 December 2026: the repo is private or not yet published; see check 1 at the top)
- **Cost:** Free.
- **Needs:** A public repo that a stranger can understand in one minute. `DIRECTORIES.md` already suggests a small public repo without the source if the main one stays private.

**Repo checklist:**

- [ ] Repo is public (or a public companion repo exists) and contains no secrets: run `git grep -nE "sk_(live|test)_|tct_live_|whsec_"` first
- [ ] **About description:** `Design and conversion coach for AI agents. MCP server and REST API: page specs, palettes, page audits, memory and missions.`
- [ ] **Website field:** `https://www.tactmcp.com`
- [ ] **Topics:** `mcp`, `mcp-server`, `model-context-protocol`, `ai-agents`, `claude-code`, `cursor`, `developer-tools`, `design-system`, `landing-page`, `accessibility`
- [ ] **Social preview image:** upload `public/opengraph-image.png` (Settings, Social preview)
- [ ] **Licence file:** there is none in the repo today and `package.json` is marked private. Choose a licence, or state "All rights reserved" in the README, before going public
- [ ] `server.json` is present (it is) so the official MCP Registry entry and the repo agree
- [ ] Pin the repo on the profile; add a release tagged with the current version

**README checklist (top of the file, in this order):**

- [ ] One sentence: `Tact MCP is a design and conversion coach for AI coding agents, delivered as an MCP server and REST API.`
- [ ] Install lines for Claude Code, Cursor and Claude Desktop using `https://www.tactmcp.com/mcp`
- [ ] Auth: OAuth 2.1 sign-in or an API key from the dashboard
- [ ] Tool table (31 tools, grouped: memory, planning, research, design, Studio)
- [ ] One example request and response (the `pick_fonts` curl and the envelope)
- [ ] Pricing line and link
- [ ] Links: docs, pricing, changelog, security, privacy, terms, contact
- [ ] Move the operator material (Stripe, Supabase, deployment, test lists) below the fold or into `ARCHITECTURE.md`, so a visitor sees what the product does first

---

### 44. Pitchwall

- **Submit:** https://pitchwall.co/submit (confirmed; free, pro and premium plans are shown, with the form at `/product/submit?plan=free`)
- **Cost:** A free plan is shown. Paid plans: check current price.
- **Needs:** Account, product name, URL, tagline, description, logo, screenshots, category.

```
Tagline: MCP server that gives coding agents design sense and memory
Description: Tact MCP coaches AI coding agents. It supplies a page spec before the agent builds, audits the page on 34 checks after, and keeps your rules and brand in memory. It also draws logos and ad images as SVG. Free for 50 calls a month, then $7 a month.
```

---

### 45. Scroll Launch

- **Submit:** https://www.scrolllaunch.com/dashboard/products/new (confirmed; redirects to sign-in)
- **Cost:** A pricing page exists. Check current price.
- **Needs:** Account, product name, URL, tagline, description, logo, images. The site says products are meant to be found on Google and in AI answers, so use the canonical facts word for word.

```
Tagline: Design and conversion coach for AI agents
Description: Tact MCP is a design and conversion coach for coding agents, delivered as an MCP server and REST API. It works with Claude Code, Cursor, Codex and other MCP clients. It provides page specs, font pairings, colour palettes with measured WCAG 2.2 contrast, a page audit with 34 checks, logos, ad creatives, agent memory, plan review and missions. Pricing: Free (50 calls a month), Pro $7 a month, Builder $19 a month.
```

---

### 46. Rank in Public

- **Submit:** https://rankinpublic.xyz (submit link not confirmed: no public submit page was found, and `/submit` returned 404; sign in and look for the launch form)
- **Cost:** A pricing section exists on the home page. Check current price.
- **Needs:** The site runs launches as tournaments where products are ranked. Expect product name, URL, tagline, description and logo.

```
Tagline: Design and conversion coach for AI agents
Description: Tact MCP is one MCP server that makes a coding agent better at design and at staying on task. Page specs, palettes, logos, a 34-check page audit, memory and missions. Free for 50 calls a month.
```

---

### 47. TinyLaunch

- **Submit:** https://www.tinylaunch.com/dashboard/products/new (confirmed; redirects to sign-in). `tinylaunch.com/submit` returned 404.
- **Cost:** Check current price.
- **Needs:** Account, product name, URL, tagline, description, logo, images. Launches run in periods with votes and comments.

```
Tagline: MCP server that gives coding agents design sense and memory
Description: I built Tact MCP for people who ship with a coding agent. It gives the agent a page spec, scores the finished page out of 100 on 34 checks, and remembers your rules and brand. Try the demo on the home page without an account. Free for 50 calls a month.
```

---

### 48. Tiny Startups

- **Submit:** https://www.tinystartups.com/submit (confirmed). There is also a separate tool form at https://www.tinystartups.com/submit-tool
- **Cost:** Check current price.
- **Needs:** Startup name, URL, tagline, description, logo, founder name or handle. The audience is small, founder-run startups.

```
Tagline: Design and conversion coach for AI agents
Description: Tact MCP is a small, founder-built service. It connects to Claude Code, Cursor or Codex and gives the agent design decisions (page spec, fonts, palette, logo, ad images) and a page audit with a score out of 100. It keeps your rules and brand in memory. Free for 50 calls a month, Pro at $7 a month.
```

---

### 49. Indie Hackers

- **Submit:** https://www.indiehackers.com (submit link not confirmed: the site blocked the automated check; you add a product from your profile and write a post from the "New post" button after signing in)
- **Cost:** Free.
- **Needs:** An account with some history. Indie Hackers readers want the build story, the decisions and real numbers. A post that is only a product announcement gets little response. Share only numbers you actually have.

**Product page fields:**

```
Name: Tact MCP
Tagline: Design and conversion coach for AI agents
Description: One MCP server that coaches any coding agent: memory, plan review, missions, design specs and a graded quality gate. Free for 50 calls a month, Pro $7, Builder $19.
Website: https://www.tactmcp.com
```

**Post:**

```
Title: I launched an MCP server for coding agents at $7 a month. Here is how I priced and built it

Hi IH. I'm the solo founder of Tact MCP, a design and conversion coach for coding agents such as Claude Code and Cursor.

What it does: the agent calls Tact to get a design spec for a page (fonts, palette, layout, spacing), to audit the finished page on 34 checks, and to keep my rules and brand in memory between sessions.

A few decisions that may be useful to others building for agents:

1. The customer is a person, but the user is an agent. People only use the website to sign up, pay, create a key and watch usage. Everything else is an API. So the docs, the OpenAPI file and the llms.txt are generated from the same tool definitions, and they cannot drift.

2. Pricing by calls, with a free tier that lets you judge it. Free is 50 calls a month. Pro is $7 for 2,000. Builder is $19 for 10,000. Cache hits are free, so a repeated call never costs the customer anything.

3. Most tools do not call a model. Fonts, palettes, layouts and the audit are deterministic. That keeps my costs flat and gives the same answer for the same brief.

4. When the quota runs out, the error message is written to be read out by the agent to its user, with the upgrade link. The agent is the sales channel.

5. Paid ads are an experiment with a hard stop: $10 a day, a $150 ceiling, one 14-day cycle, then stop unless a paying account came in under the target.

[Add your real numbers here: sign-ups, calls, paying accounts, what surprised you. If you have none yet, say that it launched this week.]

What I would like help with: where would you look for the first 100 users of a tool whose user is an agent?

https://www.tactmcp.com
```

---

### 50. Wellfound

- **Submit:** https://wellfound.com/onboarding/recruit (confirmed; Wellfound's help centre gives this address for creating a company after you sign in)
- **Cost:** Wellfound says job posts are free. Paid recruiting products: check current price.
- **Needs:** A personal profile first, then a company profile. Wellfound is for hiring and for investors who browse startups. It is worth doing for the company profile and its link even if you are not hiring. Do not post a job you do not intend to fill.

**Company-profile fields:**

| Field | Value |
|---|---|
| Company name | Tact MCP |
| Website | https://www.tactmcp.com |
| One-line pitch | Design and conversion coach for AI agents |
| Description | Use the 150-word description |
| Markets / tags | Developer Tools, Artificial Intelligence, SaaS, Design |
| Company size | [fill in; for a solo founder choose the smallest band] |
| Stage / funding | [fill in; "Bootstrapped" only if that is true] |
| Location | [fill in; or "Remote" if that is true] |
| Founded | [fill in; not in the repo] |
| Founder | Cluj Keebs, with your role |
| Product links | Docs, pricing, GitHub once public |
| Logo and images | From the shared assets |
| Tech stack | Next.js, React, TypeScript, Postgres, Tailwind CSS, Stripe, Model Context Protocol |
| Jobs | None, unless you are hiring |

---

## 4. Getting cited by AI assistants

When someone asks an AI assistant "what MCP server helps a coding agent with design?", the assistant answers from what it has read: the product's own site, directories, review sites, GitHub and forum threads. It is more likely to name a product, and to describe it correctly, when many independent pages say the same thing in the same words. If one listing says "design API", another says "agent memory tool" and a third gives a different price, the assistant has three weak signals instead of one strong one, and it may repeat the wrong fact.

So the work is simple: keep the name, the one-line description and the facts identical on every listing above, and correct every listing on the same day a fact changes.

Three more things help:

- **Keep the product's own machine-readable pages correct.** `https://www.tactmcp.com/llms.txt`, `/openapi.json` and `/api/v1` are generated from the tool definitions. Check after each deploy that they show the production origin and the current tool list.
- **Write facts as plain sentences.** "Tact MCP is a design and conversion coach for AI coding agents" is easy to quote. A slogan is not.
- **Earn real mentions.** A Show HN thread, a Reddit discussion, a Hashnode article and real customer reviews carry more weight than a directory entry. Fake reviews do harm when they are found.

### Canonical facts: keep these identical everywhere

| Fact | Exact wording |
|---|---|
| Product name | Tact MCP |
| Byline | Tact MCP by Cluj Keebs |
| Category sentence | Tact MCP is a design and conversion coach for AI coding agents, delivered as an MCP server and REST API. |
| One-line pitch | Coach any coding agent: memory, plan review, missions, design specs and a graded quality gate. |
| Tagline | Design and conversion coach for AI agents |
| Site tagline | Bring any model. Tact makes it your agent. |
| Website | https://www.tactmcp.com |
| MCP endpoint | https://www.tactmcp.com/mcp (Streamable HTTP) |
| Docs | https://www.tactmcp.com/docs |
| Pricing page | https://www.tactmcp.com/pricing |
| GitHub | https://github.com/clujkeebs/tact (once public) |
| Works with | Claude Code, Cursor, Codex, Claude Desktop and any other MCP client |
| Auth | OAuth 2.1 (authorization code with PKCE) or an API key sent as a bearer token |
| Number of tools | 31 |
| Tool names | `recall`, `remember`, `forget`, `review_plan`, `export_rules`, `start_mission`, `next_step`, `save_checkpoint`, `load_checkpoint`, `context_budget`, `find_skills`, `get_skill`, `find_mcp_servers`, `check_sources`, `design_page`, `audit_page`, `verify_fix`, `pick_fonts`, `pick_colors`, `get_layout_patterns`, `optimize_copy`, `choose_images`, `design_logo`, `make_creatives`, `list_templates`, `create_project`, `remix_site`, `list_projects`, `get_project`, `update_project`, `export_project` |
| Audit | `audit_page` scores a page from 0 to 100 across six categories and 34 checks |
| Design data | 49 font pairings, 39 palettes, 16 page types, contrast measured against WCAG 2.2 |
| Skills | 200+ skills |
| Templates | Audited page templates in eight art directions (Editorial, Kinetic, Product, Poster, Organic, Blueprint); 2,304 pages per the 14 December 2026 changelog, to be confirmed on `/templates` |
| Free plan | 50 calls a month |
| Pro plan | $7 a month, 2,000 calls |
| Builder plan | $19 a month, 10,000 calls, unlimited `audit_page` |
| Billing notes | Cache hits are free. Mission mode, skills, checkpoints and Studio tools are unmetered. Refunds within 14 days (see `/terms`). |
| Support | Contact form at https://www.tactmcp.com/contact; a person replies within two working days |
| Maker | Cluj Keebs |

### Facts to leave out until they are true and can be shown

- User, customer, download or revenue numbers
- Testimonials, star ratings and review counts
- Customer logos, "used by" or "trusted by" lines
- Awards, rankings, badges and "number one" claims
- Funding, investors and team size
- Comparisons that claim Tact is better than a named product without a test you can link to
- Any promise about conversion uplift: the audit is a set of rules, not a forecast

### When a fact changes

1. Update `src/lib/seo.ts`, `src/lib/plans.ts`, `server.json` and `DIRECTORIES.md` first, so the site and registry are right.
2. Update the canonical facts table in this file.
3. Work down the tick-box lists in section 2 and edit each listing.
4. Note the date here: last full consistency pass on [date].
