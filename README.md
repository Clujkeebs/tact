# Tact

**Your AI stops making the same mistake twice.** Correct it once, and Tact hands that correction to Claude Code, Cursor, Codex, Claude chat and any other MCP client before the next task.

Your agent calls `start` before it works and gets your rules, the lessons from last time and a plan with checks. It calls `finish` after, and what went wrong becomes the next lesson.

We ran 20 coding tasks three ways and [published the result, including where Tact lost](https://www.tactmcp.com/benchmark). An agent with no memory repeated 17 of 31 corrected mistakes. Tact repeated 0 of 27. Claude Code's own memory came close, with 1 of 28, for about half of Tact's cost. Tact carries the correction between apps as well.

[Connect Tact](https://www.tactmcp.com/docs) · [Hosted plans](https://www.tactmcp.com/pricing) · [Self-host](SELF_HOSTING.md)

## What survives a change of agent?

In this local example, a planner proposed a piano lesson brief. After approval in Studio, a second MCP request on the same account read back the booking goal. The screenshots use a synthetic account and sample work.

![Studio showing the approved goal, audience, free lesson constraint and required booking check](docs/screens/shared.png)

**Before the reply.** Tact received a start. The next agent should check what happened before repeating the work.

![Run receipt with execution unknown and no qualifying evidence](docs/screens/waiting.png)

**After the reply.** The client reported that it read the approved goal back. Tact accepted that evidence for the handoff. The booking flow still needs its own test.

![The same run after finish, showing accepted client-reported evidence](docs/screens/done.png)

<details>
<summary>See a simulation stop when proof is missing</summary>

The Studio preview stopped at research. No agent ran or contacted a student.

![Simulation stopped for missing schedule sources with draft and independent review skipped](docs/screens/sim.png)

</details>

## Connect once

**Claude chat** — Add `https://www.tactmcp.com/mcp` as a custom connector, sign in and enable Tact in the chat’s tools menu. For Claude Code run these commands inside Claude, then use `/mcp` to sign in.

```
/plugin marketplace add clujkeebs/tact
/plugin install tact@tact
```

**Cursor (Grok Build) and VS Code** — Open [Add to Cursor](https://www.tactmcp.com/go?client=cursor) or [Add to VS Code](https://www.tactmcp.com/go?client=vscode), press the button and sign in. No key.

**Codex CLI** — Run `codex mcp add tact --url https://www.tactmcp.com/mcp` in a terminal. If sign-in does not start, run `codex mcp login tact`. Sign in, choose **Allow access** and check that `codex mcp list` shows OAuth. Start a new session.

**API key fallback** — Create a key in the [dashboard](https://www.tactmcp.com/dashboard). Set `TACT_API_KEY` privately in the environment that starts Codex. Add this to `~/.codex/config.toml` and restart Codex.

```toml
[mcp_servers.tact]
url = "https://www.tactmcp.com/mcp"
bearer_token_env_var = "TACT_API_KEY"
```

Check the chat’s tool activity for `start` and `finish`. The client decides which tools to call. Starts use quota and can save task details. Leave secrets and private information out. A recorded finish alone does not verify a result.

**Run locally** — [Use Node 24 and the self-hosting guide](SELF_HOSTING.md). The code is source-available under [FSL-1.1-ALv2](LICENSE.md). Competing use is restricted. The Apache 2.0 grant takes effect two years after the applicable version was made available.

[Explore real website design references and prepare a brief for your agent](https://www.tactmcp.com/references)

## Try it

> Use Tact start. Build me a website for Orchard. We sell fruit boxes to busy families. Show me the first screen, test the main button and tell me what you checked. Finish with the real outcome.

Later, with `project` set to `orchard` and those facts saved, even “build me a website” returns a brief for busy families.

## How it works

Every task is start, work, finish.

| When | Tool | What happens |
| --- | --- | --- |
| Once | `setup` | Your agent lists its MCP servers, skills, plugins and connectors. Tact maps what each can do, flags overlaps and gaps, and tracks which ones get used. |
| Start of every task | `start` | Returns your rules, the lessons from past runs on this project, the skill to follow, which of your tools to use, a plan with checks and the definition of done. |
| In between | — | Your agent does the work. |
| End, including failures | `finish` | Records the outcome, what worked, what broke and what fixed it. The next `start` begins with that lesson. |
| Any time | `remember`, `save_skill` | Keep a rule, preference or lesson, or a way of doing a job. `start` hands it back when it applies. |

Tact also ships design tools that grade and specify pages (`audit_page`, `verify_fix`, `design_page`, `pick_fonts`, `pick_colors`, `optimize_copy`), a design reference library and Studio. The full list is in the [reference](docs/REFERENCE.md#the-tools).

## Free vs paid

| | Self-hosted | Hosted Free | Pro | Builder |
| --- | --- | --- | --- | --- |
| Price | Your hosting costs | $0 | $7 a month | $19 a month |
| Calls | Unmetered with TACT_UNMETERED=true | 50 a month | 2,000 a month | 10,000 a month |
| Saved memories | Configured plan | 25 | 300 | 1,000 |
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
