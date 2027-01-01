# Directory submissions

Where to list Tact MCP, in order of value, with the exact copy to paste. Researched 13 Dec 2026; rows marked
"unverified" came from third-party guides, not the directory's own page.

Every URL below uses the production origin, `https://www.tactmcp.com`. The MCP endpoint is
`https://www.tactmcp.com/mcp`. The longer copy for each site is in `LAUNCH_50.md`; keep the two files in step.

## Copy to reuse

- **Name:** Tact MCP
- **One line (91 chars, same as `server.json`):** Your AI stops making the same mistake twice: your rules and past lessons before every task.
- **Tagline:** Your AI stops making the same mistake twice
- **Headline:** Your AI stops making the same mistake twice.
- **Description:** Tact is an MCP server for people who use a coding agent every day. The agent calls `start` with the task and gets your
  rules, the skills that apply, which servers, plugins and connectors to use, a plan with checks, and the lessons
  from last time. It calls `finish` at the end, and Tact keeps what worked and what went wrong. `setup` runs once
  per client. Tact does not write your code, draw your logo or design your page. Your agent does. Tact makes it do
  the job your way, every time. Free: 50 calls a month. Pro: $7 a month. Builder: $19 a month. A run is one call.
- **Works with:** Claude Code, Grok Build (the app that was Cursor until 30 November 2026), Codex and any MCP
  client.
- **Endpoint:** `https://www.tactmcp.com/mcp` (streamable HTTP). The lean endpoint,
  `https://www.tactmcp.com/mcp?tools=lean`, lists six tools: start, finish, setup, remember, save_skill and one
  `use` tool that reaches everything else.
- **Auth:** OAuth (authorization code + PKCE, dynamic client registration), or an API key in the
  `Authorization: Bearer` header. Keys are free at `/login`.
- **Categories:** Developer tools, AI coding agents, Productivity, Design
- **Tools:** the loop is start, finish, setup, save_skill and remember. Copy every other name from
  `https://www.tactmcp.com/llms.txt`, which is generated from the tool definitions. Do not type a tool count by
  hand.
- **Logo:** `public/` icons; social image `public/opengraph-image.png`
- **Privacy:** `/privacy` · **Terms:** `/terms` · **Docs:** `/docs`

Install lines. For Claude Code, the plugin comes first:

```
/plugin marketplace add clujkeebs/tact
/plugin install tact@tact
```

Then run `/mcp` to sign in. Without the plugin, or for a client that takes a command:

```
claude mcp add --transport http tact https://www.tactmcp.com/mcp
```

The client signs in with OAuth. To use an API key instead, add `--header "Authorization: Bearer YOUR_KEY"`.

First prompt:

```
Call Tact setup with the MCP servers, skills, plugins and connectors you have installed. From now on, start every task with Tact start and end it with Tact finish. First task: <what you want done>.
```

## Where Tact is listed (checked 16 Dec 2026)

| Place | State |
|---|---|
| Official MCP Registry | Live, `io.github.Clujkeebs/tact` 1.1.0 |
| Glama | Live at glama.ai/mcp/servers/Clujkeebs/tact, **not claimed**: claim it and add a test key so it gets graded |
| Product Hunt | Live |
| mcp.so, both punkpeye lists, Docker catalog | Not listed yet |
| PulseMCP | Submissions paused since 3 Sep 2026; it imports the registry when it reopens |

## Submitted 17 Dec 2026 (user approved)

| Place | Link | State |
| --- | --- | --- |
| jaw9c/awesome-remote-mcp-servers | github.com/jaw9c/awesome-remote-mcp-servers/pull/4344 | Open |
| punkpeye/awesome-remote-mcp-servers | github.com/punkpeye/awesome-remote-mcp-servers/pull/8830 | Open, submission check passed; backlink is the site footer |
| MobinX/awesome-mcp-list | github.com/MobinX/awesome-mcp-list/pull/2109 | Open |
| ai-for-developers/awesome-ai-coding-tools | github.com/ai-for-developers/awesome-ai-coding-tools/pull/1848 | Open |
| TensorBlock/awesome-mcp-servers | github.com/TensorBlock/awesome-mcp-servers/issues/10290 | Open |
| hesreallyhim/awesome-claude-code | Web form only, must be filled in by a person | Waiting on the user |
| aaif-goose/goose servers.json | Skipped: most outside entries are closed | |

