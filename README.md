# Tact

**Your AI agent forgets. Tact remembers.** One MCP server that hands your agent your rules, the right skills, a plan with checks and the lessons from last time, at the start of every task, then records what happened at the end.

Free to self-host. Or use the hosted service, which learns from every account. [Pricing](https://www.tactmcp.com/pricing) · [Docs](https://www.tactmcp.com/docs) · [Run your own](SELF_HOSTING.md)

[![Eight pages from the Tact template library](public/readme-templates.jpg)](https://www.tactmcp.com/templates)

## The problem

- You told your agent a rule last week. After a few compactions it's gone.
- You installed skills. They never fire.
- The agent hit the same bug twice and fixed it the same slow way twice.
- Thirty MCP servers are loaded and nobody knows which ones earn their place.

Tact doesn't write your code. Your agent does. Tact makes it do the job your way, every time.

## Try it

**Hosted, in Claude Code.** No key to paste. Sign-in happens inside `/mcp`:

```
/plugin marketplace add clujkeebs/tact
/plugin install tact@tact
```

Claude Code hooks remind the agent to call Tact. In Claude chat, enable Tact in the tools menu and add this instruction where supported:

> Use Tact for each new task in scope, including science, writing, marketing and code. Call start with only shareable details. Answer quick questions directly or follow the plan for complex work, then call finish with the actual outcome.

The client decides when to invoke tools. Each start uses one call and can save task details. See [sample science, academic and engineering reviews](docs/task-reviews.md). Check the tool activity for both calls. Free: 50 calls a month, no card.

**Any other MCP client:** `https://www.tactmcp.com/mcp`. Snippets for Codex, Grok Build and others are in the [docs](https://www.tactmcp.com/docs).

**Self-hosted, with no account anywhere:**

```bash
git clone https://github.com/Clujkeebs/tact.git && cd tact
npm install && TACT_UNMETERED=true npm run dev
```

Then follow [SELF_HOSTING.md](SELF_HOSTING.md) to connect your agent (two minutes).

## How it works

Every task is start, work, finish.

| When | Tool | What happens |
| --- | --- | --- |
| Once | `setup` | Your agent lists its MCP servers, skills, plugins and connectors. Tact maps what each can do, flags overlaps and gaps, and tracks which ones get used. |
| Start of every task | `start` | Returns your rules, the lessons from past runs on this project, the skill to follow, which of your tools to use, a plan with checks and the definition of done. |
| In between | — | Your agent does the work. |
| End, including failures | `finish` | Records the outcome, what worked, what broke and what fixed it. The next `start` begins with that lesson. |
| Any time | `remember`, `save_skill` | Keep a rule, preference or lesson, or a way of doing a job. `start` hands it back when it applies. |

Tact also ships design tools that grade and specify pages (`audit_page`, `verify_fix`, `design_page`, `pick_fonts`, `pick_colors`, `optimize_copy`), a template library and Studio. The full list is in the [reference](docs/REFERENCE.md#the-tools).

## Free vs paid

| | Self-hosted | Hosted Free | Pro | Builder |
| --- | --- | --- | --- | --- |
| Price | $0 | $0 | $7 a month | $19 a month |
| Calls | Unlimited | 50 a month | 2,000 a month | 10,000 a month |
| Rules, memory, lessons, your skills | Yes | Yes | Yes | Yes |
| Skill ranking | From your runs | From every account | From every account | From every account |
| Servers to run | Yours | None | None | None |

The hosted ranking is the difference: every account's reported outcomes move the shared table (each account's influence is capped), so the skills that actually work come first for everyone.

## Docs

- [Optional open-source tools by task](docs/optional-recommendations.md)

- [Read a public Solana snapshot](docs/solana-review.md) with MCP start.

- [SELF_HOSTING.md](SELF_HOSTING.md): run your own copy, alone or for a team.
- [docs/REFERENCE.md](docs/REFERENCE.md): every tool, environment variable, the API, metering and security.
- [ARCHITECTURE.md](ARCHITECTURE.md): how the code is organised.
- [CONTRIBUTING.md](CONTRIBUTING.md) and [SECURITY.md](SECURITY.md).

## Licence

[Functional Source License 1.1, Apache 2.0 future licence](LICENSE.md). Use it, change it and self-host it for yourself, your company or your clients. Don't offer it as a competing hosted service. Each release becomes Apache 2.0 two years after it ships.
