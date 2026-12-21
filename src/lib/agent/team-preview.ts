import { z } from "zod";
import { GATE_ATTEMPTS, MISSION_KINDS, missionPlan } from "./mission";

const alias = z.string().regex(/^[a-z][a-z0-9_-]{1,31}$/);
const revision = z.number().int().min(1).max(99999);
const report = z.strictObject({
  revision, attempt: z.number().int().min(1).max(GATE_ATTEMPTS),
  stage: z.enum(["draft", "scope", "edges"]),
  result: z.enum(["pass", "fail"]), evidence_id: alias,
});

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
    issue: z.enum(["missed-constraint", "missing-proof", "duplicate"]),
  }).optional(),
});
type Team = z.output<typeof TeamPreview>;

const regressions = {
  "missed-constraint": ["A draft omits a required section.", "Fail scope review and restore the section."],
  "missing-proof": ["A check has no observed result.", "Leave verification open."],
  duplicate: ["The same job arrives twice.", "Count the matching report only once."],
};

function proposal(feedback: NonNullable<Team["feedback"]>) {
  const transient = feedback.source === "uncertain" || (!feedback.confirmed && feedback.source === "voice");
  const change = transient || feedback.applies === "task" ? "task correction only"
    : feedback.applies === "app" ? "private app preference preview"
    : feedback.confirmed ? "confirmed standing rule preview" : "task correction only";
  const [example, expected] = regressions[feedback.issue];
  return {
    source: feedback.source, requested_scope: feedback.applies, confirmed: feedback.confirmed, change, proposed_check: expected, saved: false,
    next: "Review wording and scope privately. Use remember separately only for confirmed lasting instructions. Use recall and forget to review or remove.",
    synthetic: { example, expected, sharing: "Off. Obtain explicit contributor approval and review before sharing any derived case." },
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
  const prompts = stages.map((stage, i) => ({
    stage, owner: i ? team.reviewer : team.author,
    prompt: `${key} / ${stage}. ${contracts[i]} ${i ? "Read-only review." : "Draft only."} Return pass or fail and a fresh evidence_id. Stop on missing access. No external writes or credential sharing.`,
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
      ...(team.feedback ? { proposal: { ...proposal(team.feedback), source_job: key } } : {}),
    };
  }
  if (team.author === team.reviewer) return result("separate_review_required");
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