## Submitted 23 Dec 2026 (user asked for more listings)

Free forms only: no login, payment, human check or link exchange. Contact hello@tactmcp.com.

| Place | Form | State |
| --- | --- | --- |
| mcpservers.org | https://mcpservers.org/submit | In review, not live yet |
| MCP.Directory | https://mcp.directory/submit | In review, not live yet |
| agentskill.sh | https://agentskill.sh/@clujkeebs | Live. It lists 2 of the repo's plugin skills, not the MCP server itself. Unclaimed: the owner can connect GitHub there to claim it |
| AiAgents.Directory | https://aiagents.directory/submit/ | In free review. The status page link was not saved; the site says sending the form again with the same email and website opens it |
| Toolhunt | https://toolhunt.io/submit/ | In review, not live yet. Filed under Productivity (no Developer Tools category exists) |
| Startup Buffer | https://startupbuffer.com/site/submit | In free review; no paid package chosen. Used a screenshot of the Tact homepage. Test fills also left two unfinished drafts there (77835 and 77839), so a reminder email about them is possible |
| MCP.Pub | https://mcp.pub/submit/ | In review, not live yet |
| MCPRepository | https://mcprepository.com/submit | Live at https://mcprepository.com/clujkeebs/tact (checked 23 Dec) |

About 30 directories and checkers ask `/mcp` for its tools each day. Until 23 Dec they got a sign-in challenge, so their
listings had no tools. One that names itself as a checker in its user agent can now read the tool list
(`src/lib/mcp/directory-check.ts`), and `/.well-known/mcp.json` serves `server.json`. Apps still get the sign-in challenge.

Also found live already, imported from the official registry: LobeHub (lobehub.com/mcp/clujkeebs-tact), MCP Marketplace
(mcp-marketplace.io/server/io-github-clujkeebs-tact) and Skills Hub (skills-hub.ai/mcp-servers/io-github-clujkeebs-tact).

## Needs a person (login or human check), best first

