# One pass for vague improvements

Use the same project on each MCP start. For example, send
`{"project":"sample","request":"Improve it, add more!"}`.
The first ready response asks for at most one local improvement to the existing artifact, a before/after check and a stop. If the target or benefit is unclear, finish partial with the precise obstacle and remaining work. Do not create another demo. The compact brief carries standing rules and permissions, supplied context, saved “Decided” facts, the most recent same-project checkpoint's decisions, next steps and questions, and the previous run's outcome and remaining items when available. Load the relevant full checkpoint before acting. A summary cannot recover unsaved constraints.

An equivalent request such as “keep improving” or “add more demos” gets a paused response before monthly quota reservation. This is still a request against the hourly rate limit. No new run opens.

- For unfinished work use the original run value to finish. Retain that value until finish succeeds. A duplicate finish is idempotent.
- For a closed attempt, pause on missing evidence or an already reported delivery. A specific task like “fix keyboard focus on the existing demo” goes through normal planning. A newer same-project start with a qualifying recorded finish resets the brake on a closed attempt. This uses the existing client proof check. Tact cannot establish that a result is independently verified or materially different.
- After explicit approval for one more pass, repeat the vague start with `resume_iteration` containing `run_id` from the pause's `previous_run_id` and `user_authorized: true`. This is a client attestation. It must refer to the current closed attempt in this account and project. It grants no permission for publication, spending or other actions. A new pass consumes normal quota and makes the old approval stale.

The operation cap applies only to recognized short English requests through MCP start. It uses retained account history (including the default global scope when project is omitted). Clearing or evicting entries resets history. Starts are serialized in one process under the existing lock with a 15-second wait limit. Multiple workers or lock timeouts can race. Tact cannot limit client-side generation, retries outside this path, differently worded tasks or provider spend.

## Measuring

Monthly usage counts accepted starts. The start response's sent and saved token fields are character-based estimates. The compact pass reports zero estimated savings against its own untrimmed brief. Use context_budget for current window occupancy. Host-supplied token counts (including zero) take precedence over character estimates. The known subtotal excludes unsized items. If those could mask a full window, check unknown_items before relying on the percentage. Provider tokens spent and dollar savings are unknown without separate provider telemetry.

Run `npm test -- tests/context.test.ts tests/mcp-lean.test.ts`. The synthetic size comparison serializes the ordinary planner on an empty store and the compact MCP response for the same input. The MCP response also includes quota and the success envelope. The test counts accepted starts separately from attempted calls and measures neither actual model consumption nor production behavior.
