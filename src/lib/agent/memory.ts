import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { Store } from "../store/types";
import type { Plan } from "../types";

/**
 * Memory: what makes any model work like *your* agent.
 *
 * A model starts every session knowing nothing about the person it works for.
 * Tact keeps a small, private, per-account memory the agent reads at the start
 * of a job and writes to as it learns:
 *
 * - rules, preferences, stack, brand facts and permissions the user stated;
 * - lessons: what went wrong before and what fixed it, so it is not repeated.
 *
 * On top of the memory sit two tools that use it: review_plan challenges a plan
 * before work starts (missing checks, risky actions, past mistakes), and
 * export_rules turns the memory into the rules file and permission settings a
 * coding agent reads on its own, so the lessons apply even without a tool call.
 *
 * Storage is one JSON document per account in the store's key/value cache with
 * a one-year TTL refreshed on every write. Removed on account deletion.
 */

const TTL_SECONDS = 60 * 60 * 24 * 365;
const key = (userId: string) => `mem:v1:${userId}`;

export const MEMORY_KINDS = ["rule", "preference", "stack", "brand", "permission", "lesson", "fact"] as const;
export type MemoryKind = (typeof MEMORY_KINDS)[number];

/** How many memories each plan keeps. */
export const MEMORY_LIMITS: Record<Plan, number> = { free: 25, pro: 300, builder: 1000 };

const scopeSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9][a-z0-9-_./]{0,59}$/, "Use letters, numbers, - _ . / (max 60).")
  .default("global");

export interface Memory {
  id: string;
  kind: MemoryKind;
  text: string;
  scope: string;
  source: "user" | "agent" | "mission";
  created_at: string;
}

export const RememberInput = z.object({
  kind: z
    .enum(MEMORY_KINDS)
    .describe(
      "rule: always/never instructions. preference: how they like things done. stack: tools, frameworks, hosting. brand: names, voice, colours, facts about the product. permission: what you may do without asking, or must ask first. lesson: a mistake and what fixed it. fact: anything else worth keeping",
    ),
  text: z.string().trim().min(4).max(400).describe("One self-contained sentence, e.g. 'Never use em dashes in copy' or 'Tests fail unless DATABASE_URL is unset: run with the local store'"),
  scope: scopeSchema.describe("'global' for everything this user does, or a project name such as 'tact' so it only applies there"),
  source: z.enum(["user", "agent"]).default("agent").describe("user: they told you. agent: you worked it out"),
});
export type RememberInput = z.input<typeof RememberInput>;

export const RecallInput = z.object({
  query: z.string().trim().max(200).default("").describe("What you are about to do. Leave empty for the full briefing"),
  kind: z.enum(MEMORY_KINDS).optional(),
  scope: z.string().trim().toLowerCase().max(60).optional().describe("A project name: returns that project's memories plus the global ones"),
  limit: z.number().int().min(1).max(50).default(15),
});
export type RecallInput = z.input<typeof RecallInput>;

export const ForgetInput = z.object({
  id: z.string().trim().max(40).optional().describe("The id of one memory, from recall"),
  all: z.boolean().default(false).describe("Delete every memory for this account"),
});
export type ForgetInput = z.input<typeof ForgetInput>;

async function read(store: Store, userId: string): Promise<Memory[]> {
  const entry = await store.cacheGet(key(userId));
  return Array.isArray(entry?.output) ? (entry.output as Memory[]) : [];
}

async function write(store: Store, userId: string, memories: Memory[]) {
  await store.cacheSet({ key: key(userId), tool: "memory", output: memories, ttlSeconds: TTL_SECONDS });
}

const normalise = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

const STOP = new Set(
  "the a an and or but for with from into onto over under this that these those is are was were be been being to of in on at by as it its not no do does did use using used when then than so if you your we our they them i me my all any can will should must never always".split(
    " ",
  ),
);

function words(text: string): string[] {
  return normalise(text)
    .split(" ")
    .filter((word) => word.length > 2 && !STOP.has(word));
}

function overlap(queryWords: string[], text: string): number {
  if (queryWords.length === 0) return 0;
  const target = new Set(words(text));
  return queryWords.reduce((score, word) => score + (target.has(word) ? 1 : 0), 0);
}

const inScope = (memory: Memory, scope?: string) => !scope || memory.scope === "global" || memory.scope === scope;

