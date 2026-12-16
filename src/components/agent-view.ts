import type { Inventory, SetupType } from "@/lib/agent/inventory";
import { cleanText, isTrap, type Memory, type MemoryKind } from "@/lib/agent/memory";
import type { RunEntry, RunOutcome } from "@/lib/agent/run";
import type { UserSkill } from "@/lib/agent/user-skills";

/**
 * What the dashboard's "Your agent" section shows, worked out from the
 * account's own records. Pure functions over data the page already loaded:
 * nothing here reads the store. Strings that came from the user or their agent
 * were cleaned and cut when they were written, and React renders them as text.
 * Memory text is cleaned again here, for entries written before that.
 */

/** How many rows a list shows before it says how many are left. */
export const AGENT_LIST_CAP = 8;

/** "1 run", "2 runs", "1,200 calls". */
export function countOf(count: number, singular: string, plural = `${singular}s`): string {
  return `${count.toLocaleString("en-US")} ${count === 1 ? singular : plural}`;
}

/** The first `cap` entries and how many were left out. */
export function capped<T>(list: T[], cap = AGENT_LIST_CAP): { items: T[]; more: number } {
  const limit = Math.max(0, cap);
  return { items: list.slice(0, limit), more: Math.max(0, list.length - limit) };
}

const time = (value: string | undefined) => {
  const parsed = value ? Date.parse(value) : Number.NaN;
  return Number.isFinite(parsed) ? parsed : 0;
};

// ---------------------------------------------------------------- setup

export interface SetupRow {
  /** The client as the agent named itself, e.g. "claude-code". */
  client: string;
  model?: string;
  synced_at: string;
  servers: number;
  skills: number;
  plugins: number;
  connectors: number;
}

/** One row per client that synced a setup, the most recently synced first. */
export function setupRows(inventory: Inventory): SetupRow[] {
  return Object.values(inventory.clients ?? {})
    .map((setup) => {
      const items = Array.isArray(setup.items) ? setup.items : [];
      const of = (type: SetupType) => items.filter((item) => item.type === type).length;
      return {
        client: setup.client,
        ...(setup.model ? { model: setup.model } : {}),
        synced_at: setup.synced_at,
        servers: of("mcp_server"),
        skills: of("skill"),
        plugins: of("plugin"),
        connectors: of("connector"),
      };
    })
    .sort((a, b) => time(b.synced_at) - time(a.synced_at) || a.client.localeCompare(b.client));
}

/** "9 servers, 12 skills, 1 plugin, 0 connectors". A zero is information: nothing of that type was listed. */
export function setupCounts(row: Pick<SetupRow, "servers" | "skills" | "plugins" | "connectors">): string {
  return [
    countOf(row.servers, "server"),
    countOf(row.skills, "skill"),
    countOf(row.plugins, "plugin"),
    countOf(row.connectors, "connector"),
  ].join(", ");
}

// ---------------------------------------------------------------- runs

export type Tone = "good" | "warn" | "bad" | "quiet";

export interface OutcomeView {
  label: string;
  tone: Tone;
}

const OUTCOMES: Record<RunOutcome, OutcomeView> = {
  done: { label: "Done", tone: "good" },
  partial: { label: "Partly done", tone: "warn" },
  failed: { label: "Failed", tone: "bad" },
  abandoned: { label: "Dropped", tone: "quiet" },
};

/** A run that started and has not reported back. It may still be going, or the agent never called finish. */
export const RUN_OPEN: OutcomeView = { label: "No finish yet", tone: "quiet" };

/**
 * How a run ended, in a word or two. Only a finished run has an outcome to
 * show. The log is stored JSON, so an outcome this code does not know is shown
 * as finished and nothing more.
 */
export function runOutcome(run: Pick<RunEntry, "finished_at" | "outcome">): OutcomeView {
  if (!run.finished_at || !run.outcome) return RUN_OPEN;
  const known: OutcomeView | undefined = OUTCOMES[run.outcome];
  return known ?? { label: "Finished", tone: "quiet" };
}

/**
 * The finished runs in a line: "10 finished runs: 8 done, 1 partly done, 1 failed".
 * Takes what `runRecord` returns; whatever is not done, partial or failed was dropped.
 */
/**
 * Tokens Tact kept out of the agent's context: for each start, what sending
 * every matching skill and memory in full would have cost, minus what was sent.
 * Counted only from runs that recorded it; nothing is estimated for older runs.
 */
export function tokensSavedLine(runs: { tokens?: { sent: number; saved: number } }[]): string {
  const counted = runs.filter((run) => run.tokens);
  if (counted.length === 0) return "";
  const saved = counted.reduce((sum, run) => sum + (run.tokens?.saved ?? 0), 0);
  const average = Math.round(saved / counted.length);
  return `${saved.toLocaleString("en-US")} tokens saved across ${counted.length} ${counted.length === 1 ? "start" : "starts"} (${average.toLocaleString("en-US")} a start on average)`;
}

