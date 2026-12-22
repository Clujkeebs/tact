import { ReadProposal, preflight } from "./step-review";
import { z } from "zod";
import type { Store } from "../store/types";
import { cleanText, scopeSchema } from "./memory";

/**
 * Context management for long agent sessions.
 *
 * Agents lose the thread when their context window fills up and is compacted,
 * or when a new session starts. Two tools fix that:
 *
 * - Checkpoints: the agent saves a compact, structured state of the job (goal,
 *   what is done, decisions, what is next, the mission token) and loads it
 *   back as a ready-to-follow resume prompt.
 * - A context budget: given what is in the window, it says how full it is and
 *   exactly what to drop, summarise or checkpoint first.
 *
 * Checkpoints are private to the account, live in the store's key/value cache
 * for 30 days, and are removed when the account is deleted.
 */

const TTL_SECONDS = 60 * 60 * 24 * 30;
export const MAX_CHECKPOINTS = 20;
// Checkpoint text comes from an agent and is stored as JSON: one unpaired
// surrogate or control character would make Postgres refuse the whole document.
const line = z.string().overwrite(cleanText).min(1).max(300);
/** Notes may run over several lines, so line breaks and tabs stay; everything else unprintable goes. */
const cleanBlock = (value: string) =>
  value
    .replace(/\r\n?/g, "\n")
    // Any control character except a line break or a tab, and every format, separator or unpaired surrogate character.
    .replace(/[^\P{Cc}\n\t]|[\p{Cf}\p{Zl}\p{Zp}\p{Cs}]/gu, " ")
    .replace(/[^\S\n]+/g, " ")
    .replace(/ ?\n ?/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
const list = (max: number, what: string) => z.array(line).max(max).default([]).describe(what);

export const SaveCheckpointInput = z.object({
  project: scopeSchema.removeDefault().optional().describe("Use the same project as start so this job appears when work resumes there."),
  name: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9][a-z0-9-_]{0,39}$/, "Use letters, numbers, - and _ (max 40).")
    .default("default")
    .describe("A short name for this job, e.g. 'pricing-page'. Saving again under the same name replaces it"),
  goal: z.string().overwrite(cleanText).min(3).max(300).describe("The job in one sentence"),
  done: list(20, "What is finished, one line each, with evidence where you have it"),
  decisions: list(20, "Decisions made and why, so they are not reopened"),
  next: list(10, "What to do next, in order, most important first"),
  files: list(30, "Paths or URLs that matter, one per line, with a few words on why"),
  open_questions: list(10, "Things only the user can answer"),
  mission: z.string().overwrite(cleanText).max(2000).optional().describe("The current mission token from start_mission or next_step, if a mission is running"),
  notes: z.string().overwrite(cleanBlock).max(1500).optional().describe("Anything else you would need after losing your context"),
});
export type SaveCheckpointInput = z.input<typeof SaveCheckpointInput>;
type Checkpoint = z.infer<typeof SaveCheckpointInput> & { saved_at: string };

export const LoadCheckpointInput = z.object({
  name: z.string().trim().toLowerCase().max(40).optional().describe("The checkpoint to load. Leave out for the most recent one"),
  forget: z.boolean().default(false).describe("Delete the checkpoint after returning it (the job is finished)"),
});
export type LoadCheckpointInput = z.input<typeof LoadCheckpointInput>;

interface IndexEntry {
  project?: string;
  name: string;
  goal: string;
  saved_at: string;
}

const key = (userId: string, name: string) => `ctx:v1:${userId}:${name}`;
const indexKey = (userId: string) => `ctx:v1:${userId}:__index`;

async function readIndex(store: Store, userId: string): Promise<IndexEntry[]> {
  const entry = await store.cacheGet(indexKey(userId));
  return Array.isArray(entry?.output) ? (entry.output as IndexEntry[]) : [];
}

async function writeIndex(store: Store, userId: string, index: IndexEntry[]) {
  await store.cacheSet({ key: indexKey(userId), tool: "context", output: index, ttlSeconds: TTL_SECONDS });
}

function section(title: string, items: string[]): string {
  return items.length > 0 ? `${title}:\n${items.map((item) => `- ${item}`).join("\n")}\n` : "";
}

/** The checkpoint as instructions an agent can follow with no other context. */
export function resumePrompt(checkpoint: Checkpoint): string {
  return [
    `You are resuming a job. Goal: ${checkpoint.goal}`,
    checkpoint.project ? `Project: ${checkpoint.project}` : "",
    section("Already done (do not redo)", checkpoint.done),
    section("Decisions already made (do not reopen)", checkpoint.decisions),
    section("Do next, in order", checkpoint.next),
    section("Files and links that matter", checkpoint.files),
    section("Waiting on the user", checkpoint.open_questions),
    checkpoint.notes ? `Notes: ${checkpoint.notes}\n` : "",
    checkpoint.mission
      ? `A mission is running. Continue it: do the current step, then call next_step with mission="${checkpoint.mission}".`
      : "Start with the first item under Do next. For a multi-step job, call start_mission with the goal.",
    "Save a new checkpoint with save_checkpoint after each milestone.",
  ]
    .filter(Boolean)
    .join("\n");
}

