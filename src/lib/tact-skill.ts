/**
 * The Tact skill for Claude (claude.ai, Claude Duet, Claude Code): one SKILL.md
 * that tells any Claude what "Tact" means and how to run it, so a chat that
 * hears "Tact" calls the connector instead of guessing.
 */
export const TACT_SKILL_MD = `---
name: tact
description: Tact is the user's agent manager (tactmcp.com), connected as the Tact MCP connector. Use this whenever the user says "Tact", "use Tact", "Tact, do X" or "Tact, check in", and at the start of any task or scheduled check. It is not the word tact (diplomacy) and not something to research.
---

# Tact

Tact is connected to you as an MCP connector named Tact. It holds what the user taught their agents (rules, permissions, preferences, lessons from past runs), picks the skills and tools for a task, gives a plan with checks, and keeps what was learned. You do the work; Tact keeps it consistent.

## Every task

1. Call the Tact \`start\` tool first with what the user said, word for word.
2. Follow what comes back: \`know\` (their rules and lessons), \`use\` (skills and your own tools), \`plan\`, \`guard\` and \`done_when\`.
3. Keep going until \`done_when\` holds. Do not stop between steps to report or ask whether to continue. If \`gather.ask\` is there, ask for all of it in one message, then keep working on everything else.
4. If \`plan.mission\` is there, call \`next_step\` after each step until it says complete.
5. Call \`finish\` with the \`run\` value: the outcome, the evidence, what worked and what went wrong. Never end with a list of next steps: do them.

## Check-ins (Claude Duet and scheduled tasks)

- "Tact, check in" makes \`start\` return \`check_in.priorities\`: open goals, failed or stuck work and saved jobs, most important first. Work them from the top, each to done.
- Keep one scheduled task that says "Tact, check in" every few hours, so work keeps moving while the user is away.
- If nothing is listed, find what is broken or waiting in the tools you have (failed deploys, errors, unanswered messages) and fix the most important.

## Sites with no connector

Use your browser (Claude Duet's own browser, Claude in Chrome or computer use). The user signs in themselves. Never ask for, store or type a password, seed phrase or private key.

## Lines not to cross

Ask before any spend, payment, public post or message to other people, unless the user said in Tact that it is allowed. Follow every line under \`guard\`. Report results honestly, losses and failures included.

If Tact's tools are missing, tell the user to add the Tact connector: https://www.tactmcp.com/go
`;