export function runRecordLine(record: { runs: number; done: number; partial: number; failed: number }): string {
  if (record.runs <= 0) return "No finished runs yet";
  const dropped = Math.max(0, record.runs - record.done - record.partial - record.failed);
  const parts = [
    record.done > 0 ? `${record.done.toLocaleString("en-US")} done` : "",
    record.partial > 0 ? `${record.partial.toLocaleString("en-US")} partly done` : "",
    record.failed > 0 ? `${record.failed.toLocaleString("en-US")} failed` : "",
    dropped > 0 ? `${dropped.toLocaleString("en-US")} dropped` : "",
  ].filter(Boolean);
  return `${countOf(record.runs, "finished run")}: ${parts.join(", ")}`;
}

// ---------------------------------------------------------------- what it has learned

export type LearnedKind = "trap" | "lesson" | "preference";

export interface LearnedItem {
  id: string;
  kind: LearnedKind;
  text: string;
  /** "global", or the project the memory belongs to. */
  scope: string;
  /** How many times the lesson has come up. 1 for anything that is not a trap. */
  seen: number;
  /** When it was last seen, or written if it has not come back. */
  at: string;
}

const LEARNED_LABELS: Record<LearnedKind, string> = { trap: "Trap", lesson: "Lesson", preference: "Preference" };

export const learnedLabel = (kind: LearnedKind): string => LEARNED_LABELS[kind];

const lastTouched = (memory: Memory) => memory.last_seen ?? memory.created_at;
const newestFirst = (a: Memory, b: Memory) => time(lastTouched(b)) - time(lastTouched(a));

/**
 * What to show under "What it has learned": known traps first (a lesson that
 * has come up twice or more), then lessons and preferences together, each
 * group newest first, cut at `cap` with a count of the rest. Rules, stack
 * notes and the other things the user stated are not learned, so they are not
 * listed here; `alsoKept` counts them.
 */
export function learned(memories: Memory[], cap = AGENT_LIST_CAP): { items: LearnedItem[]; more: number } {
  const traps = memories.filter(isTrap).sort(newestFirst);
  const rest = memories
    .filter((memory) => !isTrap(memory) && (memory.kind === "lesson" || memory.kind === "preference"))
    .sort(newestFirst);
  const all: LearnedItem[] = [...traps, ...rest].map((memory) => ({
    id: memory.id,
    kind: isTrap(memory) ? "trap" : memory.kind === "preference" ? "preference" : "lesson",
    // Memories written before remember cleaned its text can still hold control and direction characters.
    // Cleaned here the same way start cleans them before an agent reads them.
    text: cleanText(memory.text),
    scope: memory.scope,
    seen: Math.max(1, memory.seen ?? 1),
    at: lastTouched(memory),
  }));
  return capped(all, cap);
}

const KEPT_NOUNS: Partial<Record<MemoryKind, [singular: string, plural: string]>> = {
  rule: ["rule", "rules"],
  permission: ["permission", "permissions"],
  stack: ["stack note", "stack notes"],
  brand: ["brand fact", "brand facts"],
  design: ["design system", "design systems"],
  fact: ["fact", "facts"],
};

/**
 * The memories "What it has learned" leaves out, counted by kind in a fixed
 * order: "3 rules, 1 permission, 2 stack notes". Empty when there are none.
 */
export function alsoKept(memories: Memory[]): string {
  return (Object.keys(KEPT_NOUNS) as MemoryKind[])
    .map((kind) => {
      const count = memories.filter((memory) => memory.kind === kind).length;
      const nouns = KEPT_NOUNS[kind];
      return count > 0 && nouns ? countOf(count, nouns[0], nouns[1]) : "";
    })
    .filter(Boolean)
    .join(", ");
}

// ---------------------------------------------------------------- saved skills

/** The skills that have been used the most first, then the most recently changed. */
export function skillsByUse(skills: UserSkill[]): UserSkill[] {
  return [...skills].sort((a, b) => b.uses - a.uses || time(b.updated_at) - time(a.updated_at));
}

/** How often a saved skill was used on a finished run, and how often that run was verified. */
export function skillUse(skill: Pick<UserSkill, "uses" | "wins">): string {
  const uses = Math.max(0, Math.floor(skill.uses || 0));
  if (uses === 0) return "Not used yet";
  const wins = Math.min(uses, Math.max(0, Math.floor(skill.wins || 0)));
  return `Used ${countOf(uses, "time")}, worked ${wins.toLocaleString("en-US")}`;
}
