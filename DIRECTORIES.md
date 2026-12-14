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

## Do these first

| # | Directory | How | Needs your login? |
|---|---|---|---|
| 1 | **Official MCP Registry** (feeds Glama, PulseMCP, mcp.directory, GitHub/VS Code) | `server.json` is in this repo. On GitHub: Actions, Publish to MCP Registry, Run workflow (`.github/workflows/publish-mcp.yml`, namespace `io.github.clujkeebs/tact`) | GitHub login |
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
| **Cursor Marketplace, cursor.directory, Cline Marketplace, Gemini CLI gallery, awesome-mcp-servers** | Need a public GitHub repo with a licence. `LAUNCH_50.md` records the repo as public on 14 December 2026, with no LICENSE file | Choose a licence (owner), then submit. Check each list's own rules first; the names here are as they stood on 13 Dec 2026 |
| **Windsurf, OpenTools, MCP Market** | Submission path unverified | Check each site by hand |

OAuth sign-in shipped on 13 Dec 2026, which opens OpenAI and removes the doubt on Claude and Docker.