export async function saveCheckpoint(store: Store, userId: string, rawInput: SaveCheckpointInput, now = new Date()) {
  const input = SaveCheckpointInput.parse(rawInput);
  const checkpoint: Checkpoint = { ...input, saved_at: now.toISOString() };
  await store.cacheSet({ key: key(userId, input.name), tool: "context", output: checkpoint, ttlSeconds: TTL_SECONDS });

  const index = (await readIndex(store, userId)).filter((entry) => entry.name !== input.name);
  index.unshift({ ...(input.project ? { project: input.project } : {}), name: input.name, goal: input.goal, saved_at: checkpoint.saved_at });
  const dropped = index.splice(MAX_CHECKPOINTS);
  for (const entry of dropped) {
    await store.cacheSet({ key: key(userId, entry.name), tool: "context", output: null, ttlSeconds: 1 });
  }
  await writeIndex(store, userId, index);

  const prompt = resumePrompt(checkpoint);
  return {
    saved: true,
    name: input.name,
    saved_at: checkpoint.saved_at,
    expires_in_days: 30,
    approx_tokens: estimateTokens(prompt.length),
    next: `State is safe. After a context compaction or in a new session, call load_checkpoint with name "${input.name}" and follow resume_prompt.`,
  };
}

// Scoped projections must never fall back to the latest entry or enumerate the index.
export async function readNamedCheckpoint(store: Store, userId: string, name: string): Promise<unknown> {
  return (await store.cacheGet(key(userId, name)))?.output;
}

function isStudioReceipt(entry: { name: string; project?: string }) {
  return /^resume-[a-f0-9]{32}$/.test(entry.name) && /^[a-f0-9-]{36}\/v[1-9]\d*$/.test(entry.project ?? "");
}

export async function loadCheckpoint(store: Store, userId: string, rawInput: LoadCheckpointInput = {}) {
  const input = LoadCheckpointInput.parse(rawInput);
  const index = await readIndex(store, userId);
  const name = input.name || index[0]?.name;
  const entry = name ? await store.cacheGet(key(userId, name)) : null;
  const checkpoint = entry?.output && typeof entry.output === "object" ? (entry.output as Checkpoint) : null;
  if (!checkpoint) {
    return {
      found: false,
      available: index,
      next:
        index.length > 0
          ? "No checkpoint with that name. Load one of the available names."
          : "No checkpoints yet. Call save_checkpoint after your next milestone.",
    };
  }
  if (input.forget && !input.name && isStudioReceipt(checkpoint)) {
    return { found: true, forgotten: false, available: [], next: "Provide the exact handoff name to remove it." };
  }
  if (input.forget) {
    await store.cacheSet({ key: key(userId, checkpoint.name), tool: "context", output: null, ttlSeconds: 1 });
    await writeIndex(store, userId, index.filter((item) => item.name !== checkpoint.name));
  }
  // A handoff is reported evidence, never a ready-to-run resume prompt.
  if (isStudioReceipt(checkpoint)) return {
    found: true, forgotten: input.forget, available: [],
    next: input.forget ? "Handoff removed." : "Use get_project with the original handoff receipt and current approved brief.",
  };
  return {
    found: true,
    forgotten: input.forget,
    checkpoint,
    resume_prompt: resumePrompt(checkpoint),
    available: index.filter((item) => item.name !== checkpoint.name),
  };
}

/** The account's saved jobs, newest first. */
export async function listCheckpoints(store: Store, userId: string): Promise<IndexEntry[]> {
  return readIndex(store, userId);
}

/** Remove every checkpoint for an account (called on account deletion). */
export async function clearCheckpoints(store: Store, userId: string): Promise<number> {
  const index = await readIndex(store, userId);
  for (const entry of index) {
    await store.cacheSet({ key: key(userId, entry.name), tool: "context", output: null, ttlSeconds: 1 });
  }
  await writeIndex(store, userId, []);
  return index.length;
}

// ---------------------------------------------------------------- budget

/** A rough, model-agnostic estimate: about four characters per token. */
export function estimateTokens(chars: number): number {
  return Math.ceil(chars / 4);
}

const ITEM_KINDS = ["instructions", "conversation", "file", "tool_output", "search_result", "log", "other"] as const;

