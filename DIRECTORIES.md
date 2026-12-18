# Directory submissions

Where to list Tact MCP, in order of value, with the exact copy to paste. Researched 13 Dec 2026; rows marked
"unverified" came from third-party guides, not the directory's own page.

Every URL below uses the production origin, `https://www.tactmcp.com`. The MCP endpoint is
`https://www.tactmcp.com/mcp`. The longer copy for each site is in `LAUNCH_50.md`; keep the two files in step.

## Copy to reuse

- **Name:** Tact MCP
- **One line (99 chars, same as `server.json`):** One MCP server that manages your coding agent: rules, skills,
  plugins and connectors on every task.
- **Tagline:** The manager for your coding agent
- **Headline:** Bring any model. Tact makes it your agent.
- **Description:** Tact is the manager for your coding agent. The agent calls `start` with the task and gets your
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
| mcp.so, mcpservers.org, both punkpeye lists, Docker catalog | Not listed yet |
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
