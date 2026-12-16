# Roadmap

The 500 ideas, ranked by (expected MRR + user reach) / effort. Each is scored 1 to 5 on MRR (how directly
it earns or keeps paying users), reach (how many users touch it) and effort (how much work). The scores are
judgment, written down in `scripts/roadmap.mjs` so they can be argued with; they are not measured revenue.

Shipped: 96 of 500. Built in this release: 22, each with an eval in `tests/evals.test.ts`.
Regenerate with `node scripts/roadmap.mjs`.

## Built in this release

| # | Idea | Score | Where |
|---|------|-------|-------|
| 14 | Detect when a prompt is really a rule ("never do X") and save it as one. | 9 | intake.ts standingRules(): "from now on / never ..." saved as a rule |
| 3 | Split one message with five asks into five tracked jobs. | 8 | intake.ts splitAsks(): contract.jobs |
| 15 | Detect when a prompt is really feedback on the last run and log it as a lesson. | 8 | intake.ts userFeedback(): "that was wrong" kept as a lesson |
| 38 | Show the user what Tact learned this week in five lines. | 8 | profile.learned_this_week |
| 139 | Single "today" view: max 3 things for the user. | 8 | check_in.today: three lines |
| 174 | "Tokens saved" counter on the dashboard as a selling point. | 8 | dashboard Recent runs: tokens saved across starts |
| 183 | Memory conflict detection with one-line resolution. | 8 | remember reports what it superseded |
| 12 | Detect "do it again" and pull the last similar run as a template. | 7 | intake.ts AGAIN: "do it again" reruns the last job |
| 13 | Detect a request that repeats an open task and merge it instead of opening a new one. | 7 | run.ts: an open run of the same job is merged into the new one |
| 43 | Detect when a rule has gone stale (not applied in 30 days) and ask once. | 7 | profile.maybe_stale: rules untouched for 30 days |
| 180 | Lessons that prevented a repeat get promoted. | 7 | lessons credited when the run is verified, ranked first |
| 181 | Lessons that never fire get demoted. | 7 | lessons shown six times without a verified run are pruned |
| 182 | Memory dedupe keeps the fuller wording. | 7 | remember keeps the fuller wording |
| 6 | Fix typos and voice-to-text errors before classifying ("tagged MCP" = Tact MCP). | 6 | intake.ts fixVoice(): "tac" / "tagged MCP" read as Tact |
| 24 | Score the intake: how many assumptions were made, show them, let the user flip any. | 6 | contract.sure plus contract.assumptions |
| 134 | Cap open tasks per project at 7. | 6 | run.ts OPEN_CAP: 7 open runs per project |
| 215 | Skill license check before import. | 5 | scripts/import-skills.mjs license check |
| 28 | "Tune Tact for this place": user says "work better in X", Tact builds a scoped profile for X. | 4.5 | profile.ts: "tune Tact for this place" profile per user, project and client |
| 201 | Load the few hundred skills from the open-source libraries into one catalog. | 4.5 | 3,098 skills imported with attribution (this release, see THIRD_PARTY.md) |
| 177 | Time-aware memory: newer facts supersede older ones. | 4 | memory.ts conflicts(): newer memory supersedes the older one |
| 171 | Measure which memories actually changed outcomes; prune the rest. | 3.5 | memory.ts creditLessons(): lessons pruned by outcome |
| 285 | License check before copying code. | 3 | import license check |

## Next, ranked

The open ideas, best first. MRR, reach and effort are 1 to 5.

