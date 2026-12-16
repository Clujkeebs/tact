# Run your own Tact

Tact is source-available under the [Functional Source License](LICENSE.md). You can run it for yourself or your company at no cost. The hosted service at [tactmcp.com](https://www.tactmcp.com) is the same code, run for you.

## Five minutes, no account anywhere

Needs Node 24 and git.

```bash
git clone https://github.com/Clujkeebs/tact.git
cd tact
npm install
TACT_UNMETERED=true npm run dev        # http://localhost:3001
```

With no database configured, Tact keeps its data in `.data/` (git-ignored) and uses a dev sign-in: any email, no password, no email sent.

1. Open <http://localhost:3001/login>, type any email and continue.
2. On the dashboard, click **Create API key** and copy the `tct_live_…` value.
3. Connect your agent. For Claude Code:

```bash
claude mcp add --transport http tact http://localhost:3001/mcp \
  --header "Authorization: Bearer tct_live_YOUR_KEY"
```

Other MCP clients take the same URL and header.

4. Paste this as your first prompt:

> Call Tact setup with the MCP servers, skills, plugins and connectors you have installed. From now on, start every task with Tact start and end it with Tact finish. First task: <what you want done>.

To check it from a terminal instead:

```bash
curl -s http://localhost:3001/mcp \
  -H "Authorization: Bearer tct_live_YOUR_KEY" \
  -H "Content-Type: application/json" -H "Accept: application/json, text/event-stream" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"start","arguments":{"request":"fix the login bug"}}}'
```

A reply with `"status":"ready"` means it works.

## What `TACT_UNMETERED=true` does

It lifts the monthly call quota for every account on your server. Without it, your accounts get the hosted plan limits (Free: 50 calls a month) and see upgrade links to tactmcp.com. Set it on every self-hosted copy.

## Running it for a team

`npm run dev` is for one machine. For a shared server:

| Setting | Value |
| --- | --- |
| `DATABASE_URL` | A Postgres connection string. Run `npm run db:migrate` once. |
| `AUTH_SECRET` | `openssl rand -base64 32`. Signs sessions. |
| `API_KEY_PEPPER` | Another random secret. Changing it later revokes every key. |
| `NEXT_PUBLIC_APP_URL`, `APP_URL` | Your server's public address, set before `npm run build`. |
| `TACT_UNMETERED` | `true` |
| `ANTHROPIC_API_KEY` | Optional. Without it, `optimize_copy` uses its built-in formulas and says so. |

Then `npm run build && npm start`. Sign-in becomes email and password. Every variable is described in [`.env.example`](.env.example). For a single box with a persistent disk and no Postgres, set `ALLOW_LOCAL_STORE=true` instead of `DATABASE_URL`.

Health check: `GET /api/health` reports the storage, sign-in mode and features in use.

## Self-hosted or hosted

| | Your own server | tactmcp.com |
| --- | --- | --- |
| Price | Free | Free: 50 calls a month. Pro $7 and Builder $19 a month. |
| Rules, memory, lessons, your skills | Yes | Yes |
| Built-in skill library, plans, checks | Yes | Yes |
| Skill ranking | Learns from your runs only | Learns from every account's outcomes, so the skills that work rise first |
| Setup and updates | You run it | Nothing to run; sign in from `/mcp` with no key |
| Your data | Stays on your server | Stored by Tact. See [Privacy](https://www.tactmcp.com/privacy). |

## What the licence allows

Use it, change it and run it for yourself, your company or your clients. What you may not do is offer Tact, or a product built from it, as a competing hosted service. Each release becomes Apache 2.0 two years after it ships. The [licence](LICENSE.md) is the exact text.