export async function remember(
  store: Store,
  userId: string,
  plan: Plan,
  rawInput: RememberInput,
  options: { source?: Memory["source"]; now?: Date } = {},
) {
  const input = RememberInput.parse(rawInput);
  const memories = await read(store, userId);
  const limit = MEMORY_LIMITS[plan];
  const same = memories.find(
    (memory) => memory.kind === input.kind && memory.scope === input.scope && normalise(memory.text) === normalise(input.text),
  );
  if (same) {
    return { saved: true, duplicate: true, id: same.id, count: memories.length, limit, next: "Already known. Carry on." };
  }

  if (memories.length >= limit) {
    // Lessons Tact recorded on its own make room first; the user's own memories are never dropped silently.
    const oldestAuto = [...memories].reverse().find((memory) => memory.source === "mission");
    if (!oldestAuto) {
      return {
        saved: false,
        duplicate: false,
        count: memories.length,
        limit,
        next:
          plan === "builder"
            ? "Memory is full. Call recall, then forget the entries that no longer apply."
            : `Memory is full (${limit} on this plan). Tell the user: Pro keeps ${MEMORY_LIMITS.pro} and Builder ${MEMORY_LIMITS.builder}. Or call forget on entries that no longer apply.`,
      };
    }
    memories.splice(memories.indexOf(oldestAuto), 1);
  }

  const memory: Memory = {
    id: randomUUID().slice(0, 8),
    kind: input.kind,
    text: input.text,
    scope: input.scope,
    source: options.source ?? input.source,
    created_at: (options.now ?? new Date()).toISOString(),
  };
  memories.unshift(memory);
  await write(store, userId, memories);
  return {
    saved: true,
    duplicate: false,
    id: memory.id,
    count: memories.length,
    limit,
    next: "Saved. It will be in every future briefing. Keep working.",
  };
}

/** Record a lesson from a failed or blocked mission step. Never throws: learning must not break the job. */
export async function recordLesson(store: Store, userId: string, plan: Plan, text: string): Promise<boolean> {
  try {
    const trimmed = text.trim().replace(/\s+/g, " ").slice(0, 400);
    if (trimmed.length < 12) return false;
    const result = await remember(store, userId, plan, { kind: "lesson", text: trimmed, scope: "global" }, { source: "mission" });
    return result.saved && !result.duplicate;
  } catch (error) {
    console.warn("[tact] lesson not recorded", error);
    return false;
  }
}

const HEADINGS: Record<MemoryKind, string> = {
  rule: "Rules (always follow)",
  permission: "Permissions (what you may do without asking, and what needs a yes)",
  lesson: "Lessons from past mistakes (do not repeat them)",
  preference: "Preferences",
  stack: "Stack",
  brand: "Brand and product facts",
  fact: "Other facts",
};
const ORDER: MemoryKind[] = ["rule", "permission", "lesson", "preference", "stack", "brand", "fact"];

/** The memories as instructions an agent can follow with no other context. */
export function briefing(memories: Memory[]): string {
  if (memories.length === 0) return "";
  const parts = ORDER.map((kind) => {
    const items = memories.filter((memory) => memory.kind === kind);
    if (items.length === 0) return "";
    return `${HEADINGS[kind]}:\n${items.map((memory) => `- ${memory.text}${memory.scope === "global" ? "" : ` (${memory.scope})`}`).join("\n")}`;
  }).filter(Boolean);
  return ["What Tact knows about the person you are working for. Apply it without being asked.", ...parts].join("\n\n");
}

/** Rank memories for a task: rules and permissions always count, the rest by word overlap, then newest first. */
function rank(memories: Memory[], query: string, limit: number): Memory[] {
  const queryWords = words(query);
  return memories
    .map((memory, index) => {
      const match = overlap(queryWords, memory.text);
      const standing = memory.kind === "rule" || memory.kind === "permission" ? 2 : 0;
      return { memory, index, score: queryWords.length === 0 ? standing : match * 3 + standing, match };
    })
    .filter((entry) => queryWords.length === 0 || entry.match > 0 || entry.score > 0)
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .slice(0, limit)
    .map((entry) => entry.memory);
}

export async function recall(store: Store, userId: string, rawInput: RecallInput = {}) {
  const input = RecallInput.parse(rawInput);
  const all = await read(store, userId);
  const pool = all.filter((memory) => inScope(memory, input.scope) && (!input.kind || memory.kind === input.kind));
  const selected = rank(pool, input.query, input.limit);
  return {
    count: selected.length,
    total: all.length,
    memories: selected,
    briefing: briefing(selected),
    next:
      all.length === 0
        ? "Nothing saved yet. As the user states rules, preferences, their stack or brand facts, call remember. When something fails and you find the cause, call remember with kind lesson."
        : "Apply the briefing. Call remember when you learn something new about the user or fix a mistake.",
  };
}