| Rank | # | Idea | MRR | Reach | Effort | Score |
|------|---|------|-----|-------|--------|-------|
| 1 | 330 | Listing on every MCP directory and registry. (founder's call) | 4 | 5 | 1 | 9 |
| 2 | 333 | Free tier generous enough to hook (50 calls). (founder's call) | 4 | 5 | 1 | 9 |
| 3 | 364 | Free trial of Builder on signup. (founder's call) | 5 | 3 | 1 | 8 |
| 4 | 105 | Ask at most one question, as a choice with a recommended default. | 2 | 5 | 1 | 7 |
| 5 | 107 | Show proof as a link or screenshot, not a claim. | 2 | 5 | 1 | 7 |
| 6 | 108 | Mirror the user's language and slang level. | 2 | 5 | 1 | 7 |
| 7 | 109 | Never tell the user something they already did (check sent mail first). | 2 | 5 | 1 | 7 |
| 8 | 110 | Never send an update before checking what changed since the last one. | 2 | 5 | 1 | 7 |
| 9 | 111 | Plain words over jargon; explain jargon only when asked. | 2 | 5 | 1 | 7 |
| 10 | 112 | One message per milestone, not per step. | 2 | 5 | 1 | 7 |
| 11 | 113 | Mobile-first formatting: short lines, no wide tables. | 2 | 5 | 1 | 7 |
| 12 | 114 | Warn first, in one line, when something is risky. | 2 | 5 | 1 | 7 |
| 13 | 115 | Admit failure in the first sentence. | 2 | 5 | 1 | 7 |
| 14 | 116 | Say "I don't know" instead of guessing facts. | 2 | 5 | 1 | 7 |
| 15 | 118 | Sign each report with what Tact itself learned from the run. | 2 | 5 | 1 | 7 |
| 16 | 121 | Quiet hours for school or sleep. | 2 | 5 | 1 | 7 |
| 17 | 122 | Digest mode for low-priority updates. | 2 | 5 | 1 | 7 |
| 18 | 123 | Voice-friendly summaries for listening while busy. | 2 | 5 | 1 | 7 |
| 19 | 124 | Agent-to-agent messages use a compact format, never shown to the user. | 2 | 5 | 1 | 7 |
| 20 | 125 | A "why" link on every decision for when the user wants detail. | 2 | 5 | 1 | 7 |
| 21 | 143 | Flag projects with no progress for 2 weeks and ask: keep, pause or kill. | 3 | 4 | 1 | 7 |
| 22 | 363 | Pricing page with a calculator of tokens saved. | 4 | 3 | 1 | 7 |
| 23 | 469 | User can say "that's wrong about me" and Tact fixes it everywhere. | 3 | 4 | 1 | 7 |
| 24 | 59 | Kill tasks that moved nothing three times in a row. | 3 | 3 | 1 | 6 |
| 25 | 354 | Annual discount. (founder's call) | 4 | 2 | 1 | 6 |
| 26 | 327 | Split-screen demo video: plain agent vs Tact on the same slang prompt. (founder's call) | 5 | 5 | 2 | 5 |
| 27 | 329 | Product Hunt launch with the benchmark. (founder's call) | 5 | 5 | 2 | 5 |
| 28 | 349 | Onboarding that shows value in the first 60 seconds. | 5 | 5 | 2 | 5 |
| 29 | 332 | Cursor/Grok Build, Codex, Gemini install buttons. | 4 | 5 | 2 | 4.5 |
| 30 | 451 | First-run interview in 5 questions max, then learn the rest from work. | 4 | 5 | 2 | 4.5 |
| 31 | 409 | Track Tact's own MRR on its scoreboard. | 3 | 1 | 1 | 4 |
| 32 | 416 | Publish the 500-idea list as a roadmap. | 2 | 2 | 1 | 4 |
| 33 | 425 | Tact picks the next feature by expected MRR. | 3 | 1 | 1 | 4 |
| 34 | 5 | Detect mood and urgency (caps, "bro", "dead ass") and raise priority, not verbosity. | 3 | 5 | 2 | 4 |
| 35 | 8 | Flag contradictions inside one prompt and resolve them with the newest wording. | 3 | 5 | 2 | 4 |
| 36 | 10 | Strip filler and hype words from the agent's copy, keep them in the log. | 3 | 5 | 2 | 4 |
| 37 | 17 | Estimate tokens and time for the job before starting. | 3 | 5 | 2 | 4 |
| 38 | 21 | Detect a question that needs a fact and route it to a source check first. | 3 | 5 | 2 | 4 |
| 39 | 27 | Seed dictionary from the first 20 runs automatically. | 4 | 4 | 2 | 4 |
| 40 | 29 | Per-project personalities: strict for money projects, loose for experiments. | 4 | 4 | 2 | 4 |
| 41 | 30 | Learn the user's reply length taste from what they skim versus read. | 4 | 4 | 2 | 4 |
| 42 | 31 | Learn which updates the user ignores and stop sending them. | 4 | 4 | 2 | 4 |
| 43 | 32 | Learn the user's schedule (school hours) and queue questions for free time. | 4 | 4 | 2 | 4 |
| 44 | 33 | Learn the user's no-go list (never cold-pitch strangers, never ask for SMS codes). | 4 | 4 | 2 | 4 |
| 45 | 34 | Learn which tools the user trusts and prefer them. | 4 | 4 | 2 | 4 |
| 46 | 35 | Learn what "done" means per user: shipped live, not "code written". | 4 | 4 | 2 | 4 |
| 47 | 40 | Confidence on each learned rule; low-confidence rules are suggestions, not orders. | 4 | 4 | 2 | 4 |
| 48 | 41 | Import preferences from CLAUDE.md, AGENTS.md, Cursor rules and memory exports. | 4 | 4 | 2 | 4 |
| 49 | 46 | Tone mirror: agents write the way the user writes, minus the swearing. | 4 | 4 | 2 | 4 |
| 50 | 47 | Per-user banned phrases list for agent output. | 4 | 4 | 2 | 4 |
| 51 | 48 | Per-user emoji and formatting rules. | 4 | 4 | 2 | 4 |
| 52 | 49 | Learn which kind of proof convinces the user (screenshot, number, live link). | 4 | 4 | 2 | 4 |
| 53 | 91 | Morning brief: what changed, what moved, what needs you, under 8 lines. | 4 | 4 | 2 | 4 |
| 54 | 326 | One-line pitch: "You say cook. Tact knows what you mean." | 4 | 4 | 2 | 4 |
| 55 | 328 | Daily X posts from real Tact runs (numbers, before/after). | 4 | 4 | 2 | 4 |
| 56 | 334 | Referral: give a month, get a month. (founder's call) | 4 | 4 | 2 | 4 |
| 57 | 335 | Public "Tact learned" stats counter. | 4 | 4 | 2 | 4 |
| 58 | 336 | Template and skill galleries as SEO pages. | 4 | 4 | 2 | 4 |
| 59 | 337 | Blog posts from real lessons Tact learned (anonymized). | 4 | 4 | 2 | 4 |
| 60 | 338 | YouTube shorts: one prompt, one result, 30 seconds. | 4 | 4 | 2 | 4 |
| 61 | 339 | Open-source core, paid cloud. | 4 | 4 | 2 | 4 |
| 62 | 340 | Discord or Telegram community for skill sharing. | 4 | 4 | 2 | 4 |
| 63 | 341 | Creator program: builders with audiences get Pro free. (founder's call) | 4 | 4 | 2 | 4 |
| 64 | 342 | Sponsorship pitches to AI tool companies. (founder's call) | 4 | 4 | 2 | 4 |
| 65 | 343 | Integrations page with every connector Tact knows. | 4 | 4 | 2 | 4 |
| 66 | 344 | Case studies from the founder's own projects. | 4 | 4 | 2 | 4 |
| 67 | 345 | "Tact score" badge for repos and sites. | 4 | 4 | 2 | 4 |
| 68 | 346 | Weekly changelog posts. | 4 | 4 | 2 | 4 |
| 69 | 347 | Hackathon sponsorship with Tact required. (founder's call) | 4 | 4 | 2 | 4 |
| 70 | 348 | Comparison pages vs other agent tools (honest). | 4 | 4 | 2 | 4 |
| 71 | 350 | Waitlist for team plan to gauge demand. | 4 | 4 | 2 | 4 |
| 72 | 452 | Build a living profile: goals, projects, tools, rules, schedule, taste. | 4 | 4 | 2 | 4 |
| 73 | 453 | Detect the user's top goal and weight every ranking toward it. | 4 | 4 | 2 | 4 |
| 74 | 51 | Every project has a scoreboard of 3 to 5 numbers. | 4 | 3 | 2 | 3.5 |
| 75 | 93 | Detect a stuck agent (same error twice) and switch approach. | 3 | 4 | 2 | 3.5 |
| 76 | 94 | Detect a loop (same file edited 5 times) and stop with a diagnosis. | 3 | 4 | 2 | 3.5 |
| 77 | 129 | User's list holds only physical steps only they can do. | 3 | 4 | 2 | 3.5 |
| 78 | 130 | Ideas live in an idea inbox, never on the board. | 3 | 4 | 2 | 3.5 |
| 79 | 131 | One thread per project; old runs collapse into a summary. | 3 | 4 | 2 | 3.5 |
| 80 | 132 | Archive dead projects and stop mentioning them. | 3 | 4 | 2 | 3.5 |
| 81 | 133 | "Pause project" that silences everything for it. | 3 | 4 | 2 | 3.5 |
| 82 | 136 | Weekly cleanup run that reports what it closed. | 3 | 4 | 2 | 3.5 |
| 83 | 137 | Detect chats about the same project across clients and link them. | 3 | 4 | 2 | 3.5 |
| 84 | 138 | Kill orphan files and branches agents leave behind. | 3 | 4 | 2 | 3.5 |
| 85 | 140 | Collapse 50 notifications into one digest. | 3 | 4 | 2 | 3.5 |
| 86 | 141 | Delete drafts nobody approved after 14 days. | 3 | 4 | 2 | 3.5 |
| 87 | 142 | Tag every artifact with its project. | 3 | 4 | 2 | 3.5 |
| 88 | 144 | Dashboard of all projects on one screen. | 3 | 4 | 2 | 3.5 |
| 89 | 145 | Never create a new doc when an existing one fits. | 3 | 4 | 2 | 3.5 |
| 90 | 146 | Never create a new to-do list app; use the one board. | 3 | 4 | 2 | 3.5 |
| 91 | 147 | De-dupe skills: one skill per job, warn on overlaps. | 3 | 4 | 2 | 3.5 |
| 92 | 148 | De-dupe MCP servers: show which ones earn their place. | 3 | 4 | 2 | 3.5 |
| 93 | 149 | Unused-tool report: servers never called in 30 days. | 3 | 4 | 2 | 3.5 |
| 94 | 150 | "Inbox zero" for agent questions. | 3 | 4 | 2 | 3.5 |
| 95 | 199 | Memory compression: merge 10 similar lessons into one rule. | 3 | 4 | 2 | 3.5 |
| 96 | 353 | Usage-based add-on for heavy agents. | 5 | 2 | 2 | 3.5 |
| 97 | 355 | Paid skill packs. | 5 | 2 | 2 | 3.5 |
| 98 | 356 | Revenue share for skill authors. | 5 | 2 | 2 | 3.5 |
| 99 | 360 | Paid "Tact tunes your setup" one-time service. | 5 | 2 | 2 | 3.5 |
| 100 | 361 | Credits for overnight runs. | 5 | 2 | 2 | 3.5 |
| 101 | 362 | Affiliate payouts for creators. | 5 | 2 | 2 | 3.5 |
| 102 | 368 | Invoice-friendly for companies. | 5 | 2 | 2 | 3.5 |
| 103 | 369 | Student discount. (founder's call) | 5 | 2 | 2 | 3.5 |
| 104 | 370 | Nonprofit discount. (founder's call) | 5 | 2 | 2 | 3.5 |
| 105 | 371 | Lifetime deal for early adopters (capped). (founder's call) | 5 | 2 | 2 | 3.5 |
| 106 | 372 | Priority support tier. | 5 | 2 | 2 | 3.5 |
| 107 | 373 | Marketplace fee on paid skills. | 5 | 2 | 2 | 3.5 |
| 108 | 374 | Sponsored skills (clearly labeled). | 5 | 2 | 2 | 3.5 |
| 109 | 375 | Revenue dashboard for the founder. | 5 | 2 | 2 | 3.5 |
| 110 | 401 | Run TCG Speed Shipper growth through Tact daily. (founder's call) | 2 | 1 | 1 | 3 |
| 111 | 402 | Run the Vibemas launch checklist through Tact. (founder's call) | 2 | 1 | 1 | 3 |
| 112 | 403 | Run the daily X post draft through Tact. (founder's call) | 2 | 1 | 1 | 3 |
| 113 | 404 | Run eBay listing quality through Tact. (founder's call) | 2 | 1 | 1 | 3 |
| 114 | 405 | Run Halflight product pages through the design gate. (founder's call) | 2 | 1 | 1 | 3 |
| 115 | 406 | Run mini poker sponsor outreach drafts through Tact. (founder's call) | 2 | 1 | 1 | 3 |
| 116 | 407 | Use Tact to close stale projects on the board. | 2 | 1 | 1 | 3 |
| 117 | 408 | Use Tact to keep school first in every schedule. | 2 | 1 | 1 | 3 |
| 118 | 410 | Weekly "what Tact did for me" post. | 2 | 1 | 1 | 3 |
| 119 | 411 | Record every fail as content. | 2 | 1 | 1 | 3 |
| 120 | 412 | Use Tact evals as a public trust signal. | 2 | 1 | 1 | 3 |
| 121 | 413 | Let followers send prompts to test Tact live. | 2 | 1 | 1 | 3 |
| 122 | 414 | Livestream a Tact "cook" session. (founder's call) | 2 | 1 | 1 | 3 |
| 123 | 415 | Ship one Tact improvement per day. | 2 | 1 | 1 | 3 |
| 124 | 417 | Let users vote on the roadmap. | 2 | 1 | 1 | 3 |
| 125 | 418 | Turn every user complaint into a task automatically. | 2 | 1 | 1 | 3 |
| 126 | 419 | Reply to every early user personally. (founder's call) | 2 | 1 | 1 | 3 |
| 127 | 420 | Track time saved per day. | 2 | 1 | 1 | 3 |
| 128 | 421 | Show the founder dashboard publicly (numbers only). | 2 | 1 | 1 | 3 |
| 129 | 422 | Build-in-public thread per feature. | 2 | 1 | 1 | 3 |
| 130 | 423 | Tact writes its own release notes. | 2 | 1 | 1 | 3 |
| 131 | 424 | Tact runs its own Product Hunt prep. | 2 | 1 | 1 | 3 |
| 132 | 44 | Profiles per role: builder, seller, student, marketer. | 3 | 3 | 2 | 3 |
| 133 | 119 | Detect user frustration and switch to shortest-possible mode. | 2 | 4 | 2 | 3 |
| 134 | 186 | Memory health report: size, stale, conflicting. | 2 | 4 | 2 | 3 |
| 135 | 281 | Spend caps per day and per project. | 2 | 4 | 2 | 3 |
| 136 | 282 | Paper mode first for trading bots. | 2 | 4 | 2 | 3 |
| 137 | 284 | Secret scan before any commit. | 2 | 4 | 2 | 3 |
| 138 | 286 | Deletes go to trash, never hard delete without a yes. | 2 | 4 | 2 | 3 |
| 139 | 287 | Audit log of every action with reason. | 2 | 4 | 2 | 3 |
| 140 | 288 | Dry-run mode for any destructive job. | 2 | 4 | 2 | 3 |
| 141 | 289 | Rate limits per external service. | 2 | 4 | 2 | 3 |
| 142 | 290 | Legal pages flagged for a real lawyer, never invented. | 2 | 4 | 2 | 3 |
| 143 | 292 | Impersonation check on any page that names a real brand. | 2 | 4 | 2 | 3 |
| 144 | 293 | Data minimization: store only what helps. | 2 | 4 | 2 | 3 |
| 145 | 294 | User data export and delete in one click. | 2 | 4 | 2 | 3 |
| 146 | 295 | Per-user privacy settings for what Tact learns. | 2 | 4 | 2 | 3 |
| 147 | 296 | Age-appropriate defaults when signals suggest a young user. | 2 | 4 | 2 | 3 |
| 148 | 297 | Two-step confirm for irreversible actions. | 2 | 4 | 2 | 3 |
| 149 | 298 | Detect when an agent tries to bypass a block and stop it. | 2 | 4 | 2 | 3 |
| 150 | 299 | Safety report in every weekly digest. | 2 | 4 | 2 | 3 |
| 151 | 365 | Win-back emails for churned users. | 4 | 2 | 2 | 3 |
| 152 | 25 | Learn from corrections: every "no, I meant" updates the intake model for that user. | 4 | 4 | 3 | 2.67 |
| 153 | 37 | User-editable "How I work" page that Tact keeps in sync with what it learned. | 4 | 4 | 3 | 2.67 |
| 154 | 77 | Sources for opportunities: goals, competitors, reviews, Reddit complaints, errors, analytics. | 4 | 4 | 3 | 2.67 |
| 155 | 81 | Auto-resume the blocked item the moment the user answers. | 4 | 4 | 3 | 2.67 |
| 156 | 82 | Daily competitor sweep per project. | 4 | 4 | 3 | 2.67 |
| 157 | 83 | Daily complaint mining from forums and reviews. | 4 | 4 | 3 | 2.67 |
| 158 | 84 | Daily broken-link and uptime check on every live site. | 4 | 4 | 3 | 2.67 |
| 159 | 85 | Weekly pricing check against competitors. | 4 | 4 | 3 | 2.67 |
| 160 | 86 | Weekly SEO check and fixes. | 4 | 4 | 3 | 2.67 |
| 161 | 87 | Idea inbox: agents drop ideas there, not on the user's board. | 4 | 4 | 3 | 2.67 |
| 162 | 88 | Promote an idea to a task only when it ranks top 5. | 4 | 4 | 3 | 2.67 |
| 163 | 89 | Stop rules: budget cap, time cap, and "needs user" cap per day. | 4 | 4 | 3 | 2.67 |
| 164 | 95 | Agents argue: a second agent critiques the plan before risky work. | 4 | 4 | 3 | 2.67 |
| 165 | 96 | Reviewer agent that has not seen the work grades it. | 4 | 4 | 3 | 2.67 |
| 166 | 99 | "What would a cracked founder do next" prompt as a ranking tiebreaker. | 4 | 4 | 3 | 2.67 |
| 167 | 154 | Compress tool outputs (logs, diffs) before they reach the model. | 3 | 5 | 3 | 2.67 |
| 168 | 156 | Cache stable context (rules, brand) as a reusable prefix. | 3 | 5 | 3 | 2.67 |
| 169 | 157 | Prompt caching hints per client. | 3 | 5 | 3 | 2.67 |
| 170 | 158 | Token budget per run with a warning at 80%. | 3 | 5 | 3 | 2.67 |
| 171 | 161 | Strip base64 images and huge JSON from context automatically. | 3 | 5 | 3 | 2.67 |
| 172 | 162 | Summaries of large files kept and refreshed on change. | 3 | 5 | 3 | 2.67 |
| 173 | 163 | Repo map (symbols and files) instead of directory dumps. | 3 | 5 | 3 | 2.67 |
| 174 | 164 | Diff-only context on edits. | 3 | 5 | 3 | 2.67 |
| 175 | 166 | Detect context rot (agent forgetting rules) and re-inject rules. | 3 | 5 | 3 | 2.67 |
| 176 | 168 | Shared context between agents through Tact, not copy-paste. | 3 | 5 | 3 | 2.67 |
| 177 | 169 | One-line context for subagents, full context for the lead. | 3 | 5 | 3 | 2.67 |
| 178 | 170 | Auto-drop instructions that never changed any output. | 3 | 5 | 3 | 2.67 |
| 179 | 172 | Budget-aware plans: cheaper plan offered when tokens run low. | 3 | 5 | 3 | 2.67 |
| 180 | 173 | Weekly token report per client. | 3 | 5 | 3 | 2.67 |
| 181 | 175 | Benchmark: same task with and without Tact, published. | 4 | 4 | 3 | 2.67 |
| 182 | 178 | Lessons attach to the job type, not just keywords. | 4 | 4 | 3 | 2.67 |
| 183 | 185 | Memory of what the user praised, verbatim. | 4 | 4 | 3 | 2.67 |
| 184 | 189 | "Tact knows" page the user can read and edit. | 4 | 4 | 3 | 2.67 |
| 185 | 192 | Learn per-model quirks (this model forgets X) and patch them. | 4 | 4 | 3 | 2.67 |
| 186 | 194 | Learn the user's accounts and which connector reaches each. | 4 | 4 | 3 | 2.67 |
| 187 | 195 | Learn common failures per platform (Railway, Vercel) with fixes. | 4 | 4 | 3 | 2.67 |
| 188 | 198 | Monthly "Tact got smarter" changelog per user. | 4 | 4 | 3 | 2.67 |
| 189 | 200 | Memory budget per user with smart eviction. | 4 | 4 | 3 | 2.67 |
| 190 | 303 | Public benchmark page: with Tact vs without. | 4 | 4 | 3 | 2.67 |
| 191 | 352 | Team plan with shared rules and board. | 5 | 3 | 3 | 2.67 |
| 192 | 376 | Slack, Discord and Telegram as command channels. | 4 | 4 | 3 | 2.67 |
| 193 | 454 | Learn which projects the user actually cares about from time spent. | 4 | 4 | 3 | 2.67 |
| 194 | 455 | Learn the user's skill level per area and adjust explanations. | 4 | 4 | 3 | 2.67 |
| 195 | 456 | Learn the user's risk tolerance per area (money, posting, code). | 4 | 4 | 3 | 2.67 |
| 196 | 457 | Learn when the user wants to be asked versus told. | 4 | 4 | 3 | 2.67 |
| 197 | 458 | Learn the user's best working hours and schedule heavy reviews then. | 4 | 4 | 3 | 2.67 |
| 198 | 459 | Learn the user's devices (iPad only, no Mac) and pick tools that work there. | 4 | 4 | 3 | 2.67 |
| 199 | 460 | Learn the user's accounts and logins needed per project. | 4 | 4 | 3 | 2.67 |
| 200 | 461 | Learn recurring weekly patterns (Saturday launches, weekday school). | 4 | 4 | 3 | 2.67 |
| 201 | 462 | Learn which people matter to the user's work and their roles. | 4 | 4 | 3 | 2.67 |
| 202 | 463 | Learn the user's money situation only as stated, and respect budgets. | 4 | 4 | 3 | 2.67 |
| 203 | 464 | Learn the user's audience per channel. | 4 | 4 | 3 | 2.67 |
| 204 | 465 | Detect goal shifts ("locking in for 6 months") and re-rank everything. | 4 | 4 | 3 | 2.67 |
| 205 | 466 | Detect burnout signals and suggest fewer projects. | 4 | 4 | 3 | 2.67 |
| 206 | 467 | Ask one smart question per week to fill the biggest gap in the profile. | 4 | 4 | 3 | 2.67 |
| 207 | 468 | Profile confidence meter on the dashboard. | 4 | 4 | 3 | 2.67 |
| 208 | 470 | Profile travels with the user to every client. | 4 | 4 | 3 | 2.67 |
| 209 | 471 | Profile privacy levels: what agents may see per client. | 4 | 4 | 3 | 2.67 |
| 210 | 472 | Never store sensitive data the user did not choose to share. | 4 | 4 | 3 | 2.67 |
| 211 | 473 | Learn from the user's edits to agent output (what they cut, what they add). | 4 | 4 | 3 | 2.67 |
| 212 | 474 | Learn the user's taste from what they approve fast versus slow. | 4 | 4 | 3 | 2.67 |
| 213 | 475 | Yearly "Tact knows you" recap. | 4 | 4 | 3 | 2.67 |
| 214 | 74 | "Optimize" on Tact itself: Tact runs its own scoreboard publicly. | 3 | 2 | 2 | 2.5 |
| 215 | 120 | Notification budget: max N pings per day. | 2 | 3 | 2 | 2.5 |
| 216 | 135 | Each task has an owner, a number it moves and a due date or it gets closed. | 2 | 3 | 2 | 2.5 |
| 217 | 259 | Kill switch per agent. | 2 | 3 | 2 | 2.5 |
| 218 | 52 | Auto-detect the right metric per project type (SaaS: MRR, shop: sales, coin: holders). | 4 | 3 | 3 | 2.33 |
| 219 | 54 | If no metric exists, first move is adding tracking. | 4 | 3 | 3 | 2.33 |
| 220 | 57 | Weekly trend line per project. | 4 | 3 | 3 | 2.33 |
| 221 | 60 | Rank work by expected number moved per hour. | 4 | 3 | 3 | 2.33 |
| 222 | 62 | Load time, bundle size, error rate as default code metrics. | 4 | 3 | 3 | 2.33 |
| 223 | 63 | Conversion funnel tracking from landing to paid. | 4 | 3 | 3 | 2.33 |
| 224 | 65 | Time-to-first-useful-output per run. | 4 | 3 | 3 | 2.33 |
| 225 | 66 | Agent idle time as a metric (lower is better). | 4 | 3 | 3 | 2.33 |
| 226 | 67 | Questions asked per run as a metric (fewer is better). | 4 | 3 | 3 | 2.33 |
| 227 | 68 | Redo rate: how often the user rejects output. | 4 | 3 | 3 | 2.33 |
| 228 | 72 | Show the cost of each run next to what it moved. | 4 | 3 | 3 | 2.33 |
| 229 | 73 | Celebrate real wins in one line, never fake ones. | 4 | 3 | 3 | 2.33 |
| 230 | 75 | Monthly "what actually moved" report. | 4 | 3 | 3 | 2.33 |
| 231 | 187 | Import memory from Claude, ChatGPT, Mem0, Notion. | 4 | 3 | 3 | 2.33 |
| 232 | 204 | Skill compatibility check against the user's rules. | 3 | 4 | 3 | 2.33 |
| 233 | 205 | Skill rewrite to the user's style on install. | 3 | 4 | 3 | 2.33 |
| 234 | 208 | Skill versioning with rollback. | 3 | 4 | 3 | 2.33 |
| 235 | 209 | Skill A/B test: two skills on similar jobs, keep the winner. | 3 | 4 | 3 | 2.33 |
| 236 | 211 | Skill gap detector: job types with no good skill. | 3 | 4 | 3 | 2.33 |
| 237 | 212 | Skill bundles per role (seller, founder, designer, marketer). | 3 | 4 | 3 | 2.33 |
| 238 | 214 | Skills that call other skills (chains). | 3 | 4 | 3 | 2.33 |
| 239 | 217 | Skill usage stats on the dashboard. | 3 | 4 | 3 | 2.33 |
| 240 | 218 | "Teach Tact a skill" by showing one example run. | 3 | 4 | 3 | 2.33 |
| 241 | 219 | Import Claude skills, Cursor rules and Codex prompts as Tact skills. | 3 | 4 | 3 | 2.33 |
| 242 | 220 | Export Tact skills to every client's format. | 3 | 4 | 3 | 2.33 |
| 243 | 221 | Skill freshness: flag skills that reference dead APIs. | 3 | 4 | 3 | 2.33 |
| 244 | 222 | Skill conflicts: two skills disagreeing get merged or ranked. | 3 | 4 | 3 | 2.33 |
| 245 | 223 | Micro-skills for tiny recurring jobs (rename, resize, reformat). | 3 | 4 | 3 | 2.33 |
| 246 | 224 | Skills for business ops: pricing, outreach drafts, listings, support replies. | 3 | 4 | 3 | 2.33 |
| 247 | 225 | Skill of the week shown to users. | 3 | 4 | 3 | 2.33 |
| 248 | 254 | Agent leaderboard: which client or model does which job best for this user. | 4 | 3 | 3 | 2.33 |
| 249 | 283 | Prompt-injection scan on fetched pages and files. | 3 | 4 | 3 | 2.33 |
| 250 | 381 | Linear, Jira, GitHub Issues for task sync with the one board. | 4 | 3 | 3 | 2.33 |
| 251 | 436 | Phone-only mode: everything works from an iPad or iPhone. | 3 | 4 | 3 | 2.33 |
| 252 | 251 | One Tact across Claude, Codex, Grok Build, Cursor, Gemini, local models. | 4 | 5 | 4 | 2.25 |
| 253 | 302 | Run evals on every Tact deploy; block on regressions. | 2 | 2 | 2 | 2 |
| 254 | 304 | Per-user eval: replay last week's prompts after each update. | 2 | 2 | 2 | 2 |
| 255 | 305 | Grade agent replies for tone rule violations. | 2 | 2 | 2 | 2 |
| 256 | 306 | Grade plans for missing steps. | 2 | 2 | 2 | 2 |
| 257 | 307 | Grade finishes for missing evidence. | 2 | 2 | 2 | 2 |
| 258 | 308 | Track eval score over time on the dashboard. | 2 | 2 | 2 | 2 |
| 259 | 309 | User thumbs on every report feed the evals. | 2 | 2 | 2 | 2 |
| 260 | 310 | Red-team prompts for safety evals. | 2 | 2 | 2 | 2 |
| 261 | 311 | Cost evals: tokens per task class. | 2 | 2 | 2 | 2 |
| 262 | 312 | Latency evals: time to first action. | 2 | 2 | 2 | 2 |
| 263 | 313 | Regression alerts in the user's channel. | 2 | 2 | 2 | 2 |
| 264 | 314 | Golden runs: best past runs kept as references. | 2 | 2 | 2 | 2 |
| 265 | 315 | LLM-as-judge with a second model. | 2 | 2 | 2 | 2 |
| 266 | 316 | Human spot checks on 1% of runs (opt-in). | 2 | 2 | 2 | 2 |
| 267 | 317 | Eval packs per domain (shop, SaaS, coin, content). | 2 | 2 | 2 | 2 |
| 268 | 320 | Evals for clutter (tasks created vs closed). | 2 | 2 | 2 | 2 |
| 269 | 321 | Evals for "asked when it should have acted". | 2 | 2 | 2 | 2 |
| 270 | 322 | Evals for "acted when it should have asked". | 2 | 2 | 2 | 2 |
| 271 | 323 | Eval results posted as content (build in public). | 2 | 2 | 2 | 2 |
| 272 | 324 | Open-source the eval suite to build trust. | 2 | 2 | 2 | 2 |
| 273 | 325 | Bounty for prompts that break Tact. | 2 | 2 | 2 | 2 |
| 274 | 18 | Pre-fetch files, docs and links the prompt mentions. | 2 | 4 | 3 | 2 |
| 275 | 50 | "Make it mine" button: Tact rewrites any installed skill to match the user's rules. | 3 | 3 | 3 | 2 |
| 276 | 69 | Money metric pulled from Stripe automatically when connected. | 4 | 2 | 3 | 2 |
| 277 | 153 | Compress old chat history into a running summary. | 2 | 4 | 3 | 2 |
| 278 | 216 | Skill security scan before import (no exfiltration, no prompt injection). | 3 | 3 | 3 | 2 |
| 279 | 227 | Auto-audit every deployed page daily. | 3 | 3 | 3 | 2 |
| 280 | 229 | Design taste profile per user (likes, dislikes). | 3 | 3 | 3 | 2 |
| 281 | 230 | Reference-based design: scrape inspiration, extract system, apply. | 3 | 3 | 3 | 2 |
| 282 | 233 | Mobile-first audit every time. | 3 | 3 | 3 | 2 |
| 283 | 234 | Accessibility check (WCAG AA) every time. | 3 | 3 | 3 | 2 |
| 284 | 235 | Screenshot diff before and after every UI change. | 3 | 3 | 3 | 2 |
| 285 | 237 | Image picker that avoids stock-photo cliches. | 3 | 3 | 3 | 2 |
| 286 | 238 | No emoji as icons rule by default. | 3 | 3 | 3 | 2 |
| 287 | 239 | Component library suggestions per stack. | 3 | 3 | 3 | 2 |
| 288 | 240 | Design tokens export for code. | 3 | 3 | 3 | 2 |
| 289 | 242 | Motion guidelines: subtle by default. | 3 | 3 | 3 | 2 |
| 290 | 243 | Dark and light mode check. | 3 | 3 | 3 | 2 |
| 291 | 244 | Empty, loading and error states required. | 3 | 3 | 3 | 2 |
| 292 | 245 | Design critique agent that has not seen the build. | 3 | 3 | 3 | 2 |
| 293 | 248 | Social image and OG image generator. | 3 | 3 | 3 | 2 |
| 294 | 249 | Pitch-deck and one-pager design gate. | 3 | 3 | 3 | 2 |
| 295 | 250 | Design history: every version kept and comparable. | 3 | 3 | 3 | 2 |
| 296 | 367 | Stripe usage metering. | 4 | 2 | 3 | 2 |
| 297 | 377 | GitHub, Railway, Vercel, Netlify, Cloudflare deploy hooks. | 3 | 3 | 3 | 2 |
| 298 | 378 | Stripe for money metrics. | 3 | 3 | 3 | 2 |
| 299 | 379 | Google Analytics, Plausible, PostHog for traffic metrics. | 3 | 3 | 3 | 2 |
| 300 | 380 | Notion, Google Docs for docs sync. | 3 | 3 | 3 | 2 |
| 301 | 382 | Gmail and Outlook for "check sent mail first". | 3 | 3 | 3 | 2 |
| 302 | 383 | Calendar for schedule-aware pings. | 3 | 3 | 3 | 2 |
| 303 | 384 | X, YouTube, TikTok for follower metrics. | 3 | 3 | 3 | 2 |
| 304 | 385 | eBay, Vinted, Whatnot for seller metrics. | 3 | 3 | 3 | 2 |
| 305 | 386 | Figma for design context. | 3 | 3 | 3 | 2 |
| 306 | 387 | Canva for marketing assets. | 3 | 3 | 3 | 2 |
| 307 | 388 | ElevenLabs for voice output. | 3 | 3 | 3 | 2 |
| 308 | 389 | Supabase, Neon, Postgres for project data. | 3 | 3 | 3 | 2 |
| 309 | 390 | Sentry for error-triggered runs. | 3 | 3 | 3 | 2 |
| 310 | 391 | Zapier/n8n webhooks for anything else. | 3 | 3 | 3 | 2 |
| 311 | 392 | Apple Shortcuts and widgets for phone check-ins. | 3 | 3 | 3 | 2 |
| 312 | 393 | Browser extension to capture context from any page. | 3 | 3 | 3 | 2 |
| 313 | 394 | Email-to-Tact for forwarding tasks. | 3 | 3 | 3 | 2 |
| 314 | 395 | Voice memo to Tact. | 3 | 3 | 3 | 2 |
| 315 | 396 | Webhooks out for every event. | 3 | 3 | 3 | 2 |
| 316 | 399 | VS Code panel showing the current run. | 3 | 3 | 3 | 2 |
| 317 | 400 | iPad-friendly web dashboard. | 3 | 3 | 3 | 2 |
| 318 | 16 | Pick the model size the task needs: cheap model for yes/no, big model for build. | 3 | 5 | 4 | 2 |
| 319 | 45 | Team mode: shared rules plus personal overrides. | 5 | 2 | 4 | 1.75 |
| 320 | 90 | Overnight mode: long jobs run while the user sleeps, results ready by morning. | 4 | 3 | 4 | 1.75 |
| 321 | 100 | Event triggers: new sale, new error, new review start a run automatically. | 4 | 3 | 4 | 1.75 |
| 322 | 160 | Model routing: small model for classification, big for building. | 3 | 4 | 4 | 1.75 |
| 323 | 196 | Shared anonymous lessons across all users (opt-in) for common errors. | 3 | 4 | 4 | 1.75 |
| 324 | 246 | Template library graded by real conversion. | 4 | 3 | 4 | 1.75 |
| 325 | 255 | Route jobs to the best agent automatically. | 4 | 3 | 4 | 1.75 |
| 326 | 358 | Agency plan: manage many clients' agents. | 5 | 2 | 4 | 1.75 |
| 327 | 70 | Follower metric pulled from social connectors. | 3 | 2 | 3 | 1.67 |
| 328 | 476 | Listing optimizer: title, description and price from comps. | 3 | 2 | 3 | 1.67 |
| 329 | 477 | Comp every item against sold listings before pricing. | 3 | 2 | 3 | 1.67 |
| 330 | 478 | Inventory sync across marketplaces. | 3 | 2 | 3 | 1.67 |
| 331 | 479 | Out-of-stock handling rules per marketplace. | 3 | 2 | 3 | 1.67 |
| 332 | 480 | Daily listing quota tracker. | 3 | 2 | 3 | 1.67 |
| 333 | 481 | Shipping label cost optimizer. | 3 | 2 | 3 | 1.67 |
| 334 | 482 | Customer message reply drafts in the seller's voice. | 3 | 2 | 3 | 1.67 |
| 335 | 483 | Review request timing per platform. | 3 | 2 | 3 | 1.67 |
| 336 | 484 | Return and refund policy checker. | 3 | 2 | 3 | 1.67 |
| 337 | 485 | Supplier stock watcher for dropship items. | 3 | 2 | 3 | 1.67 |
| 338 | 486 | Sales dashboard across eBay, Vinted, Depop, Whatnot, Etsy. | 3 | 2 | 3 | 1.67 |
| 339 | 487 | Best-time-to-list suggestions from past sales. | 3 | 2 | 3 | 1.67 |
| 340 | 488 | Bundle suggestions from what sells together. | 3 | 2 | 3 | 1.67 |
| 341 | 489 | Photo checklist per item category. | 3 | 2 | 3 | 1.67 |
| 342 | 490 | Price drop rules for slow items. | 3 | 2 | 3 | 1.67 |
| 343 | 491 | Tax-season export of sales and fees. | 3 | 2 | 3 | 1.67 |
| 344 | 492 | Fee calculator per platform. | 3 | 2 | 3 | 1.67 |
| 345 | 493 | Fraud and scam message detector. | 3 | 2 | 3 | 1.67 |
| 346 | 494 | Live-show prep list for Whatnot streams. | 3 | 2 | 3 | 1.67 |
| 347 | 495 | Restock suggestions from sell-through rate. | 3 | 2 | 3 | 1.67 |
| 348 | 496 | Competitor shop tracker. | 3 | 2 | 3 | 1.67 |
| 349 | 497 | Seasonal demand calendar. | 3 | 2 | 3 | 1.67 |
| 350 | 498 | Profit per item after fees and shipping. | 3 | 2 | 3 | 1.67 |
| 351 | 499 | Weekly "what sold, what didn't, what to change" report. | 3 | 2 | 3 | 1.67 |
| 352 | 500 | Card-seller pack: TCG pricing, grading odds, shipping tiers. | 3 | 2 | 3 | 1.67 |
| 353 | 206 | Skill marketplace inside Tact. | 5 | 3 | 5 | 1.6 |
| 354 | 435 | Tact Cloud runs agents for users with no computer. | 5 | 3 | 5 | 1.6 |
| 355 | 450 | Tact as the operating system for a one-person company. | 5 | 3 | 5 | 1.6 |
| 356 | 20 | Turn "make it like X" into a reference scrape plus a diff of what to copy. | 3 | 3 | 4 | 1.5 |
| 357 | 252 | Roles: lead, builder, reviewer, researcher, marketer. | 3 | 3 | 4 | 1.5 |
| 358 | 253 | Parallel agents on independent tasks with merge checks. | 3 | 3 | 4 | 1.5 |
| 359 | 256 | Handoffs with full context through Tact. | 3 | 3 | 4 | 1.5 |
| 360 | 257 | Shared board agents read and write. | 3 | 3 | 4 | 1.5 |
| 361 | 258 | Agent permissions per project. | 3 | 3 | 4 | 1.5 |
| 362 | 260 | Cost cap per agent per day. | 3 | 3 | 4 | 1.5 |
| 363 | 261 | Agent activity timeline. | 3 | 3 | 4 | 1.5 |
| 364 | 262 | Agent "standup" summary each morning. | 3 | 3 | 4 | 1.5 |
| 365 | 263 | Detect two agents editing the same thing and lock. | 3 | 3 | 4 | 1.5 |
| 366 | 264 | Agent sandboxing for risky code. | 3 | 3 | 4 | 1.5 |
| 367 | 265 | Git worktree per agent job. | 3 | 3 | 4 | 1.5 |
| 368 | 266 | Auto-PR with proof attached. | 3 | 3 | 4 | 1.5 |
| 369 | 267 | Auto-deploy only after checks pass. | 3 | 3 | 4 | 1.5 |
| 370 | 268 | Rollback in one command when a deploy breaks numbers. | 3 | 3 | 4 | 1.5 |
| 371 | 269 | Agent health: error rate, stuck time, retries. | 3 | 3 | 4 | 1.5 |
| 372 | 270 | Agents can request a skill or tool they lack. | 3 | 3 | 4 | 1.5 |
| 373 | 273 | Multi-device: phone starts a job, laptop agent finishes it. | 3 | 3 | 4 | 1.5 |
| 374 | 274 | Voice command "Tact, check in" from anywhere. | 3 | 3 | 4 | 1.5 |
| 375 | 275 | Agent memory of each other's mistakes. | 3 | 3 | 4 | 1.5 |
| 376 | 155 | Semantic code retrieval instead of whole-file reads. | 3 | 4 | 5 | 1.4 |
| 377 | 197 | Self-improving prompts: Tact rewrites its own briefs from outcomes. | 3 | 4 | 5 | 1.4 |
| 378 | 19 | Translate pasted screenshots into structured facts before the agent sees them. | 2 | 3 | 4 | 1.25 |
| 379 | 71 | A/B test any copy change by default when traffic allows. | 3 | 2 | 4 | 1.25 |
| 380 | 188 | Graph memory: people, projects, tools, rules linked. | 3 | 3 | 5 | 1.2 |
| 381 | 357 | Enterprise: SSO, audit log, private skills. | 5 | 1 | 5 | 1.2 |
| 382 | 426 | Tact "coach mode": tells the user when they are spreading too thin. | 2 | 2 | 4 | 1 |
| 383 | 427 | Focus score: how many projects got real progress this week. | 2 | 2 | 4 | 1 |
| 384 | 428 | "Lock in" timer: Tact blocks new projects for N days. | 2 | 2 | 4 | 1 |
| 385 | 429 | Idea parking lot that resurfaces ideas only when the current goal is hit. | 2 | 2 | 4 | 1 |
| 386 | 430 | Life admin mode: school deadlines feed priorities. | 2 | 2 | 4 | 1 |
| 387 | 431 | Mood-aware pacing: shorter replies when the user is stressed. | 2 | 2 | 4 | 1 |
| 388 | 432 | Agent "personality" per user, consistent across clients. | 2 | 2 | 4 | 1 |
| 389 | 433 | Tact as an MCP for other MCPs: rates every server live. | 2 | 2 | 4 | 1 |
| 390 | 434 | Marketplace of agent setups ("copy this founder's stack"). | 2 | 2 | 4 | 1 |
| 391 | 437 | Tact remote: approve actions from a lock-screen widget. | 2 | 2 | 4 | 1 |
| 392 | 438 | Agent replay: watch any run step by step. | 2 | 2 | 4 | 1 |
| 393 | 439 | Time machine: restore any project to any day. | 2 | 2 | 4 | 1 |
| 394 | 440 | Tact for teams of humans and agents on one board. | 2 | 2 | 4 | 1 |
| 395 | 441 | "Explain like I'm busy" toggle on any report. | 2 | 2 | 4 | 1 |
| 396 | 442 | Auto-generated docs for every project. | 2 | 2 | 4 | 1 |
| 397 | 443 | Auto-generated pitch deck from project data. | 2 | 2 | 4 | 1 |
| 398 | 444 | Investor update generator from the scoreboard. | 2 | 2 | 4 | 1 |
| 399 | 445 | Grant and competition finder for young founders. | 2 | 2 | 4 | 1 |
| 400 | 446 | Auto-apply to directories and launch sites (with a yes). | 2 | 2 | 4 | 1 |
| 401 | 447 | Tact predicts which project will make money first. | 2 | 2 | 4 | 1 |
| 402 | 448 | Tact suggests what to kill. | 2 | 2 | 4 | 1 |
| 403 | 449 | "Twice-exceptional" profile: Tact learns each model's strengths and covers its gaps. | 2 | 2 | 4 | 1 |
| 404 | 359 | White-label Tact for other products. | 4 | 1 | 5 | 1 |

## Already shipped before this release

| # | Idea | Where |
|---|------|-------|
| 1 | Turn every raw message into a contract: real goal, project, metric, constraints, only-user items. | intake.ts: every start returns a contract |
| 2 | Compress voice-note rants to under 80 words without losing a single ask. | intake.ts compress(): long requests shortened, original kept |
| 4 | Detect the project from context ("the coin", "my app") without asking. | intake.ts namedProject() and the most-active-project assumption |
| 7 | Expand shorthand using the user's own dictionary. | intake.ts userVocab(): the user's own "x means y" words |
| 9 | Attach the right memories to the prompt before the agent reads it. | run.ts buildKnow(): rules, traps and matching memories on every start |
| 11 | Rewrite vague asks into measurable ones and show the rewrite in one line. | contract.real_goal and contract.success_metric |
| 22 | Detect a request that touches money, posting or people and attach the right guard. | drive.ts guardsFor(): money, posts, messages and keys |
| 23 | Keep the user's original text intact for reference, always. | contract.original kept in the run log |
| 26 | Per-user dictionary of slang to actions: cook, lock in, continue, work, 100x, make it pop. | intake.ts DEFAULT_VOCAB: cook, lock in, continue, work, 100x, make it pop |
| 36 | Learn brand facts once (colors, voice, banned words) and apply everywhere. | brand memories applied on every start |
| 39 | One-tap "forget that" on any learned rule. | forget by id |
| 42 | Export the profile as rules files for any client. | export_rules tool |
| 53 | Baseline before every optimize run, re-measure after, report X to Y. | mission.ts METRIC_PLAN: baseline, change, remeasure |
| 55 | Refuse "done" on optimize work without a before and after. | finish refuses optimize done without metrics |
| 56 | Report "unchanged" honestly and log why. | metricLine(): "unchanged" reported as such |
| 58 | Tie every task to the number it is meant to move. | key numbers saved per project |
| 61 | Lighthouse score as a metric for pages, run automatically. | audit_page grade |
| 64 | Token cost per run as Tact's own metric. | start.tokens and finish.tokens |
| 76 | Ranked opportunity list per project, rebuilt every check-in. | intake.ts opportunitiesFor() |
| 78 | "continue" takes the top move, acts, re-ranks, keeps going. | loop mode on continue / cook / work |
| 79 | Batch every only-user item into one message. | gather.ask and only_user_can asked once |
| 80 | Keep working on everything else while waiting for the user. | DRIVE: keep working while waiting |
| 92 | Agent handoff notes so the next session starts warm. | save_checkpoint / load_checkpoint |
| 97 | Scheduled check-ins every few hours for always-on clients. | check-in for always-on clients |
| 98 | Claude Duet setup recipe that actually works, generated from the user's projects. | Duet setup section on the site |
| 101 | Report format: what changed, the number, proof, what needs you. | finish REPORT_SHAPE |
| 102 | Max 8 lines unless asked. | server instructions: report in at most three short parts |
| 103 | No recaps, no "Great question", no "I've made several improvements". | server instructions: no recap, no next-steps list |
| 104 | No lists of next steps; do them or put them on the board. | DRIVE: never end with next steps |
| 106 | Lead with the answer. | REPORT_SHAPE leads with what changed |
| 117 | Never fake numbers, testimonials or logos. | server instructions and copy rules |
| 126 | One board per user across every client and chat. | one run log per account across clients |
| 127 | Auto-close stale tasks after N days with a one-line log. | checkin.ts tidyBoard(): stale runs closed |
| 128 | Merge near-duplicate tasks automatically. | checkin.ts tidyBoard(): duplicates merged |
| 151 | start returns only what applies; everything else is one call away. | start sends what applies; the rest is a call away |
| 152 | Lazy skill loading: title first, steps on demand. | one skill in full, the rest as titles |
| 159 | Track tokens saved per run versus a no-Tact baseline. | tokens.saved per start |
| 165 | Checkpoint and restore after compaction. | checkpoints |
| 167 | Ranked memory recall: top 5 relevant, not all 50. | rankMemories(): matching memories only |
| 176 | Memory scoped per user, per project, per client; no leaks. | memory scopes; lessons never leak across projects |
| 179 | Every finish writes a lesson, even on failure. | finish records problems as lessons |
| 184 | Memory of what the user corrected, verbatim. | finish user_feedback saved verbatim |
| 190 | Learn which skills work for this user and rank them up. | per-account skill outcomes rank skills |
| 191 | Learn which skills fail for this user and stop suggesting them. | losses lower a skill's rank |
| 193 | Learn the user's stack once and stop asking. | stack memories |
| 202 | Score every skill by success rate per job type. | success rate per skill, per account |
| 203 | Auto-pick the top 3 skills per run. | start picks the top skills |
| 207 | Users publish skills; Tact grades them on real outcomes. | user skills graded on real outcomes |
| 210 | Skills from a successful run, drafted automatically. | finish skill_draft |
| 213 | Skill search by plain words ("make my site faster"). | searchSkills() with synonyms |
| 226 | Design gate: grade B or better before any page ships. | design gate grade B |
| 228 | Brand system stored once, applied everywhere. | design memories per project |
| 231 | Anti-generic check: flags "AI-looking" layouts and fonts. | ai-tells skills and audit |
| 232 | Font pairing and palette tools with contrast check. | pick_fonts and pick_colors |
| 236 | Copy grader: first line says what it does, button names the next step. | optimize_copy |
| 241 | Logo brief and review loop. | design_logo |
| 247 | Remix any site into the user's brand. | remix_site |
| 271 | Tact recommends MCP servers to install, never installs without a yes. | find_mcp_servers recommends, never installs |
| 272 | Agent onboarding: new client gets the user's rules in one call. | setup and start |
| 276 | Guards fire on actions, not keywords. | guards on actions |
| 277 | Money: never move funds without the user's yes. | money guard |
| 278 | Never handle seed phrases or private keys. | keys guard |
| 279 | Public posts drafted, sent only on yes. | yes guard for public posts |
| 280 | Messages to people drafted, sent only on yes. | yes guard for messages |
| 291 | No fake reviews, testimonials or numbers, ever. | no fake proof rule |
| 300 | Guard tests in the eval suite. | guard cases in tests/evals.test.ts |
| 301 | Eval suite of real vague prompts with expected contracts. | tests/evals.test.ts |
| 318 | Evals for intake accuracy on slang. | slang intake evals |
| 319 | Evals for memory leaks between projects. | lesson-scope evals |
| 331 | Claude Code plugin marketplace listing. | .claude-plugin/marketplace.json: /plugin marketplace add clujkeebs/tact |
| 351 | Pro and Builder plans with clear call limits. | Pro and Builder plans |
| 366 | Upgrade prompts tied to real limits, not nags. | upgrade notes tied to real limits |
| 397 | Public API for everything the MCP does. | REST API |
| 398 | CLI for terminal users. | bin/tact CLI |
