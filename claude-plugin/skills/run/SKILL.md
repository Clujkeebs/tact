---
name: run
description: Run a task through Tact so it starts with the user's rules, the right skills and tools, and a plan with checks, and ends with the lesson kept. Use at the start of any task, and when the user says "use Tact".
argument-hint: "[the task, as you would normally ask it]"
---

Run this task through Tact: $ARGUMENTS

1. Call the Tact `start` tool with only shareable task details when enabled and in scope. For quick science and everyday questions answer directly and finish. Pass `client: "claude-code"` and the project name as `project`.
2. Follow what comes back:
   - `know`: the user's rules, permissions, lessons and design system. Apply them without being asked.
   - `use`: the skills to follow, and which of your own installed skills, servers and plugins fit. Use those instead of doing the work by hand.
   - `plan`: do the steps in order and run each check. If `plan.mission` is present, call `next_step` after each step and follow every reply until it says complete.
   - `ask_first`: ask the user these in one message, and only these. Always require exact authorization for external writes and spend.
3. When the work is done, stopped or failed, call the Tact `finish` tool with the `run` value from step 1: the outcome, what worked, each problem with its cause and fix, anything the user corrected, and the skills and tools you used. Report honestly. A failed run teaches more than a silent one.

If `start` says Tact has no setup for this client, run the `tact:setup` skill once, then continue.
If a response has `status: "limited"`, follow the rules it returns and tell the user the upgrade message in its exact words.