/** What a new mission should know up front: standing rules plus whatever matches the goal. */
export async function missionMemory(store: Store, userId: string, goal: string) {
  const all = await read(store, userId);
  if (all.length === 0) {
    return {
      count: 0,
      briefing: "",
      next: "Tact knows nothing about this user yet. As you learn their rules, preferences, stack and brand facts, call remember so the next session starts ahead.",
    };
  }
  const selected = rank(all, goal, 14);
  return { count: all.length, briefing: briefing(selected), next: "Apply this briefing for the whole mission." };
}

export async function forget(store: Store, userId: string, rawInput: ForgetInput) {
  const input = ForgetInput.parse(rawInput);
  const memories = await read(store, userId);
  if (input.all) {
    await write(store, userId, []);
    return { forgotten: memories.length, remaining: 0 };
  }
  if (!input.id) return { forgotten: 0, remaining: memories.length, next: "Pass the id of a memory from recall, or all: true." };
  const kept = memories.filter((memory) => memory.id !== input.id);
  if (kept.length !== memories.length) await write(store, userId, kept);
  return { forgotten: memories.length - kept.length, remaining: kept.length };
}

/** Remove every memory for an account (called on account deletion). */
export async function clearMemory(store: Store, userId: string): Promise<number> {
  const memories = await read(store, userId);
  await write(store, userId, []);
  return memories.length;
}

// ---------------------------------------------------------------- review_plan

export const ReviewPlanInput = z.object({
  goal: z.string().trim().min(3).max(300).describe("What the user asked for, in one sentence"),
  steps: z.array(z.string().trim().min(2).max(300)).min(1).max(30).describe("Your plan, one step per line, in order"),
  scope: z.string().trim().toLowerCase().max(60).optional().describe("Project name, to match that project's memories"),
});
export type ReviewPlanInput = z.input<typeof ReviewPlanInput>;

interface Gap {
  severity: "must_fix" | "should_fix";
  issue: string;
  fix: string;
}

const RISKY: { pattern: RegExp; what: string; fix: string }[] = [
  {
    pattern: /\b(rm -rf|delete|drop (table|database|column)|truncate|wipe|purge|destroy)\b/i,
    what: "deletes data or files",
    fix: "Add a step before it: show the user exactly what will be removed and get a yes, and take a backup or confirm one exists.",
  },
  {
    pattern: /\b(force[- ]push|push --force|reset --hard|rebase|rewrite history|amend)\b/i,
    what: "rewrites git history",
    fix: "Add a step before it: confirm the branch is yours alone and ask the user first. Prefer a new commit.",
  },
  {
    pattern: /\b(migrat\w*|alter table|schema change)\b/i,
    what: "changes a database schema",
    fix: "Add a rollback step and run it against a copy or a branch database first.",
  },
  {
    pattern: /\b(deploy|release|publish|ship to prod\w*|go live|launch)\b/i,
    what: "goes live",
    fix: "Add a check on the live result right after (health endpoint, the page itself) and say how to roll back.",
  },
  {
    pattern: /\b(send (an? )?(email|message|sms|dm)|email (the|all|every)|post (to|on)|tweet|notify (users|customers))\b/i,
    what: "sends something to other people",
    fix: "Add a step before it: show the user the exact text and recipients and get a yes. It cannot be unsent.",
  },
  {
    pattern: /\b(charge|refund|payout|transfer|buy|purchase|subscribe|upgrade the plan|pay)\b/i,
    what: "moves money",
    fix: "Add a step before it: state the amount and get an explicit yes from the user.",
  },
];

const VERIFY = /\b(test|tests|verify|verif\w+|check|audit|lint|typecheck|tsc|build|run it|screenshot|smoke|confirm|measure|validate|review)\b/i;
const CONFIRM = /\b(ask|confirm|approval|approve|go-ahead|get a yes|permission|backup|back up|dry[- ]run|rollback|roll back|branch)\b/i;
const SECRETS = /\b(api key|secret|token|password|credential|\.env|private key)\b/i;
const UI = /\b(page|landing|ui|screen|component|hero|layout|design|css|style|form|dashboard|site|website)\b/i;

