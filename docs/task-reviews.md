# Task reviews over MCP

These are excerpts from synthetic SDK calls in tests/mcp-lean.test.ts. The
client explicitly selected the tools. A host can decline to call them. Enable
Tact in the current chat and inspect tool activity to test host selection.
Each start uses a call. Keep private information out of requests and summaries.

## Two turns in one clean session

* Why does ice float? → `science`, `quick`, one step, no mission.
* Turn that into a one-slide lesson for 12-year-olds. → `lesson`, `quick`, one step, no mission.

Both finish replies included `"recorded":true` and `"verified":false`. The
client supplied the following illustration. The server provides review
guidance and records outcomes. It did not establish factual correctness.

> **Why ice floats**
> When water freezes, its molecules spread out into a pattern. The same amount
> of water takes up more space. That makes ice less dense, so ice cubes float
> in your glass.

The explanation connects equal mass and greater volume to lower density in
ordinary liquid water. It uses one example, three short sentences and no equation.

## Review examples

Selected fields from start.plan.reviews and finish follow. The client
intentionally closed these as partial without asserting evidence.

### Why is the sky blue?

**science** — State the claim. Identify the evidence type (observation, experiment, model or review) and what it supports. Name a limitation or uncertainty. Check units and assumptions where relevant. Separate correlation from causation and flag claims without evidence.

`{"recorded":true,"outcome":"partial","verified":false}`

### Tutor me in algebra

**tutoring** — Find the learner's sticking point. Model one step, then give a similar practice question and a way to check it. Trace sourced claims to a consulted work and page or section. Flag missing sources. Never invent citations.

`{"recorded":true,"outcome":"partial","verified":false}`

### Synthesize these studies for a literature review

**synthesis** — Build a claim-to-source table. Compare methods, agreements and conflicts. Separate findings from your interpretation. Trace sourced claims to a consulted work and page or section. Flag missing sources. Never invent citations.

`{"recorded":true,"outcome":"partial","verified":false}`

### Outline an essay on poetry

**writing** — Outline the thesis, support and counterargument. Preserve the writer's voice and distinguish quotation, paraphrase and original analysis. Trace sourced claims to a consulted work and page or section. Flag missing sources. Never invent citations.

`{"recorded":true,"outcome":"partial","verified":false}`

### Review my essay against this rubric

**rubric** — Map each supplied criterion to a passage, a gap and a concrete revision. Use only supplied weights. Flag missing criteria instead of guessing a grade. Trace sourced claims to a consulted work and page or section. Flag missing sources. Never invent citations.

`{"recorded":true,"outcome":"partial","verified":false}`

### Review the engineering requirements for a sensor interface and document the operating limits and acceptance tests

**engineering** — List requirements, units and assumptions. Map interface constraints and operating limits. Consider failure and misuse cases. For each requirement pair an acceptance test with expected and observed results. Mark untested items unverified. Do not claim certification.

`{"recorded":true,"outcome":"partial","verified":false}`

### Review a physics lab report using this rubric and check engineering tolerances

**science** — State the claim. Identify the evidence type (observation, experiment, model or review) and what it supports. Name a limitation or uncertainty. Check units and assumptions where relevant. Separate correlation from causation and flag claims without evidence.

**rubric** — Map each supplied criterion to a passage, a gap and a concrete revision. Use only supplied weights. Flag missing criteria instead of guessing a grade. Trace sourced claims to a consulted work and page or section. Flag missing sources. Never invent citations.

**engineering** — List requirements, units and assumptions. Map interface constraints and operating limits. Consider failure and misuse cases. For each requirement pair an acceptance test with expected and observed results. Mark untested items unverified. Do not claim certification.

`{"recorded":true,"outcome":"partial","verified":false}`
