# Tact MCP on X: launch kit

Tact MCP by Cluj Keebs. This file covers the X (Twitter) ads launch, run from **@samuel_hustles** (https://x.com/samuel_hustles). The bio and profile checklist are in `LAUNCH_50.md` under "X profile". The Reddit and Google plan lives in `ADS_PLAYBOOK.md`.

## The goal, in numbers

The target is **$1,000 a month** in recurring revenue. That takes paying accounts, not clicks:

| Mix | Accounts | Monthly revenue |
| --- | --- | --- |
| Builder only ($19) | 53 | $1,007 |
| Pro only ($7) | 143 | $1,001 |
| Realistic mix | 30 Builder + 62 Pro | $1,004 |

Judge X spend on cost per **paying** account. A Pro account earns $7 a month, so paying $30 to get one takes over four months to recover. Push the Builder plan and mission mode in ads, because that's where the payback is.

## 1. Set up the X pixel (10 minutes)

1. In X Ads, go to **Tools**, then **Events Manager**, then **Add event source**, then **Install with pixel code**. Copy the **pixel ID**, the short code in `twq('config','XXXXX')`.
2. In the same place, create two events:
   - **Sign up**: copy its event ID, which looks like `tw-XXXXX-yyyyy`.
   - **Purchase**: copy its event ID.
3. In Railway, open the **tact** service, then **Variables**, and add:
   - `NEXT_PUBLIC_X_PIXEL_ID` = the pixel ID
   - `NEXT_PUBLIC_X_EVENT_SIGNUP` = the sign-up event ID
   - `NEXT_PUBLIC_X_EVENT_PURCHASE` = the purchase event ID
4. Redeploy. These values are baked in at build time, so the redeploy is required.
5. Open the site in a private window and click **Allow** on the cookie bar. X Events Manager should show the pixel as **Active** within about 20 minutes. The X Pixel Helper browser extension shows it live.

How it behaves:
- The pixel loads **only after a visitor allows analytics**. If they decline, nothing loads from X.
- The cookie bar and the privacy page mention X automatically once the pixel ID is set.
- **Sign up** fires when a new account is created.
- **Purchase** fires when an upgrade succeeds, with the plan price as the value in USD.
- Page views come from the pixel itself.

## 2. Tracking links

Use these as the ad destination so sign-ups are credited to the right ad (the dashboard reads `utm_*`):

```
https://www.tactmcp.com/?utm_source=x&utm_medium=paid&utm_campaign=launch&utm_content=mission
https://www.tactmcp.com/?utm_source=x&utm_medium=paid&utm_campaign=launch&utm_content=taste
https://www.tactmcp.com/pricing?utm_source=x&utm_medium=paid&utm_campaign=launch&utm_content=builder
```

Swap the host once a custom domain is connected.

## 3. Campaign setup

- **Objective:** website traffic for the first $50. Switch to **website conversions** (optimise for Sign up) once the pixel has logged about 20 sign-ups.
- **Budget:** $10–15 a day, with a $150 total cap for the first test.
- **Placement:** home timelines and search. Turn off the audience network.
- **Targeting:**
  - Follower look-alikes of accounts whose followers build with coding agents, for example the official accounts of Anthropic, Claude, Cursor, Vercel, Supabase and Lovable. Check each one in the X Ads targeting search.
  - Keywords: `claude code`, `cursor ai`, `mcp server`, `model context protocol`, `vibe coding`, `ai agent`, `landing page`, `indie hacker`, `build in public`.
- **Exclude:** job seekers, plus the keywords `crypto`, `airdrop` and `giveaway`.
- **Creative:** the site's social card (`/opengraph-image.png`, 1200×630), or a 15–30 second screen recording of mission mode building a page.

## 4. Ad copy

These are under 280 characters, and every claim is true today. Rotate three at a time. Keep the winner, replace the loser weekly.

**A: Rules** (the tracking tag stays `utm_content=taste`)
> Your coding agent forgets your rules after a few compactions. Tact MCP hands them back on every task, with the skills that apply, the tools to use and a plan with checks. One MCP server. 50 free calls a month, no card.

**B: Mission mode**
> Give your agent a goal. Tact MCP plans it and hands over one checked step at a time. Each coding plan has a step that counts as done only with the command that was run and what it printed. Free to start.

**C: Skills**
> Installed skills that never fire? Tact MCP picks the ones that apply to the task and hands them to your coding agent at the start, from its library and from the ones you saved. Works in Claude Code, Codex and any MCP client. 50 free calls a month.

**D: MCP research**
> Dozens of MCP servers loaded and no idea which earn their place? Tact MCP records what you have installed and tells your agent which to use for the task. It can also search the official MCP Registry and check a server before recommending it. Free to start.

**E: Builder push (pricing link)**
> Make your coding agent do the job your way, every time. Tact MCP: your rules, skills, plugins and connectors on every task, a plan with checks, and the lessons from last time. Builder plan for people who ship weekly.

Don't claim user counts, revenue, testimonials or "the best". Ads with invented proof get rejected, and the site's own rules forbid it.

## 5. Weekly decision rule

| Signal after $50 spent | Action |
| --- | --- |
| Link click-through under 0.5% | Change the creative before changing the targeting |
| Clicks but no sign-ups (more than 60 clicks, 0 sign-ups) | The landing page is the problem. Run `audit_page` on `/` and fix the top findings |
| Cost per sign-up under $8 | Keep going and raise the budget 20% |
| Paying accounts at a cost of $60 or less each | Scale: the money comes back within 2–3 months on Builder |
| $150 spent, 0 paying accounts | Pause. Rework the offer before spending more |