| # | Place | Form | What to do |
| --- | --- | --- | --- |
| 1 | Claude directory | https://claude.ai/directory/manage | Sign in with a paid Claude account and submit both the MCP connector and the plugin bundle. |
| 2 | OpenAI plugins | https://platform.openai.com/plugins | Sign in with the OpenAI organisation account and submit. |
| 3 | Cursor Directory | https://cursor.directory/plugins/new | Pass the browser check, sign in with GitHub or Google, paste https://github.com/clujkeebs/tact. |
| 4 | MCP Market | https://mcpmarket.com/submit | Open in a normal browser (bot check blocks automation) and submit the repo. |
| 5 | Glama (claim) | https://glama.ai/mcp/servers/Clujkeebs/tact | Sign in and claim the existing listing. |
| 6 | AlternativeTo | https://alternativeto.net/software/new/ | Pass the Cloudflare check and add the app. |
| 7 | Futuretools | https://www.futuretools.io/submit-a-tool | Pass the browser check and fill in the form. |
| 8 | Toolify | https://www.toolify.ai/submit | Pass the Cloudflare check. Price not visible from here, so confirm it is free first. |
| 9 | SaaSHub | https://www.saashub.com/submit | Pass the Cloudflare check and submit. |
| 10 | StackShare | https://stackshare.io/submit | Pass the browser check and submit. |
| 11 | Kiro registry | https://kiro.dev/registry/submit/?type=mcp | Give first and last name and accept the Publisher Terms. First add a privacy policy link, a support contact and an Add to Kiro link to the README. |
| 12 | The Rundown AI | https://www.therundown.ai/submit | Email support@therundown.ai with name, URL, category and one sentence. |
| 13 | Uneed | https://www.uneed.best/submit-a-tool | Sign up to save the submission, then choose the free option. |
| 14 | DevHunt | https://devhunt.org/login?next=submit | Sign in, then submit. |
| 15 | PeerPush | https://peerpush.com/submit | Paste the site URL, review the drafted listing, then create an account to claim it. |
| 16 | Insidr AI (unconfirmed) | https://www.insidr.ai/submit-tools/ | I filled the form and pressed submit once, but no confirmation or server reply appeared, so it may not have arrived. Not resent because of the one-try limit. Email info@insidr.ai to check, or submit again. |
| 17 | Vibe Coding directory | https://vibecoding.app/submit | No login. A Cloudflare human check loads once the form is filled, so a person must submit it. Leave the newsletter box unticked. |
| 18 | AllMCPs | https://allmcps.com/submit | No login, only a Cloudflare human check. Leave the newsletter box unticked. |
| 19 | AgenticSkills (MCP servers) | https://agenticskills.io/submit?type=mcp | Free, no login, but has an hCaptcha. Description limit is 200 characters. |
| 20 | MCP Server Hub | https://mcpserverhub.com/submit | Tally form with a reCAPTCHA. It also asks about promoting them. |
| 21 | mcpub.dev | https://mcpub.dev | Nothing to do: registered 23 Dec 2026 now that `/.well-known/mcp.json` is live. It answered "registered", but its search did not show Tact yet. |
| 22 | AIbase MCP | https://mcp.aibase.com/submit | Submit redirects to a login (Google or email). Also needs a logo and the server config JSON. |
| 23 | MCPServers.com | https://mcpservers.com/submit | Sign in with Google and submit. |
| 24 | Awesome MCP | https://awesome-mcp.com/submit | Sign in with GitHub and submit. |
| 25 | MCP Server Finder | https://www.mcpserverfinder.com | Submissions are by email to info@mcpserverfinder.com. |
| 26 | LaunchMCP | https://launchmcp.co/submit | Create a free account and submit. |
| 27 | mcpserver.cc | https://mcpserver.cc/submit | Pass the Cloudflare check and submit. |
| 28 | Remote MCP | https://remote-mcp.com | Pass the browser check and look for the submit form. |
| 29 | MCP Market China | https://mcpmarket.cn/submit | Sign in with WeChat, GitHub or Google. |
| 30 | MCPScout | https://mcpscout.ai | Submission is a GitHub issue form, which was off limits here. |
| 31 | MseeP | https://mseep.ai/contact | Contact form with a reCAPTCHA; ask to be listed. |
| 32 | Claude Market | https://claudemarket.ai/submit | Sign in or pass its human check, then submit the plugin. |
| 33 | AwesomeSkills.dev | https://www.awesomeskills.dev/en/submit | Paste the GitHub URL and pass the Cloudflare human check. Lists skills, not MCP servers. |
| 34 | Skills Directory | https://www.skillsdirectory.com/submit | Sign in and submit the repo's skills. The sign-in page showed an error in my browser. |
| 35 | AI Agent Store | https://aiagentstore.ai/submit-agent | Sign in and submit. |
| 36 | AI Agents Directory (.com) | https://aiagentsdirectory.com/submit-agent | Sign in when saving the form. |
| 37 | AgentLocker | https://agentlocker.ai/submit-your-tool | Register for a free account. |
| 38 | AgentHunter | https://www.agenthunter.io/submit | Sign in and submit. |
| 39 | AgentsIndex | https://agentsindex.ai/join | Pass the human check, enter the 6-digit code sent to hello@tactmcp.com, then pick "Continue free instead". |
| 40 | TopAI.tools | https://topai.tools/submit | Pass the Cloudflare check. Confirm it is free first. |
| 41 | OpenFuture | https://openfuture.ai/submit-tool.html | Pass the Cloudflare check. Confirm it is free first. |
| 42 | AI Tools Directory | https://aitoolsdirectory.com/submit-tool | Bans AI-written text, so the owner must write the description personally. |
| 43 | AI Valley | https://aivalley.ai/submit-tool/ | Fill in the form and pass the reCAPTCHA. |
| 44 | SubmitAITools | https://submitaitools.org/submit-your-ai-tool/ | Pass the human check and submit. |
| 45 | ToolScout | https://toolscout.ai/submit | Sign in; free. |
| 46 | BetaList | https://betalist.com/submit | Give an email, create an account and choose the free plan if offered. |
| 47 | Microlaunch | https://microlaunch.net/submit | Pass the Cloudflare check and submit. |
| 48 | LaunchIgniter | https://launchigniter.com/submit | Sign in with Google or GitHub. |
| 49 | Firsto | https://firsto.co/projects/submit | Sign in and pass the human check. |
| 50 | PitchWall | https://pitchwall.co/submit | Sign in and choose the free plan (30-day wait). |
| 51 | SideProjectors | https://www.sideprojectors.com/submit/type | Sign in and submit. |
| 52 | Launching Next | https://www.launchingnext.com/submit/ | No login, but a person must answer the sum check, plus funding and marketing questions. |
| 53 | Fazier | https://fazier.com/submit | Sign in. The free tier needs a badge or backlink on the Tact site. |
| 54 | Twelve Tools | https://twelve.tools/submit | The free plan needs a backlink on the homepage or footer. Decide if that is acceptable. |
| 55 | Dang.ai | https://dang.ai/submit | Sign in. The free tier needs a backlink. |
| 56 | DevTool.io | https://devtool.io/submit-tool | Human check. The free tier needs a badge on the site. |
| 57 | Startupfa.me | https://www.startupfa.me/submit | Pass the browser check. Confirm the free terms. |

