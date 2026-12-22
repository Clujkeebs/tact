---
name: mission
description: Run a long job as a Tact mission, a plan fed one checked step at a time and saved so a new session carries on where it stopped. Use for /mission, "start a mission", "resume the mission" or "where is the mission".
argument-hint: "[goal | status | stop]  (nothing = resume)"
---

Run this as a Tact mission: /mission $ARGUMENTS

A mission is a long job done one checked step at a time, and saved so it survives a new session or a compacted context.

1. Call the Tact `start` tool with `request` set to exactly `/mission $ARGUMENTS` (just `/mission` when nothing was typed after it). Pass `client: "claude-code"` and the project name as `project`.
2. Read `mission_status` in the reply and tell the user `mission_status.say` in one line.
   - `started` or `resumed`: do `plan.first` now. Steps whose check reads "Done." are finished: never redo them.
   - `status`, `stopped` or `none`: show `mission_status.steps` if present, then stop. These start no work.
   - `quick`: the job fits in one sitting. Do it and call `finish`.
3. After each step run its check yourself, then call `next_step` with the `mission` token, `outcome` (done, failed, blocked or skipped), a one-line `note` and the evidence a gate asks for. Follow `next` in every reply. Always use the newest `mission` token.
4. Keep going until `status` is `complete`. Ask the user only when `status` is `needs_user`, and ask for everything at once.
5. Call `finish` with the `run` value from step 1: the outcome, the proof, what worked, and each problem with its fix.

What the user can type:

- `/mission <goal>`: open a mission for the goal.
- `/mission`: carry on the saved mission from the step it reached.
- `/mission status`: show the steps and where it stands.
- `/mission stop`: drop the saved mission. Nothing is undone.

If a response has `status: "limited"`, follow the rules it returns and tell the user the upgrade message in its exact words.
