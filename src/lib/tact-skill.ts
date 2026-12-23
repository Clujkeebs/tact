/**
 * The Tact skill for Claude (claude.ai, Claude Duet, Claude Code): one SKILL.md
 * that tells any Claude what "Tact" means and how to run it, so a chat that
 * hears "Tact" calls the connector instead of guessing.
 */
export const TACT_SKILL_MD = `---
name: tact
description: Tact is the user's agent manager (tactmcp.com), connected as the Tact MCP connector. Use this whenever the user says "Tact", "use Tact", "Tact, do X" or "Tact, check in", or voice typing wrote it as "tagged" or "tack" ("use tagged"), and at the start of any task, including everyday questions, science, writing, marketing, code or an authorized scheduled check. It is not the word tact (diplomacy) and not something to research.
---

# Tact

Tact is connected to you as an MCP connector named Tact. It holds what the user taught their agents (rules, permissions, preferences, lessons from past runs), picks the skills and tools for a task, gives a plan with checks, and keeps what was learned. You do the work; Tact keeps it consistent.

## Every task

1. Call the Tact \`start\` tool first for each new task when enabled and in scope. Respect opt-outs. Send only shareable task details. Starts use quota and can save task history.
2. For a quick question, apply the rules and answer directly. Verify uncertain or current claims with authoritative sources when available. Say what you could not check.
3. For complex work follow the plan and checks. Use \`next_step\` for a mission. For marketing define audience, offer and goal, compare conversion rates using authorized reports and draft privately.
4. Call \`finish\` with the run, outcome and short safe summary. Report only real evidence. Never infer delivery from a schedule.

## Missions

When the user types \`/mission\` (with a goal, with nothing, or with status or stop), pass it to \`start\` exactly as typed. Tell them \`mission_status.say\`, then follow \`plan.first\` and \`next_step\` until the mission is complete.

## Check-ins

Use check_in.priorities only within the scope the user authorized. Schedule only on request.

## Sites with no connector

If authorized, use your browser (Claude Duet's own browser, Claude in Chrome or computer use). The user signs in themselves. Never ask for, store or type a password, seed phrase or private key.

## Lines not to cross

Require explicit approval for the exact spend, payment, public post or message and an available tool before acting. Follow every line under \`guard\`. Report results honestly, losses and failures included.

If Tact's tools are missing, tell the user to add the Tact connector: https://www.tactmcp.com/go
`;
