# Tact: Claude Connectors Directory submission

Submit at **claude.ai/directory/manage** and choose **MCP connector**. Any paid Claude plan can submit. Anthropic scans the submission and lists it as a Community connector by default. Directory connectors are the ones Claude Duet is shown to use.

Every answer below is ready to paste. Tact already meets the technical bar: all 35 tools have a title and a `readOnlyHint` or `destructiveHint`, and sign-in is OAuth 2.0 with dynamic client registration.

## Connection

- **Server URL:** `https://www.tactmcp.com/mcp`
- If Tact is already added to your Claude account as a custom connector, you can pick it instead of pasting the URL.

## Tools

The portal reads them from the server. Nothing to type.

## Listing

- **Name:** Tact
- **Tagline:** The manager for your agent: your rules, the right skills, a plan with checks, and what it learned last time.
- **Description:**
  Tact makes every agent run start from what you already taught it. Call `start` with a task. It returns:
  - your rules, permissions and lessons from earlier runs;
  - the skills and connected tools that fit;
  - a plan with checks and a definition of done.

  Call `finish` at the end and the lesson is kept for next time.

  For always-on agents, "Tact, check in" returns your open goals, failed or stuck work and saved jobs, most important first. Design tools audit a page, write a spec for your product and grade the result.
- **Category:** Productivity (or Developer tools)
- **Website:** https://www.tactmcp.com
- **Docs:** https://www.tactmcp.com/docs
- **Privacy policy:** https://www.tactmcp.com/privacy
- **Terms:** https://www.tactmcp.com/terms
- **Support:** support@tactmcp.com

## Use cases

1. "Tact, fix the checkout webhook bug." It returns the user's rules, past lessons about webhooks, a debugging plan with checks, then records what fixed it.
2. "Tact, check in." It returns the open goals, failed runs and saved jobs ranked by importance, for a scheduled task in Claude Duet.
3. "Tact, make my vibecoded landing page look like a real product." It audits the page, writes a design spec, the agent rebuilds it, and Tact grades it again.
4. "Remember: never push to main without asking." It is stored as a rule that applies to every later run.
5. "Tact, do the marketing for my launch." It returns one message asking for every account needed, a plan, and guardrails before anything is posted.

## Company

- **Company:** Cluj Keebs
- **Product:** Tact MCP
- **Contact:** hello@tactmcp.com

## Authentication

- OAuth 2.0 authorization code with PKCE, plus dynamic client registration.
- Metadata:
  - https://www.tactmcp.com/.well-known/oauth-authorization-server
  - https://www.tactmcp.com/.well-known/oauth-protected-resource
- Users sign in with their Tact account. API keys (`tct_live_…`) also work for other clients.

## Data handling

- **Stored, per account:** memories the user or agent saves (rules, preferences, lessons), saved skills, the run log (goal, kind, outcome, summary), checkpoints, and the list of tools the client reports in `setup`.
- **Not stored:** file contents, page source, or the user's other connectors' data.
- **Deletion:** `forget` deletes any memory, skill or setup. Deleting the account removes all of it.
- **Sharing:** shared skill ranking receives skill ids and counts only, never user text. No training on user data, no third-party trackers.

## Test and launch

- Use a Tact account on the free plan. Sign-in creates one.
- Suggested test: "Tact, check in", then "Tact, build a waitlist page for a coffee app", then call `finish` on the run.

## Compliance

Read each of the seven acknowledgments yourself before ticking it. They are commitments made in your name.
