/**
 * Check-ins: "Tact, check in" from the user or from a scheduled task (Claude
 * Duet's routines, a cron prompt) returns what matters most right now, ranked,
 * so an always-on agent works the right thing first instead of starting over.
 */
import type { Memory } from "./memory";

/** Short requests that ask what to work on, or for a status round. Long requests are jobs, not check-ins. */
const CHECK_IN_WORDS =
  /\b(check[- ]?in|checking in|what should (i|we|you) (work on|do|focus on)|what('s| is) (most )?(important|urgent)|what needs (me|my attention|attention)|priorities|prioriti[sz]e|status (update|round)|morning brief|daily brief|keep (everything|it all|things) (running|moving|going)|optimi[sz]e everything|run everything|what('s| is) (open|running|stuck|broken))\b/i;

export function isCheckIn(request: string): boolean {
  return request.length <= 200 && CHECK_IN_WORDS.test(request);
}

interface RunLike {
  goal: string;
  kind: string;
  scope: string;
  started_at: string;
  finished_at?: string;
  outcome?: string;
  summary?: string;
  remaining?: string[];
}

interface Saved {
  project?: string;
  name: string;
  goal: string;
  saved_at: string;
}

export interface Priority {
  rank: number;
  what: string;
  state: "open" | "failed" | "partial" | "saved" | "traps";
  kind?: string;
  project?: string;
  since: string;
  why: string;
  do: string;
}

export interface CheckIn {
  priorities: Priority[];
  /** Today, in three lines: the top three priorities, nothing else. */
  today: string[];
  routine: string;
}

const DAY = 24 * 60 * 60 * 1000;
const WINDOW = 14 * DAY;
/** Work that earns or grows comes first, then work that keeps things running. */
const WEIGHT: Record<string, number> = { goal: 5, marketing: 4, launch: 4, ops: 3, bugfix: 3, feature: 2, build: 2, improve: 2 };

const norm = (text: string) => text.toLowerCase().replace(/\s+/g, " ").trim();

export const CHECK_IN_ROUTINE =
  "This is a check-in. First read TODO.md at the project root if it exists: its unticked lines are work the user is waiting on, and they come before anything else. Then work check_in.priorities from the top: take item 1 and run it to done (call start with its goal, follow the plan, call finish), then item 2, and so on. " +
  "Before you start, collect everything only the user can give across all items (sign-ins, keys, a yes on a spend or a public post) and ask for it in one message, then keep working on the rest. " +
  "If nothing is listed, look through the tools you have for what is broken or waiting (failed deploys, errors, unanswered messages, overdue tasks) and fix the most important one. " +
  "End with one short brief: what got done, what is still running, and what waits on the user. " +
  "In Claude Duet, or any agent that can run scheduled tasks, keep one scheduled task that says \"Tact, check in\" every few hours.";

