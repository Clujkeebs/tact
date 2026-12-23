# Checking a deliverable

Send a complete, non-sensitive `delivery` on MCP start. Use a new start with
`delivery.corrects` set to the prior run ID for a correction in the same
project. The replacement brief is authoritative within existing permissions.
Check replaced_fields. The old outcome becomes historical and a late finish
cannot reinstate it. Review any separate standing rules independently.

```json
{
  "artifact": "report",
  "audience": "students",
  "entry": "course portal",
  "environment": "delivered",
  "asset": "illustration",
  "surface": "cover",
  "integration": "none",
  "sources": [{"name": "rubric", "role": "requirement"}]
}
```

Direct storefront build requests get a conservative default contract. Check
these assumptions before work. Supply explicit delivery for other artifacts,
different audiences, owner-only setup or special source roles. Use requirement
for binding criteria, reference for inspiration and separate for another
deliverable. Missing material does not authorize a substitute. A temporary
asset requires a matching placeholder_approved_for and surface, with no
required asset displaced. Keep any approval narrow and explicit.

At finish include ordinary evidence and evidence.acceptance. Repeat the
actual artifact, audience, entry, environment, asset and surface. Use the
current run_id as revision. Report actual source roles with a result on each
requirement. Each result has a passed boolean and a short observed description.
Provide entry_result, functional_result and environment_result, visual_result
for visual work, backend_result for storefronts and integration_result for
required integrations. Keep payment activation separate with owner_setup only
when explicitly out of scope. A successful preview is never production proof.
Use owner_blocker only if an asset truly requires the owner's help.

A missing or mismatched check yields partial and outstanding items. Correct
via a new run. Invalid tool input must be fixed and resubmitted. The run log
keeps the intent and outcome, not the acceptance observations. Results are
client reports. Tact cannot force tool use, authenticate the truth of a report,
verify media rights or authorize publication.

## Service websites

A static contact brief can use `site_goal: "static_contact"` with the usual
website checks. Verify that the mail link opens the right draft without sending.
A vague site request can start with a private preview assumption. When the
visitor action is genuinely undecided, choose between opening an email draft
and saving an inquiry. Do not ask again when the brief resolves it.

Use `site_goal: "service_intake"` on website delivery for a working service
funnel. List public service labels in `capabilities` (up to eight). Some direct
build requests infer this goal. Check the returned contract before starting,
especially the default audience, entry and target. Preview is private review,
staging is production-like testing and production requires live evidence.
None grants deployment or data access.

Use an authorized synthetic fixture. Include backend_result for the server
write. In acceptance.service_result supply distinct passed/observed checks
for submitted (visitor action), fresh_session (same record after a new login),
owner_read, outsider_denied and claims_checked (no invented claims). Include
projects with capability, source (safe reference label), basis (public_work
or owner_confirmed) and result (what the project demonstrates). At least one
project must support the work and every listed capability needs coverage. Extra
pages carry no credit. Without labels only the supplied examples can be checked.

Include service_result.review with distinct author and reviewer role aliases,
revision equal to run_id, and separate ui and content observations with pass
or fail verdicts. A team plan alone provides no review evidence. Report gaps
as partial. Use no personal details, credentials or customer records. These
checks compare client reports and cannot independently verify people or facts.

## Feedback regression queue

Select one synthetic case in the existing MCP setup team preview. For example,
add this field inside the team object alongside the job, revision and aliases.

```json
{"feedback":{"applies":"task","source":"typed","issue":"unseen-reference"}}
```

Read proposal.synthetic and the proposed check in each role prompt. The preview
only proposes a check. It never runs it, saves a rule, shares a case or grants
access. Use the existing controls below when applicable. Keep only generalized
fixtures in code and review any contribution separately with permission.

| Case | Where to verify |
| --- | --- |
| wrong-artifact, static-intake, live-path, unseen-reference | Delivery at start and acceptance at finish |
| uncertain-rule | Private instruction confirmation and provenance |
| repeat-demo, quick-question | Start budget and lightweight routing |
| handoff, stale-close | Local feedback review and owner reminders, when enabled |
| missed-constraint, missing-proof, duplicate | Team review and bounded replay |
| cached-card, publication-state, inbox-scope, authority | Operational checks only. Verify the actual provider view and permissions separately. |

For a required visual comparison, include a source such as
`{"name":"layout board","role":"reference","inspect":true}` at start.
At finish report its name, role and result with the specific comparison.
Missing or failed inspection leaves the delivery partial. An optional
reference stays optional. Inspection confers no copying or publishing rights.

## One reviewable change

For a larger task, start with one step inside the existing delivery contract.
Use short non-sensitive labels. For example, this optional `delivery.step`
defines a synthetic export check.

```json
{
  "change": "Trim one export",
  "excluded": "Leave input and auth unchanged",
  "size": "One formatter",
  "check": "Same sample and reader",
  "reads": {"max_reads": 2, "max_bytes": 500},
  "metric": {"name": "bytes", "before": 800, "direction": "at_most", "target": 650}
}
```

Before each permitted reference read, pass `reference_read` to `context_budget`
alongside its usual size inputs. Set `limit` to step.reads, `used` to the
cumulative reads and bytes for this step (include retries), and `next_bytes`
to an enforceable upper bound. Begin at explicit zero only for a fresh step.
Stop for a missing count, compaction signal or excess. Narrow scope before
retrying. Use generic labels and counts only. Never supply session logs.
The decision compares reported counts. It cannot authorize a read, observe
external tools or enforce a limit outside Tact. Keep source caps in place.

At finish include the original metric in metrics and this example shape in
`evidence.acceptance.step_result` with the other required observations.

```json
{"check":"Same sample and reader","unchanged":true,"passed":true,
 "observed":"Export measured 640 bytes in the original reader","used":{"reads":2,"bytes":480}}
```

A different test, baseline, missing usage or missed target keeps the step
partial. Re-review the brief and use a new corrected revision for changed
criteria. On failure, stop. Review checkpoint_draft and use save_checkpoint
once if permitted. Load it by name for the same job only. For changed work
start fresh, carrying only relevant constraints, verified results and open
items. A draft is unsaved and the evidence is client-reported. No new demo,
budget expansion, access, or delegation is authorized.