Do not send to: Paid only: mcp.so, claudemarketplaces.com, theresanaiforthat.com, stork.ai, startups.fm, dessign.net, toolsfine, tooldirectory.ai, opentools.ai, aitools.fyi, aicenter.ai (cheapest tier $15); mcpatlas.dev: its form posts to a placeholder address, so nothing would be received; agenticmarket.dev: marketplace closes 3 February 2027; No longer taking submissions: Smithery, mcp-get.com, mcpverse.dev, pulsemcp.com, mcpserverspot.com, claude-plugins.dev.

## 25 more places (checked on each site's own page, 16 Dec 2026)

Same copy as above. GitHub rows are pull requests or issues from your account; form rows need a contact email you choose.

| # | Place | How | Cost | Note |
|---|---|---|---|---|
| 1 | hesreallyhim/awesome-claude-code (60k stars) | Issue form `recommend-resource.yml`, no PRs | Free | Repo must be 14+ days old or 100+ stars; one open submission at a time; signup-gated tools are reviewed on adoption |
| 2 | Kiro MCP registry | kiro.dev/registry/submit/?type=mcp | Free | Needs privacy and support links in the README, an "Add to Kiro" link, and GA (not beta) |
| 3 | jaw9c/awesome-remote-mcp-servers | PR, one README table row | Free | Remote servers only, fits Tact |
| 4 | Raycast MCP Registry | PR to raycast/extensions `extensions/model-context-protocol-registry/src/registries/builtin/entries.ts` | Free | |
| 5 | Kilo Marketplace | PR adding a folder under `mcps/` in Kilo-Org/kilo-marketplace | Free | Has a remote-server example |
| 6 | Goose extensions | PR to aaif-goose/goose `documentation/static/servers.json` | Free | Accepts streamable-http |
| 7 | mcp.directory | Imports the registry; claim by email or mcp.directory/submit | Free | |
| 8 | TensorBlock/awesome-mcp-servers | Issue form `add-mcp-server.yml` | Free | |
| 9 | e2b-dev/awesome-ai-agents (31k) | Google form or PR, alphabetical | Free | |
| 10 | ai-for-developers/awesome-ai-coding-tools | PR at the end of a section | Free | Needs a free tier: Tact has one |
| 11 | Launch MCP | launchmcp.co/submit | Free; $39 instant | Login |
| 12 | MCP Server Hub | mcpserverhub.com/submit | Free | |
| 13 | MCP Atlas | mcpatlas.dev/submit | Unverified | |
| 14 | AIBase MCP | mcp.aibase.com/submit | Free | Login |
| 15 | LobeHub MCP | lobehub.com/publish-mcp | Unverified | Login |
| 16 | MCP Pub | mcp.pub/submit | Unverified | Manual review |
| 17 | toolsdk-ai/toolsdk-mcp-registry | PR, one JSON under `packages/<category>/`; star the repo first | Free | |
| 18 | MobinX/awesome-mcp-list | PR, one bullet, exact template | Free | |
| 19 | tolkonepiu/best-of-mcp-servers | PR to `projects.yaml` | Free | Ranked by GitHub stars |
| 20 | mseep.ai | Contact form (FSL is not OSI, so no auto-discovery) | Unverified | |
| 21 | kyrolabs/awesome-agents | Skip: open source only, FSL does not qualify | | |
| 22 | Fazier | fazier.com/submit | Free; $29+ | |
| 23 | AI Agents Directory | aiagentsdirectory.com/submit-agent | Free | |
| 24 | AI Agent Store | aiagentstore.ai/submit-agent | Unverified | Login |
| 25 | Console.dev | Email, editorial pick | Free | |

