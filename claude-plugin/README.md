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
- Reminders: one line on every prompt, at session start and after a compaction, and one before a compaction that asks
  for your unfinished requests to be kept word for word.
- A stop check. When Claude ends a turn while the task it opened with Tact still has something you asked for open, Tact
  sends it back once with the list, in your words. If nothing has moved when it stops again, the turn ends. It never
  holds a turn while a background agent or workflow is running (a background shell command does not count), after a task was reported failed or abandoned, or when Tact cannot be
  reached. To end the work, tell Claude to stop and it closes the task.
- What waits on you, shown as the turn ends, until it is done or you say to stop asking.
- A reload after a compaction: the open requests, the task's run value and the step a mission is on.
- `/tact:setup`: tells Tact which MCP servers, skills, plugins and connectors you have, so tasks are routed to them.
- `/tact:run <task>`: runs one task through Tact by hand.
- `/tact:mission <goal>`: runs a long job as a mission, one checked step at a time. The mission is saved:
  `/tact:mission` with nothing after it carries on from the step it reached, in this session or a later one.
  `/tact:mission status` shows the steps, `/tact:mission stop` drops it.

## What is sent

Only what the agent passes to a Tact tool. In the loop that is the request text, the names and descriptions of
installed tools, what happened on the task, and the rules, lessons and skills you choose to keep. The hooks send the
session id, the request that was already sent to start (turned into a fingerprint, not stored from the hook), whether a turn is already being continued, and the kinds of
background task still running. They never send your messages, Claude's replies, file paths or commands. Tact cannot
read your files or your repository. See https://www.tactmcp.com/privacy for the details.

To use the plugin without its hooks, set `"disableAllHooks": true` in your Claude Code settings. That turns off every
hook you have, not only these.

## Remove

```
/plugin uninstall tact@tact
```
