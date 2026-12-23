// Local selections only. No automation or notification is created here.
type Action = "confirm scope" | "restore access" | "approve draft";
type Blocker = {
  action: Action;
  deadline: number;
  ownerOnly: boolean;
  confirmedOutstanding: boolean;
  disposition?: "ack" | "dismiss";
  snoozeUntil?: number;
};

export function ownerFooter(items: readonly Blocker[], now: number, quiet: boolean) {
  if (quiet) return;
  const due = items.filter(item => item.ownerOnly && item.confirmedOutstanding && Number.isFinite(item.deadline))
    .sort((a, b) => a.deadline - b.deadline);
  const seen = new Set<Action>();
  for (const item of due) {
    if (seen.has(item.action)) continue;
    seen.add(item.action);
    const duplicates = due.filter(candidate => candidate.action === item.action);
    if (duplicates.some(candidate => candidate.disposition || (candidate.snoozeUntil ?? 0) > now)) continue;
    return item.action;
  }
}

type Check = { lastRun?: number; failed?: boolean; observedResult?: boolean };
type Proposal = {
  intervalMs: number;
  end: number;
  maxRuns: number;
  budgetCents: number;
  costPerRunCents: number;
  authorized: boolean;
};

export function coverage(checks: readonly Check[], plan: Proposal, now: number) {
  const findings = new Set<string>();
  if (!checks.length) findings.add("missing");
  if (checks.length > 1) findings.add("duplicate");
  for (const check of checks) {
    if (check.failed) findings.add("failing");
    if (!check.observedResult || !Number.isFinite(check.lastRun) || (check.lastRun ?? 0) > now) findings.add("no evidence");
    if (check.lastRun !== undefined && now - check.lastRun > plan.intervalMs) findings.add("stale");
  }
  if (!plan.authorized) findings.add("owner access required");
  if (now >= plan.end) findings.add("ended");
  const valid = [now, plan.end, plan.intervalMs, plan.maxRuns, plan.costPerRunCents, plan.budgetCents]
    .every(n => Number.isSafeInteger(n) && n >= 0) && plan.intervalMs > 0;
  if (!valid) findings.add("invalid limits");
  // Proposed first run now, end exclusive. Never create or change a schedule.
  const runs = valid ? Math.max(0, Math.ceil((plan.end - now) / plan.intervalMs)) : 0;
  if (runs > plan.maxRuns || runs * plan.costPerRunCents > plan.budgetCents) findings.add("over limit");
  return { runs, findings: [...findings] };
}

// One queue per private task. A caller can retain the returned action codes
// and timestamps across turns. Revalidate outstanding work on every read.
export function ownerQueue() {
  const state = new Map<Action, Pick<Blocker, "disposition" | "snoozeUntil">>();
  return {
    set(action: Action, choice: "ack" | "dismiss" | "undo" | number) {
      if (choice === "undo") state.delete(action);
      else if (typeof choice === "number") {
        if (Number.isSafeInteger(choice)) state.set(action, { snoozeUntil: choice });
      } else state.set(action, { disposition: choice });
    },
    clear() { state.clear(); },
    footer(items: readonly Blocker[], now: number, quiet: boolean) {
      for (const action of state.keys()) {
        if (!items.some(i => i.action === action && i.confirmedOutstanding && i.ownerOnly)) state.delete(action);
      }
      return ownerFooter(items.map(item => ({ ...item, ...state.get(item.action) })), now, quiet);
    },
  };
}