Ruled out: MCP Server Spot (site paused), Continue Hub (domain gone), LM Studio (no directory), appcypher list (archived), Changelog News (no commercial products).

## Do these first

| # | Directory | How | Needs your login? |
|---|---|---|---|
| 1 | **Official MCP Registry** (feeds Glama, PulseMCP, mcp.directory, GitHub/VS Code) | `server.json` is in this repo. On GitHub: Actions, Publish to MCP Registry, Run workflow (`.github/workflows/publish-mcp.yml`, namespace `io.github.Clujkeebs/tact`) | GitHub login |
| 2 | **Glama** | Auto-imports the registry within about an hour. Then claim the listing and add a test API key so its health check passes | Glama login to claim |
| 3 | **Claude Connectors Directory** | `claude.ai/directory/manage` → Submit new → MCP connector. Needs docs URL, privacy policy, support contact, icon. Every Tact tool already has a title and read-only/destructive hints. The server supports OAuth sign-in, which this directory expects | Your paid Claude account |
| 4 | **GitHub MCP Registry / VS Code** | After step 1, post an onboarding request in `github/github-mcp-server` discussion #1257 | GitHub login |
| 5 | **mcpservers.org** | Form at `mcpservers.org/submit` (free, about 2 weeks; $39 for 24 hours) | No, needs a contact email |
| 6 | **punkpeye/awesome-remote-mcp-servers** | Pull request adding one line, marked as key auth | GitHub login |
| 7 | **Docker MCP Catalog** | Pull request to `docker/mcp-registry` (`server.yaml`, `tools.json`, `readme.md`). API-key remote servers unverified | GitHub login |
| 8 | **mcp.so** | `mcp.so/submit`; the paid $39 path appears to be the reliable one | No |
| 9 | **Product Hunt** | Launch day is 16 December 2026. The copy and the steps are in `LAUNCH_50.md`, section 3 | Your Product Hunt account |

## Blocked today, and what unblocks them

| Directory | Blocker | Fix |
|---|---|---|
| **Smithery** | Publishing closed on 31 Oct 2026; now a curated directory | None |
| **Composio** | No public listing path; each Composio user adds a custom MCP URL themselves | Add a docs line telling Composio users the URL |
| **OpenAI / ChatGPT plugin directory** | Needs your OpenAI organisation login, org verification, a domain token, test cases and a demo video | OAuth sign-in is now built, so the server qualifies; you submit |
| **Cursor Marketplace, cursor.directory, Cline Marketplace, Gemini CLI gallery, awesome-mcp-servers** | Needed a public GitHub repo with a licence | Licence chosen 16 Dec 2026: FSL-1.1-ALv2 (`LICENSE.md`). Unblocked once it is pushed; then submit. Check each list's own rules first; the names here are as they stood on 13 Dec 2026 |
| **Windsurf, OpenTools, MCP Market** | Submission path unverified | Check each site by hand |

OAuth sign-in shipped on 13 Dec 2026, which opens OpenAI and removes the doubt on Claude and Docker.
