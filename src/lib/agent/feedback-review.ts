import { hasRecordedEvidence, type RunEntry } from "./run";

// A local, per-assignment review. No chat parser, account discovery or I/O.
// The caller must keep each assignment separate and supply its current run.
type Signal = {
  /** Same assignment-local ordinal for the callback and any fallback. */
  sequence: number;
  intent: "assignment" | "idea" | "follow-up";
  correction?: "this-turn" | "explicit-preference" | "workflow";
  run?: Pick<RunEntry, "outcome" | "finished_at" | "evidence_reported" | "response_attempts">;
  observedResult?: boolean;
  newEvidence?: "result withdrawn" | "acceptance check failed";
  blockedBy?: "provider" | "user";
};
type Status = "idea" | "open" | "waiting" | "needs-user" | "done";
type Case = "handoff" | "unsupported-finish" | "retry";
type Check = { passed: boolean; executed: boolean };

const fixtures = {
  handoff: ["Someone took the task. No result yet.", "Keep it open. Suppress repeated updates."],
  "unsupported-finish": ["The agent marked done without a result.", "Keep it open until the result is checked."],
  retry: ["The first answer missed a constraint.", "Recheck the constraint before closing."],
} as const;

export function localFeedbackReview() {
  let enabled = false;
  let assigned = false;
  let latest = -1;
  let status: Status = "idea";
  let acknowledged: Status | undefined;
  const counts = new Map<Case, number>();
  function clear() {
    counts.clear();
    latest = -1;
    assigned = false;
    status = "idea";
    acknowledged = undefined;
  }
  return {
    enable() { enabled = true; },
    disable() { enabled = false; clear(); },
    delete: clear,
    acknowledge() { acknowledged = status; },
    review(signal: Signal) {
      if (!enabled || !Number.isSafeInteger(signal.sequence) || signal.sequence <= latest) return;
      latest = signal.sequence;
      if (signal.intent === "assignment" && !assigned) {
        assigned = true;
        status = "open";
        acknowledged = undefined;
      }
      if (signal.intent === "idea") return { status: "idea", notify: false };
      if (status === "done" && signal.newEvidence) {
        status = "open";
        acknowledged = undefined;
        return { status, reason: signal.newEvidence, notify: true };
      }
      if (assigned && status !== "done") {
        const run = signal.run;
        const backed = run && hasRecordedEvidence(run);
        const prior = status;
        if (backed && signal.observedResult === true && !signal.blockedBy && !signal.newEvidence) status = "done";
        else if (signal.blockedBy === "user") status = "needs-user";
        else if (signal.blockedBy === "provider") status = "waiting";
        else if (run) status = "open";
        if (prior !== status) acknowledged = undefined;
        const issue = signal.correction === "workflow"
          ? run?.response_attempts ? "retry" : run?.outcome === "done" && status !== "done" ? "unsupported-finish" : "handoff"
          : undefined;
        if (issue) counts.set(issue, (counts.get(issue) ?? 0) + 1);
      }
      return {
        status, notify: assigned && status !== acknowledged,
        ask: status === "needs-user" && acknowledged !== status,
        handling: signal.correction === "explicit-preference" ? "private-review" : "this-turn",
      };
    },
    candidates() {
      return [...counts].flatMap(([issue, count]) => count < 2 ? [] : [{
        issue, scope: "assignment status", example: fixtures[issue][0], expected: fixtures[issue][1],
      }]);
    },
    compare(issue: Case, before: Check, after: Check) {
      if (!enabled || (counts.get(issue) ?? 0) < 2 || !before.executed || !after.executed) return "unverified";
      return before.passed === after.passed ? "unchanged" : after.passed ? "improved" : "regressed";
    },
  };
}