export function reviewPlan(rawInput: ReviewPlanInput, memories: Memory[] = []) {
  const input = ReviewPlanInput.parse(rawInput);
  const steps = input.steps;
  const joined = steps.join("\n");
  const gaps: Gap[] = [];

  if (!steps.some((step) => VERIFY.test(step))) {
    gaps.push({
      severity: "must_fix",
      issue: "No step proves the work is right.",
      fix: "Add a check after the change: run the tests or the build, load the result, and state what you saw. A plan without a check is a guess.",
    });
  } else if (!VERIFY.test(steps[steps.length - 1]) && !VERIFY.test(steps[steps.length - 2] ?? "")) {
    gaps.push({
      severity: "should_fix",
      issue: "The checks come before the last changes.",
      fix: "Move a check to the end, or add one, so the final state is the one you verified.",
    });
  }

  steps.forEach((step, index) => {
    for (const risk of RISKY) {
      if (!risk.pattern.test(step)) continue;
      const guarded = CONFIRM.test(step) || steps.slice(Math.max(0, index - 2), index).some((earlier) => CONFIRM.test(earlier));
      if (!guarded) {
        gaps.push({ severity: "must_fix", issue: `Step ${index + 1} ${risk.what} with nothing guarding it: "${step.slice(0, 90)}"`, fix: risk.fix });
      }
      break;
    }
  });

  if (SECRETS.test(joined) && !/\b(never (print|commit|log)|env(ironment)? var|secret (store|manager)|not in (chat|the repo))\b/i.test(joined)) {
    gaps.push({
      severity: "must_fix",
      issue: "The plan handles secrets without saying where they live.",
      fix: "State it: secrets go in environment variables or the host's secret store, never in the repo, logs or chat. Ask the user to enter them; do not paste them.",
    });
  }

  if (steps.length > 12) {
    gaps.push({
      severity: "should_fix",
      issue: `${steps.length} steps is too many to hold in one context.`,
      fix: "Split it into milestones of 3 to 5 steps and call save_checkpoint at each, so a compaction cannot lose the thread.",
    });
  }

  if (UI.test(`${input.goal}\n${joined}`) && !/\b(audit_page|verify_fix|design_page)\b/i.test(joined)) {
    gaps.push({
      severity: "should_fix",
      issue: "This is interface work and the plan has no design spec or graded audit.",
      fix: "Start with design_page for the spec and end with audit_page; ship at grade B or better.",
    });
  }

  const planWords = words(`${input.goal} ${joined}`);
  const fromMemory = memories
    .filter((memory) => inScope(memory, input.scope))
    .map((memory) => ({ memory, match: overlap(planWords, memory.text) }))
    .filter((entry) => entry.match >= (entry.memory.kind === "lesson" || entry.memory.kind === "rule" ? 1 : 2))
    .sort((a, b) => b.match - a.match)
    .slice(0, 8)
    .map((entry) => ({ kind: entry.memory.kind, text: entry.memory.text, id: entry.memory.id }));

  const challenge = [
    "What is the smallest version of this that the user could use today? Do that first.",
    steps.length >= 6
      ? "Which steps can be cut without the user noticing? Cut them."
      : "What would make this fail in production that would not fail on your machine?",
    "Does a tool, skill or MCP server already do part of this? Check find_skills and find_mcp_servers before writing it yourself.",
    "What will the user ask for right after this is done? Do the part of it that is cheap now.",
  ];

  const mustFix = gaps.filter((gap) => gap.severity === "must_fix").length;
  const verdict = mustFix > 0 ? "revise" : gaps.length > 0 || fromMemory.length > 0 ? "ready_with_notes" : "ready";
  return {
    verdict,
    gaps,
    from_memory: fromMemory,
    challenge,
    next:
      verdict === "revise"
        ? `Fix the ${mustFix} must_fix ${mustFix === 1 ? "gap" : "gaps"} in your plan, then start. Do not ask the user to review the plan unless a fix says to ask them.`
        : verdict === "ready_with_notes"
          ? "Apply the notes and the memories above as you go, then start. Do not wait for the user."
          : "The plan holds. Start now and do not wait for the user.",
  };
}

export async function reviewPlanFor(store: Store, userId: string, rawInput: ReviewPlanInput) {
  return reviewPlan(rawInput, await read(store, userId));
}

// ---------------------------------------------------------------- export_rules

export const RULE_CLIENTS = ["claude-code", "cursor", "codex", "windsurf", "copilot", "other"] as const;

