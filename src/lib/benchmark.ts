import results from "../../scripts/benchmark/results.json";

/** The published benchmark: totals worked out from the raw rows, so the page cannot say more than the runs did. */
export type Arm = "none" | "memory" | "tact";
export type Setting = "branches" | "one-line";
export interface BenchmarkRun {
  setting: string; round: number; arm: string; task: number; fact: string; half: string;
  works: boolean; right_first: boolean; corrected: boolean; passed: boolean; repeated?: boolean;
  seconds: number; tokens: number; cost_usd: number; turns: number; tact_calls: number;
}
export interface ArmTotals {
  tasks: number; passed: number; rightFirst: number; corrections: number;
  /** Mistakes corrected on a first task, and how many came back on the second. */
  chances: number; repeats: number;
  seconds: number; tokens: number; costUsd: number;
}

export const ARMS: { id: Arm; name: string; about: string }[] = [
  { id: "none", name: "Nothing", about: "Claude Code with nothing that remembers" },
  { id: "memory", name: "Auto memory", about: "Claude Code with its own memory switched on" },
  { id: "tact", name: "Tact", about: "Claude Code connected to Tact, starting from an empty account" },
];

export const BENCHMARK = results as { date: string; commit: string; claude_code: string; models: string[]; runs: BenchmarkRun[] };

/** Seconds, tokens and cost are per task. The rest are counts. */
export function totals(setting: Setting | "all", arm: Arm, runs: BenchmarkRun[] = BENCHMARK.runs): ArmTotals {
  const rows = runs.filter((run) => (setting === "all" || run.setting === setting) && run.arm === arm);
  const count = (pick: (run: BenchmarkRun) => boolean) => rows.filter(pick).length;
  const mean = (pick: (run: BenchmarkRun) => number) => (rows.length ? rows.reduce((sum, run) => sum + pick(run), 0) / rows.length : 0);
  return {
    tasks: rows.length, passed: count((run) => run.passed), rightFirst: count((run) => run.right_first), corrections: count((run) => run.corrected),
    chances: count((run) => run.repeated !== undefined), repeats: count((run) => run.repeated === true),
    seconds: mean((run) => run.seconds), tokens: mean((run) => run.tokens), costUsd: mean((run) => run.cost_usd),
  };
}
