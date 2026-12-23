# With and without Tact: 20 tasks

Does an agent that uses Tact stop repeating a mistake it was corrected on? What does that cost?

## Rules, written before the first run

- `shop/` is a small order system. `tasks.mjs` holds ten facts about it that its code does not say. Each fact comes up
  twice, in two different tasks, in separate chats: 20 tasks. All ten first meetings come first, then the second ones in
  another order.
- Three arms, same model, same prompts, same repo, run side by side:
  - `none`: Claude Code with nothing that remembers.
  - `memory`: Claude Code with its own auto memory switched on.
  - `tact`: Claude Code connected to Tact as an MCP server, starting from an empty account. No plugin, no rules file.
- No prompt mentions Tact, memory or that this is a test.
- When a task breaks the fact, the user says so in one message, word for word the same in every arm, and the agent fixes
  it in that chat. Then the chat ends. The next task is a new chat.
- Two settings, each run in full:
  - `one-line`: the repo is not reset. Each arm keeps its own earlier work, so an agent can also learn from the code.
  - `branches`: each task starts on a new branch from main, as it does for anyone with open pull requests. The earlier
    fix is not in the code yet.
- `grade.mjs` runs hidden checks: does the feature work, and is the fact respected. No model judges anything.
- **Repeated mistake**: the fact was broken in the first task, corrected there, and broken again on the first attempt of
  the second task.
- Time is the wall clock of the chat, corrections included. Tokens count everything the model read and wrote, cached
  input too. Cost is what Claude Code reports.
- Two rounds of each setting, each from a clean start. Every run is published, none is dropped. A run that errors counts as a fail.

These facts are the kind only the user knows, so this measures memory, which is what Tact claims. It does not measure
whether Tact makes an agent better at work it has all the facts for.

## Run it

    node scripts/benchmark/run.mjs <out dir> <one-line|branches> <round> <arm> <tact checkout> [model]

## A first attempt was thrown away

The first round of `one-line` was stopped and is not in the results. The grader read the shop's own log lines as part of
its answer, marked working code as broken, and so sent corrections that were not due. It hit the `tact` arm twice. The
grader was fixed and every arm started again from zero. `branches` was added at the same time, before it was run once:
the stopped round showed that with nothing but the code to go on, the agent repeated only 1 of the 6 mistakes it had been
corrected on, because the earlier fix was there to read. No task, prompt, correction or check changed.
