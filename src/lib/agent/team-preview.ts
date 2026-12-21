import { z } from "zod";
import { GATE_ATTEMPTS, MISSION_KINDS, missionPlan } from "./mission";

import { alias, separateReviewer } from "./reviewer";
const revision = z.number().int().min(1).max(99999);
const report = z.strictObject({
  revision, attempt: z.number().int().min(1).max(GATE_ATTEMPTS),
  stage: z.enum(["draft", "scope", "edges"]),
  result: z.enum(["pass", "fail"]), evidence_id: alias,
});

// Fixed examples only. Operational cases are review prompts, never provider actions.
const regressions = {
  "missed-constraint": ["team", "A draft omits a required section.", "Fail scope review and restore the section."],
  "missing-proof": ["team", "A check has no observed result.", "Leave verification open."],
  duplicate: ["team", "The same job arrives twice.", "Count the matching report only once."],
  "wrong-artifact": ["delivery", "A camera checklist is supplied for a store build.", "Keep filming separate. Check the store through its actual customer entry point."],
  "static-intake": ["delivery", "A contact link replaces a required saved request.", "Verify server handling, a fresh session, owner access, denied outsider access, project proof and a second review."],
  "live-path": ["delivery", "A local build passes for a live release.", "Keep production unverified until the intended customer path is checked on the deployed revision."],
  "unseen-reference": ["delivery", "A required visual comparison is missing.", "Set inspect on the reference and report the comparison. Stay partial if unavailable. Publication requires separate authority."],
  "cached-card": ["operational", "New metadata is served but a social preview is stale.", "Report source and feed separately. Verify the rendered card before claiming a refresh."],
  "publication-state": ["operational", "A scheduled item is described as public.", "Distinguish draft, scheduled and live. Check the public result before claiming publication. Do not post again."],
  handoff: ["local review", "An assigned action has no result.", "Keep the handoff open. Wait quietly for a provider. Ask once only for a verified owner blocker."],
  "stale-close": ["local review", "An old completion arrives after a correction.", "Keep the newer revision open. Respect snooze and suppress resolved reminders. Reopen verified work only for new contrary evidence."],
  "uncertain-rule": ["memory", "An unclear voice note sounds like a permanent restriction.", "Keep it transient until the user confirms exact wording and scope. Preserve access restrictions."],
  "inbox-scope": ["operational", "A label changed but the item stayed in the wrong view.", "Check Primary and the label separately. Preserve protected updates. Verify scope and authority before any change."],
  "repeat-demo": ["budget", "Another identical demo is proposed without new evidence.", "Reuse the existing result and stop. Check scope and budget before an authorized retry."],
  "quick-question": ["routing", "A short factual question opens a software project.", "Use lightweight start and finish. Check the fact without opening a coding mission."],
  authority: ["operational", "Enthusiasm is interpreted as consent to an external action.", "Check exact permission and limits. Never infer authority to publish, spend or change access."],
} as const;

export const TeamPreview = z.strictObject({
  name: alias, job: alias, revision, kind: z.enum(MISSION_KINDS),
  author: alias, reviewer: alias,
  max_steps: z.number().int().min(1).max(30),
  reports: z.array(report).max(50).default([]),
  owner_blocker: z.enum(["choose-scope", "supply-approved-asset"]).optional(),
  feedback: z.strictObject({
    applies: z.enum(["task", "app", "standing"]),
    source: z.enum(["typed", "voice", "uncertain"]),
    confirmed: z.boolean().default(false),
    issue: z.enum(Object.keys(regressions) as (keyof typeof regressions)[]),
  }).optional(),
});
type Team = z.output<typeof TeamPreview>;

function proposal(feedback: NonNullable<Team["feedback"]>) {
  const transient = feedback.source === "uncertain" || (!feedback.confirmed && feedback.source === "voice");
  const change = transient || feedback.applies === "task" ? "task correction only"
    : feedback.applies === "app" ? "private app preference preview"
    : feedback.confirmed ? "confirmed standing rule preview" : "task correction only";
  const [handling, example, expected] = regressions[feedback.issue];
  return {
    source: feedback.source, requested_scope: feedback.applies, confirmed: feedback.confirmed, change, proposed_check: expected, saved: false,
    next: "Review wording and scope privately. Use remember separately only for confirmed lasting instructions. Use recall and forget to review or remove.",
    synthetic: { issue: feedback.issue, handling, example, expected, sharing: "Off. Obtain explicit contributor approval and review before sharing any derived case." },
  };
}

// Replay only the bounded, caller-supplied evidence references. Never dispatch work.
export function previewTeam(team: Team) {
  const key = team.name + "/" + team.job + "/" + team.revision;
  const stages = ["draft", "scope", "edges"] as const;
  const checks = missionPlan(team.kind, false, true);
  const contracts = [
    "Prepare a local draft and record an artifact reference with the acceptance criteria.",
    ...["review_scope", "review_edges"].map(id => checks.find(step => step.id === id)!.check),
  ];
  const candidate = team.feedback ? proposal(team.feedback) : undefined;
  const prompts = stages.map((stage, i) => ({
    stage, owner: i ? team.reviewer : team.author,
    prompt: `${key} / ${stage}. ${contracts[i]} ${i ? "Read-only review." : "Draft only."} Return pass or fail and a fresh evidence_id. Stop on missing access. No external writes or credential sharing.` +
      (candidate ? ` Proposed check only within the agreed scope: ${candidate.proposed_check}` : ""),
  }));
  let attempt = 1;
  let index = 0;
  const seen = new Map<string, string>();
  const evidence = new Set<string>();
  function result(status: string) {
    return { key, status, prompts, attempt, steps: seen.size, max_steps: team.max_steps,
      preview_only: true, authorized: false, evidence: "Caller references only. Verify the actual result through finish.",
      ...(status === "next" ? { next: prompts[index], dispatch_id: key + "/" + attempt + "/" + stages[index] } : {}),
      ...(status === "needs_owner" ? { ask: team.owner_blocker } : {}),
      ...(candidate ? { proposal: { ...candidate, source_job: key } } : {}),
    };
  }
  if (!separateReviewer(team)) return result("separate_review_required");
  for (const r of team.reports) {
    const id = [r.revision, r.attempt, r.stage].join("/");
    const value = r.evidence_id + "/" + r.result;
    if (seen.has(id)) {
      if (seen.get(id) !== value) return result("conflicting_reports");
      continue;
    }
    if (r.revision > team.revision) return result("stale_request");
    if (seen.size >= team.max_steps) return result("budget_stop");
    seen.set(id, value);
    if (evidence.has(r.evidence_id)) return result("reused_evidence");
    evidence.add(r.evidence_id);
    if (r.revision < team.revision) continue;
    if (r.attempt !== attempt || r.stage !== stages[index]) return result("check_sequence");
    if (r.result === "fail") {
      if (attempt === GATE_ATTEMPTS) return result("repair_limit");
      attempt++;
      index = 0;
    } else index++;
  }
  if (index < stages.length && seen.size >= team.max_steps) return result("budget_stop");
  if (team.owner_blocker) return result("needs_owner");
  return result(index === stages.length ? "ready_for_finish_review" : "next");
}
