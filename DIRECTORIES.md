# Directory submissions

Where to list Tact MCP, in order of value, with the exact copy to paste. Researched 13 Dec 2026; rows marked
"unverified" came from third-party guides, not the directory's own page.

Switch every URL below to `https://tactmcp.com` only after the domain points at Railway.

## Copy to reuse

- **Name:** Tact MCP
- **One line (94 chars):** Coach any coding agent: memory, plan review, missions, design specs and a graded quality gate.
- **Tagline:** Bring any model. Tact makes it your agent.
- **Description:** One MCP server that coaches whatever coding agent you use. It learns your rules, stack and
  brand, reviews plans before work starts, turns goals into checked steps, saves checkpoints so a compaction never
  loses the thread, and remembers what went wrong. For UI work it gives a full design spec and grades the page on 34
  checks until it earns a B. Free for 50 calls a month; Pro is $7 a month.
- **Endpoint:** `https://tactmcp.com/mcp` (streamable HTTP)
- **Auth:** OAuth 2.1 (authorization code + PKCE, dynamic client registration), or an API key in the
  `Authorization: Bearer` header. Keys are free at `/login`.
- **Categories:** Developer tools, AI coding agents, Design, Productivity
- **Tools (31):** recall, remember, forget, review_plan, export_rules, start_mission, next_step, save_checkpoint,
  load_checkpoint, context_budget, find_skills, get_skill, find_mcp_servers, check_sources, design_page, audit_page,
  verify_fix, pick_fonts, pick_colors, get_layout_patterns, optimize_copy, choose_images, design_logo,
  make_creatives and the Studio workspace tools.
- **Logo:** `public/` icons; social image `public/opengraph-image.png`
- **Privacy:** `/privacy` · **Terms:** `/terms` · **Docs:** `/docs`

Install lines:

```
claude mcp add --transport http tact https://tactmcp.com/api/mcp --header "Authorization: Bearer YOUR_KEY"
```

## Do these first

| # | Directory | How | Needs your login? |
|---|---|---|---|
| 1 | **Official MCP Registry** (feeds Glama, PulseMCP, mcp.directory, GitHub/VS Code) | `server.json` is in this repo. Either `mcp-publisher login github` then `mcp-publisher publish` (namespace `io.github.clujkeebs/tact`), or domain auth on `tactmcp.com` (namespace `com.tactmcp/tact`) once DNS is live | GitHub login, or none with domain auth |
| 2 | **Glama** | Auto-imports the registry within about an hour. Then claim the listing and add a test API key so its health check passes | Glama login to claim |
| 3 | **Claude Connectors Directory** | `claude.ai/directory/manage` → Submit new → MCP connector. Needs docs URL, privacy policy, support contact, icon. Every Tact tool already has a title and read-only/destructive hints. The server supports OAuth sign-in, which this directory expects | Your paid Claude account |
| 4 | **GitHub MCP Registry / VS Code** | After step 1, post an onboarding request in `github/github-mcp-server` discussion #1257 | GitHub login |
| 5 | **mcpservers.org** | Form at `mcpservers.org/submit` (free, about 2 weeks; $39 for 24 hours) | No, needs a contact email |
| 6 | **punkpeye/awesome-remote-mcp-servers** | Pull request adding one line, marked as key auth | GitHub login |
| 7 | **Docker MCP Catalog** | Pull request to `docker/mcp-registry` (`server.yaml`, `tools.json`, `readme.md`). API-key remote servers unverified | GitHub login |
| 8 | **mcp.so** | `mcp.so/submit`; the paid $39 path appears to be the reliable one | No |
| 9 | **Product Hunt** | Draft is ready; pick a launch day | Your Product Hunt account |

## Blocked today, and what unblocks them

| Directory | Blocker | Fix |
|---|---|---|
| **Smithery** | Publishing closed on 31 Oct 2026; now a curated directory | None |
| **Composio** | No public listing path; each Composio user adds a custom MCP URL themselves | Add a docs line telling Composio users the URL |
| **OpenAI / ChatGPT plugin directory** | Needs your OpenAI organisation login, org verification, a domain token, test cases and a demo video | OAuth sign-in is now built, so the server qualifies; you submit |
| **Cursor Marketplace, cursor.directory, Cline Marketplace, Gemini CLI gallery, awesome-mcp-servers** | Need a public GitHub repo; this repo is private | Create a small public repo (README, `server.json`, install notes, logo, licence, no source) |
| **Windsurf, OpenTools, MCP Market** | Submission path unverified | Check each site by hand |

OAuth sign-in shipped on 13 Dec 2026, which opens OpenAI and removes the doubt on Claude and Docker.