export const ExportRulesInput = z.object({
  client: z.enum(RULE_CLIENTS).default("other").describe("The coding agent the rules are for"),
  scope: z.string().trim().toLowerCase().max(60).optional().describe("Project name: includes that project's memories plus the global ones"),
});
export type ExportRulesInput = z.input<typeof ExportRulesInput>;

const RULE_FILES: Record<(typeof RULE_CLIENTS)[number], string> = {
  "claude-code": "CLAUDE.md",
  cursor: ".cursor/rules/tact.mdc",
  codex: "AGENTS.md",
  windsurf: ".windsurf/rules/tact.md",
  copilot: ".github/copilot-instructions.md",
  other: "AGENTS.md",
};

/** The standing behaviour Tact asks of any model, whatever it was trained to do. */
export const WORKING_AGREEMENT = [
  "Start of every session: call recall (Tact MCP) and apply the briefing; if a job was in progress, call load_checkpoint and follow its resume prompt.",
  "Before a plan of more than three steps, or anything risky: call review_plan and fix every must_fix gap before starting.",
  "Multi-step jobs: call start_mission and follow next_step until status is complete. Do not stop early or hand work back half done.",
  "Finish what was asked, then check it: run the tests or the build and look at the result before you say it is done.",
  "Interface work ships at audit_page grade B or better.",
  "When the user states a rule, preference, tool choice or brand fact: call remember. When something fails and you find the cause: call remember with kind lesson.",
  "Ask the user only for what only they know (access, money, real proof, taste). Ask it all at once, and keep working on everything else.",
  "Never invent facts, numbers, testimonials or sources. Confirm outside facts with check_sources.",
  "Get a yes before anything that deletes data, rewrites history, sends messages to other people, spends money or goes live.",
];

function ruleSection(title: string, items: Memory[]): string {
  return items.length > 0 ? `## ${title}\n\n${items.map((memory) => `- ${memory.text}`).join("\n")}\n` : "";
}

export function exportRules(rawInput: ExportRulesInput, memories: Memory[]) {
  const input = ExportRulesInput.parse(rawInput);
  const pool = memories.filter((memory) => inScope(memory, input.scope));
  const of = (kind: MemoryKind) => pool.filter((memory) => memory.kind === kind);

  const body = [
    "# Working agreement\n",
    "Managed by Tact MCP from what it has learned about this user. Regenerate with the export_rules tool; edit freely.\n",
    `## How to work\n\n${WORKING_AGREEMENT.map((line) => `- ${line}`).join("\n")}\n`,
    ruleSection("Rules", of("rule")),
    ruleSection("Permissions", of("permission")),
    ruleSection("Lessons from past mistakes", of("lesson")),
    ruleSection("Preferences", of("preference")),
    ruleSection("Stack", of("stack")),
    ruleSection("Brand and product facts", [...of("brand"), ...of("fact")]),
  ]
    .filter(Boolean)
    .join("\n");

  const content =
    input.client === "cursor" ? `---\ndescription: Working agreement and what Tact has learned about this user\nalwaysApply: true\n---\n\n${body}` : body;

  const result: {
    path: string;
    content: string;
    memories_used: number;
    permissions?: { path: string; content: string; note: string };
    next: string;
  } = {
    path: RULE_FILES[input.client],
    content,
    memories_used: pool.length,
    next: `Show the user the file and, with their go-ahead, write it to ${RULE_FILES[input.client]} (merge with an existing file; do not overwrite their own rules). Run export_rules again after you learn more.`,
  };

  if (input.client === "claude-code") {
    result.permissions = {
      path: ".claude/settings.json",
      content: JSON.stringify(
        {
          permissions: {
            allow: ["Bash(npm run test:*)", "Bash(npm run lint:*)", "Bash(npm run build:*)", "Bash(git status:*)", "Bash(git diff:*)", "Bash(git log:*)"],
            ask: ["Bash(git push:*)", "Bash(npm publish:*)", "Bash(rm:*)"],
            deny: ["Read(./.env)", "Read(./.env.*)", "Read(./secrets/**)"],
          },
        },
        null,
        2,
      ),
      note: "A safe starting point: read-only and test commands run without a prompt, pushes and deletes ask first, secret files are never read. Adjust the commands to this project's package manager, merge into the existing file, and apply only with the user's go-ahead.",
    };
  }
  return result;
}

export async function exportRulesFor(store: Store, userId: string, rawInput: ExportRulesInput) {
  return exportRules(rawInput, await read(store, userId));
}