export const ContextBudgetInput = z.object({
  reference_read: ReadProposal.optional().describe("Optional cumulative reference counts and upper bound in bytes for one proposed read. No content or logs."),
  window_tokens: z.number().int().min(1000).max(2_000_000).default(200_000).describe("Your model's context window in tokens"),
  items: z
    .array(
      z.object({
        label: z.string().trim().min(1).max(120).describe("What it is, e.g. 'src/app/page.tsx' or 'test run output'"),
        kind: z.enum(ITEM_KINDS).default("other"),
        tokens: z.number().int().min(0).max(2_000_000).optional().describe("Size in tokens, if you know it"),
        chars: z.number().int().min(0).max(8_000_000).optional().describe("Size in characters, if you do not know tokens"),
        still_needed: z.boolean().default(true).describe("False if the job no longer depends on it"),
      }),
    )
    .min(1)
    .max(60)
    .describe("What is in your context now, largest things first if you cannot list all"),
  reserve_tokens: z.number().int().min(0).max(500_000).default(20_000).describe("Room to keep free for your own output and the next tool results"),
});
export type ContextBudgetInput = z.input<typeof ContextBudgetInput>;

/** How much of an item survives when it is condensed instead of kept whole. */
const KEEP_RATIO: Record<(typeof ITEM_KINDS)[number], number> = {
  instructions: 1,
  conversation: 0.25,
  file: 0.2,
  tool_output: 0.1,
  search_result: 0.15,
  log: 0.05,
  other: 0.3,
};

const HOW: Record<(typeof ITEM_KINDS)[number], string> = {
  instructions: "Keep as is.",
  conversation: "Replace with a save_checkpoint (goal, done, decisions, next).",
  file: "Keep only the functions you are editing and note the path; re-read the rest when needed.",
  tool_output: "Keep the result line and any error; drop the rest.",
  search_result: "Keep the URL and the one fact you used.",
  log: "Keep the failing lines and the final status.",
  other: "Summarise in two or three lines.",
};

export function contextBudget(rawInput: ContextBudgetInput) {
  const input = ContextBudgetInput.parse(rawInput);
  const unknown = input.items.filter(item => item.tokens == null && item.chars == null).length;
  const reported = input.items.filter(item => item.tokens != null);
  const items = input.items.filter(item => item.tokens != null || item.chars != null).map((item) => ({
    ...item,
    tokens: item.tokens ?? estimateTokens(item.chars ?? 0),
  }));
  const used = items.reduce((sum, item) => sum + item.tokens, 0);
  const reportedTokens = reported.reduce((sum, item) => sum + item.tokens!, 0);
  const usable = Math.max(1, input.window_tokens - input.reserve_tokens);
  const percent = Math.round((used / usable) * 100);
  const status = percent >= 85 ? "compact_now" : percent >= 60 ? "watch" : "ok";

  const actions = items
    .map((item) => {
      const drop = !item.still_needed && item.kind !== "instructions";
      const saves = drop ? item.tokens : Math.round(item.tokens * (1 - KEEP_RATIO[item.kind]));
      return {
        label: item.label,
        kind: item.kind,
        tokens: item.tokens,
        action: drop ? ("drop" as const) : saves > 0 ? ("condense" as const) : ("keep" as const),
        saves_tokens: saves,
        how: drop ? "No longer needed: leave it out of your next summary." : HOW[item.kind],
      };
    })
    .filter((entry) => entry.action !== "keep")
    .sort((a, b) => (a.action === b.action ? b.saves_tokens - a.saves_tokens : a.action === "drop" ? -1 : 1));

  // Recommend only as much as it takes to get back under half the window.
  const target = Math.round(usable * 0.5);
  let remaining = used;
  const plan = [];
  for (const entry of actions) {
    if (status === "ok" && entry.action !== "drop") break;
    if (remaining <= target && entry.action !== "drop") break;
    plan.push(entry);
    remaining -= entry.saves_tokens;
  }

  const decision = !input.reference_read ? undefined : unknown ? "stop_unknown"
    : status === "compact_now" || input.reserve_tokens >= input.window_tokens ? "stop_compact"
    : preflight(input.reference_read);
  return {
    ...(decision ? { reference_read: {
      decision,
      authorized: false, note: "Caller counts only. Stop on unknown or excess. Use only already permitted scoped reads and enforce the byte cap at the source.",
    } } : {}),
    status: unknown && status === "ok" ? "unknown" : status,
    reported_tokens: reported.length ? reportedTokens : null,
    estimated_tokens: items.length > reported.length ? used - reportedTokens : null,
    unknown_items: unknown,
    used_tokens: used,
    usable_tokens: usable,
    percent_used: percent,
    after_plan_tokens: remaining,
    plan,
    next: decision && decision !== "within_reported_limit"
      ? "Stop before reading. Check missing counts, narrow the step or compact. Re-review any increase."
      : status === "compact_now"
        ? "Call save_checkpoint now, before anything else. Then apply the plan top to bottom."
        : status === "watch"
          ? "Call save_checkpoint at your next milestone and apply the drop items now."
          : unknown ? "Supply missing token counts or character lengths before assuming space is available."
          : "Plenty of room. Save a checkpoint at each milestone so a compaction never costs you the thread.",
    note: "Context only, not billed spend. Totals combine host counts and estimates (~4 chars/token), excluding unknown items. Preserve permissions, constraints, decisions and unresolved work.",
  };
}
