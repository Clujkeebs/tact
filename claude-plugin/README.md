# Tact for Claude Code

Tact is the manager for your AI agent. This plugin connects Claude Code to the hosted Tact MCP server and
reminds Claude to use it for questions, research, marketing and code: `start` first (your rules, the skills to use, which of your own tools fit, a plan
with checks), `finish` last (what happened, so the next task starts with the lesson).

## Install

```
/plugin marketplace add clujkeebs/tact
/plugin install tact@tact
```

Then run `/mcp`, choose `tact` and sign in. No API key is needed. Free accounts get 50 calls a month.

## What it adds

- The Tact MCP server (`https://www.tactmcp.com/mcp`), signed in with OAuth.
- Two hooks that print one reminder: on every prompt, and at session start and after a compaction. This is what
  makes the rules come back after Claude Code compacts the conversation.
- `/tact:setup`: tells Tact which MCP servers, skills, plugins and connectors you have, so tasks are routed to them.
- `/tact:run <task>`: runs one task through Tact by hand.
- `/tact:mission <goal>`: runs a long job as a mission, one checked step at a time. The mission is saved:
  `/tact:mission` with nothing after it carries on from the step it reached, in this session or a later one.
  `/tact:mission status` shows the steps, `/tact:mission stop` drops it.

## What is sent

Only what the agent passes to a Tact tool. In the loop that is the request text, the names and descriptions of
installed tools, what happened on the task, and the rules, lessons and skills you choose to keep. Tact cannot read
your files or your repository. See https://www.tactmcp.com/privacy for the details.

## Remove

```
/plugin uninstall tact@tact
```