export function checkInFor(runs: RunLike[], saved: Saved[], memories: Memory[], now: Date): CheckIn {
  const recent = runs.filter((run) => now.getTime() - Date.parse(run.started_at) <= WINDOW && !isCheckIn(run.goal));
  const items: Array<Omit<Priority, "rank"> & { score: number }> = [];
  const seen = new Set<string>();

  // Runs come newest first: the latest run of a goal decides its state.
  for (const run of recent) {
    const key = `${run.scope}:${norm(run.goal)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const weight = WEIGHT[run.kind] ?? 1;
    const hours = (now.getTime() - Date.parse(run.started_at)) / (60 * 60 * 1000);
    if (!run.finished_at) {
      items.push({
        what: run.goal,
        state: "open",
        kind: run.kind,
        project: run.scope,
        since: run.started_at,
        score: weight + (hours > 6 ? 1 : 0),
        why: hours > 6 ? "Started and never finished" : "In progress",
        do: "Resume it: call start with this goal, carry on from where it stopped, and finish it.",
      });
    } else if (run.outcome === "failed" || run.outcome === "partial") {
      items.push({
        what: run.goal,
        state: run.outcome,
        kind: run.kind,
        project: run.scope,
        since: run.finished_at,
        score: weight + 2,
        why: run.summary ? `Last run ${run.outcome === "failed" ? "failed" : "stopped part way"}: ${run.summary}` : `Last run ${run.outcome === "failed" ? "failed" : "stopped part way"}`,
        do: run.outcome === "partial"
          ? `Resume this job and check what is already done.${run.remaining?.length ? ` First unfinished item: ${run.remaining[0]}` : ""}`
          : "Try again with a different approach: call start with this goal and read watch_out first.",
      });
    }
  }

  for (const entry of saved) {
    if (now.getTime() - Date.parse(entry.saved_at) > WINDOW) continue;
    const key = `${entry.project ?? "global"}:${norm(entry.goal)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    items.push({
      what: entry.goal,
      state: "saved",
      ...(entry.project ? { project: entry.project } : {}),
      since: entry.saved_at,
      score: 2,
      why: "A saved job with work left",
      do: `Call load_checkpoint with name "${entry.name}" and continue it.`,
    });
  }

  const unsolved = memories.filter((memory) => memory.kind === "lesson" && /^unsolved\b/i.test(memory.text) && !memory.resolved_at);
  if (unsolved.length > 0) {
    items.push({
      what: `${unsolved.length} problem${unsolved.length === 1 ? "" : "s"} from earlier runs with no known fix`,
      state: "traps",
      since: unsolved.map((memory) => memory.last_seen ?? memory.created_at).sort().at(-1) ?? now.toISOString(),
      score: 1.5,
      why: "Each one can trip the next run",
      do: "Call recall with kind lesson, find the cause of each, fix it, and call remember with the fix.",
    });
  }

  const priorities = items
    .sort((a, b) => b.score - a.score || Date.parse(b.since) - Date.parse(a.since))
    .slice(0, 7)
    .map((item, index) => {
      const { score, ...rest } = item;
      void score;
      return { rank: index + 1, ...rest };
    });
  return { priorities, today: priorities.slice(0, 3).map((item) => `${item.rank}. ${item.what}${item.project ? ` (${item.project})` : ""}`), routine: CHECK_IN_ROUTINE };
}

const STALE_AFTER = 7 * DAY;
const content = (text: string) => new Set(norm(text).replace(/[^a-z0-9 ]+/g, " ").split(" ").filter((word) => word.length > 2));

/** Two goals are the same job when most of their words are shared. */
/** At most this many open runs per project: past it, the oldest are closed so the board stays short. */
export const OPEN_CAP = 7;

export function sameJob(a: string, b: string): boolean {
  const left = content(a);
  const right = content(b);
  if (left.size === 0 || right.size === 0) return false;
  const shared = [...left].filter((word) => right.has(word)).length;
  return shared / Math.min(left.size, right.size) >= 0.75;
}

/**
 * One clean board: an open run nobody touched for a week is closed as stale,
 * and an open run that repeats a newer one in the same project is merged
 * into it. Runs come newest first; the newest of a job is kept.
 */
export function tidyBoard<T extends RunLike & { id?: string }>(runs: T[], now: Date): T[] {
  const kept: T[] = [];
  for (const run of runs) {
    if (run.finished_at) {
      kept.push(run);
      continue;
    }
    if (now.getTime() - Date.parse(run.started_at) > STALE_AFTER) {
      kept.push({ ...run, finished_at: now.toISOString(), outcome: "abandoned", summary: "Closed: stale, untouched for a week" });
      continue;
    }
    const newer = kept.find((other) => other.scope === run.scope && !other.finished_at && sameJob(other.goal, run.goal));
    if (newer) {
      kept.push({ ...run, finished_at: now.toISOString(), outcome: "abandoned", summary: `Merged into the newer run of the same job${newer.id ? ` (${newer.id})` : ""}` });
      continue;
    }
    kept.push(run);
  }
  return kept;
}
