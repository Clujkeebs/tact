import { MigrationPreview } from "./migration-preview";
import { TeamPreview } from "./team-preview";
import { z } from "zod";
import { limitUpgradeNote, planLimits } from "../plans";
import type { Store } from "../store/types";
import type { Plan } from "../types";
import { CAPABILITIES, capabilitiesForGoal, capabilitiesOfItem, getCapability } from "./capabilities";
import { cleanText, cutText } from "./memory";

/**
 * The agent's setup: what it has installed, per client.
 *
 * An agent with forty MCP servers and two hundred skills does not know which
 * of them fits the task in front of it, and nothing tells the user which ones
 * are worth the context they cost. Once per client the agent lists what it has
 * (`setup`). Tact maps each item to what it can do, reports overlaps and gaps,
 * and from then on `start` names the installed server, plugin or skill to use
 * for each task. `finish` reports what was actually used, so the routing
 * prefers what works and `setup` can point at what never gets used.
 *
 * Names and descriptions are data supplied by the agent: they are cleaned,
 * length-limited and only ever matched against patterns or echoed back.
 * One JSON document per account in the key/value cache, removed on account
 * deletion.
 */

const TTL_SECONDS = 60 * 60 * 24 * 365;
const DAY_MS = 24 * 60 * 60 * 1000;
const key = (userId: string) => `setup:v1:${userId}`;

export const SETUP_TYPES = ["mcp_server", "skill", "plugin", "connector"] as const;
export type SetupType = (typeof SETUP_TYPES)[number];

/** Runs that reported using an item, and how many of those were verified. */
interface Tally {
  uses: number;
  wins: number;
}

export interface SetupItem {
  name: string;
  type: SetupType;
  description?: string;
  tool_count?: number;
  /** Capability ids from capabilities.ts. */
  caps: string[];
  /** Runs that reported using it, and how many of those were verified. */
  uses: number;
  wins: number;
  last_used?: string;
  /** The same counts per capability the run needed, so a win at deploys says nothing about reading logs. */
  by?: Record<string, Tally>;
  /** The same counts per kind of work ("bugfix", "build"). */
  kinds?: Record<string, Tally>;
}

export interface ClientSetup {
  client: string;
  model?: string;
  synced_at: string;
  items: SetupItem[];
}

export interface Inventory {
  v: 1;
  clients: Record<string, ClientSetup>;
}

/** The client a setup belongs to, e.g. "claude-code" or "cursor". */
export const clientSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9][a-z0-9-_. ]{0,39}$/, "Use letters, numbers, spaces, - _ . (max 40).");

export const DEFAULT_CLIENT = "default";

/** Names, descriptions and tool names are cleaned and cut to length, not refused: a long skill description is normal. */
const cut = (max: number) => z.string().overwrite((value) => cutText(cleanText(value), max).trim()).max(max);
const listed = z.object({ name: cut(80).min(1), description: cut(240).optional() });

export const Portable = z.strictObject({ action: z.enum(["status", "read_public_head", "read"]), read: z.string().max(40).optional().describe("With action read: one id from the available list in status") });
export const SetupInput = z.object({
  portable: Portable.optional().describe("Standalone status, or a read the user approved on one public GitHub branch. No host plugins transfer."),
  migration: MigrationPreview.optional().describe("Standalone Claude Code to Codex preview. Use only numbered project metadata in order. Compare the destination first. No text, files, credentials or commands."),
  team: TeamPreview.optional().describe("Standalone preview. Use aliases and private evidence IDs only. Include prior reports for this job. Never send raw feedback."),
  client: clientSchema
    .optional()
    .describe("Your client's name, e.g. 'claude-code', 'cursor' or 'codex'. One setup is kept per client. Leave out to use 'default'"),
  model: z.string().overwrite(cleanText).max(60).optional().describe("The model you are running as, if you know it"),
  mcp_servers: z
    .array(listed.extend({ tools: z.array(cut(80)).max(120).optional().describe("The server's tool names") }))
    .max(80)
    .optional()
    .describe("Every MCP server you have connected, with its tool names. Include Tact"),
  skills: z.array(listed).max(300).optional().describe("Every skill you have installed: name and its one-line description"),
  plugins: z.array(listed).max(80).optional().describe("Every plugin you have installed"),
  connectors: z.array(listed).max(120).optional().describe("Every connector or integration you have enabled (hosted apps, built-in integrations)"),
});
export type SetupInput = z.input<typeof SetupInput>;

function isInventory(value: unknown): value is Inventory {
  return Boolean(value) && typeof value === "object" && (value as Inventory).v === 1 && typeof (value as Inventory).clients === "object";
}

export async function readInventory(store: Store, userId: string): Promise<Inventory> {
  try {
    const entry = await store.cacheGet(key(userId));
    if (isInventory(entry?.output)) return { v: 1, clients: { ...entry.output.clients } };
  } catch (error) {
    console.warn("[tact] setup unavailable", error);
  }
  return { v: 1, clients: {} };
}

/** One client's saved setup. Read as an own property: a client may be called "constructor". */
const setupOf = (inventory: Inventory, client: string | undefined): ClientSetup | undefined =>
  client !== undefined && Object.hasOwn(inventory.clients, client) ? inventory.clients[client] : undefined;

async function writeInventory(store: Store, userId: string, inventory: Inventory) {
  await store.cacheSet({ key: key(userId), tool: "setup", output: inventory, ttlSeconds: TTL_SECONDS });
}

/** Remove one client's setup, or every setup for the account (account deletion). Returns how many were removed. */
export async function clearInventory(store: Store, userId: string, client?: string): Promise<number> {
  const inventory = await readInventory(store, userId);
  const names = Object.keys(inventory.clients);
  if (client === undefined) {
    await writeInventory(store, userId, { v: 1, clients: {} });
    return names.length;
  }
  if (!setupOf(inventory, client)) return 0;
  delete inventory.clients[client];
  await writeInventory(store, userId, inventory);
  return 1;
}

const itemKey = (type: SetupType, name: string) => `${type}:${name.toLowerCase()}`;
/** Items that carry tools. A skill is instructions, not a capability the agent can call. */
const hasTools = (item: SetupItem) => item.type !== "skill";
const isServer = (item: SetupItem) => item.type === "mcp_server" || item.type === "connector";

const NO_TALLY: Tally = { uses: 0, wins: 0 };
const tally = (record: Record<string, Tally> | undefined, id: string | undefined): Tally =>
  record && id && Object.hasOwn(record, id) ? record[id] : NO_TALLY;
const bump = (record: Record<string, Tally> | undefined, id: string, success: boolean): Record<string, Tally> => {
  const before = tally(record, id);
  return { ...record, [id]: { uses: before.uses + 1, wins: before.wins + (success ? 1 : 0) } };
};

/**
 * The best item first. Verified wins at this capability, then verified wins at
 * anything, then uses, then the item that does the fewest other things, then
 * the order the agent listed them in.
 */
function preferred(items: SetupItem[], capability?: string): SetupItem[] {
  return items
    .map((item, index) => ({ item, index }))
    .sort(
      (a, b) =>
        tally(b.item.by, capability).wins - tally(a.item.by, capability).wins ||
        b.item.wins - a.item.wins ||
        b.item.uses - a.item.uses ||
        a.item.caps.length - b.item.caps.length ||
        a.index - b.index,
    )
    .map((entry) => entry.item);
}

/** Why the first of two or more items was preferred, in a few words. */
function preferredBecause(items: SetupItem[], capability: string): string {
  const [first, second] = items;
  if (!second) return "the only one";
  if (tally(first.by, capability).wins > tally(second.by, capability).wins || first.wins > second.wins) return "most verified wins";
  if (first.uses > second.uses) return "used most";
  if (first.caps.length < second.caps.length) return "it does the fewest other things";
  return "listed first";
}

function mostRecent(inventory: Inventory): ClientSetup | null {
  const setups = Object.values(inventory.clients);
  if (setups.length === 0) return null;
  return setups.reduce((latest, setup) => (setup.synced_at > latest.synced_at ? setup : latest));
}

/** The setup for a client, or the most recently synced one when that client has none. */
export function resolveSetup(inventory: Inventory, client?: string): ClientSetup | null {
  return setupOf(inventory, client) ?? mostRecent(inventory);
}

/** The gaps worth pointing out to any coding agent, and why each one matters. */
const CORE_GAPS: { id: string; why: string }[] = [
  { id: "docs_lookup", why: "current library docs stop the agent guessing at APIs" },
  { id: "browser", why: "lets the agent load and check what it built" },
  { id: "code_host", why: "lets the agent read issues and open pull requests" },
  { id: "web_search", why: "lets the agent confirm outside facts" },
];

const MAX_NAMES = 8;
const MAX_CHANGES = 40;
/** Finished runs an account needs before "never used" means anything. */
const UNUSED_AFTER_RUNS = 10;

function describeSetup(items: SetupItem[], finishedRuns: number) {
  const count = (type: SetupType) => items.filter((item) => item.type === type).length;
  const tooled = items.filter(hasTools);
  const servers = items.filter(isServer);

  const coverage = CAPABILITIES.map((capability) => ({
    capability: capability.id,
    label: capability.label,
    have: tooled.filter((item) => item.caps.includes(capability.id)).map((item) => item.name),
  })).filter((entry) => entry.have.length > 0);

  const overlaps = CAPABILITIES.filter((capability) => capability.id !== "design_judgement")
    .map((capability) => ({ capability, providers: preferred(servers.filter((item) => item.caps.includes(capability.id)), capability.id) }))
    .filter((entry) => entry.providers.length >= 2)
    .slice(0, 8)
    .map(({ capability, providers }) => ({
      capability: capability.id,
      label: capability.label,
      items: providers.slice(0, MAX_NAMES).map((item) => item.name),
      advice: `start will use ${providers[0].name} for this (${preferredBecause(providers, capability.id)}). Keep the others only if they add something it lacks.`,
    }));

  const covered = new Set(coverage.map((entry) => entry.capability));
  const gaps = CORE_GAPS.filter((gap) => !covered.has(gap.id))
    .slice(0, 4)
    .map((gap) => {
      const capability = getCapability(gap.id)!;
      return { capability: gap.id, label: capability.label, why: gap.why, find: capability.find };
    });

  const unused =
    finishedRuns >= UNUSED_AFTER_RUNS
      ? tooled
          .filter((item) => item.uses === 0)
          .slice(0, 20)
          .map((item) => ({ name: item.name, type: item.type, tool_count: item.tool_count ?? 0 }))
      : [];

  return {
    counts: { mcp_servers: count("mcp_server"), skills: count("skill"), plugins: count("plugin"), connectors: count("connector") },
    tool_count_total: items.reduce((sum, item) => sum + (item.tool_count ?? 0), 0),
    coverage: coverage.map((entry) => ({ ...entry, have: entry.have.slice(0, MAX_NAMES) })),
    overlaps,
    gaps,
    unused,
  };
}

const UNUSED_ADVICE = "Each loaded server costs context on every session: switch off the unused ones per project.";

export interface SyncOptions {
  appUrl: string;
  now?: Date;
  /** How many runs this account has finished. `unused` is only reported from ten. */
  finishedRuns?: number;
}

/**
 * Save what a client has installed, or read it back when no list is given.
 * Replacing a setup keeps the usage counts of items that were already there.
 */
export async function syncSetup(store: Store, userId: string, plan: Plan, rawInput: SetupInput, options: SyncOptions) {
  const input = SetupInput.parse(rawInput);
  const now = options.now ?? new Date();
  const finishedRuns = options.finishedRuns ?? 0;
  const limits = planLimits(plan).agent;
  const inventory = await readInventory(store, userId);
  const noChanges = { added: [] as string[], removed: [] as string[] };
  const clients = () => Object.values(inventory.clients).map((setup) => ({ client: setup.client, synced_at: setup.synced_at, items: setup.items.length }));

  const readOnly = [input.mcp_servers, input.skills, input.plugins, input.connectors].every((list) => list === undefined);
  if (readOnly) {
    const one = setupOf(inventory, input.client);
    // With no client named, every client's items are shown as one list (an item installed in two clients counts once).
    const merged = new Map<string, SetupItem>();
    for (const setup of one ? [one] : input.client ? [] : Object.values(inventory.clients)) {
      for (const item of setup.items) if (!merged.has(itemKey(item.type, item.name))) merged.set(itemKey(item.type, item.name), item);
    }
    const view = describeSetup([...merged.values()], finishedRuns);
    return {
      saved: false,
      client: input.client ?? "all",
      ...view,
      changes: noChanges,
      ...(one ? { synced_at: one.synced_at } : {}),
      clients: clients(),
      next:
        merged.size === 0
          ? "Nothing is saved for this client yet. Call setup with your MCP servers (and their tool names), skills, plugins and connectors."
          : `This is the saved setup. Call setup with the lists again when something is added or removed.${view.unused.length > 0 ? ` ${UNUSED_ADVICE}` : ""}`,
    };
  }

  const client = input.client ?? DEFAULT_CLIENT;
  const existing = setupOf(inventory, client);
  if (!existing && Object.keys(inventory.clients).length >= limits.setups) {
    return {
      saved: false,
      client,
      ...describeSetup([], finishedRuns),
      changes: noChanges,
      clients: clients(),
      note: limitUpgradeNote(plan, options.appUrl, (next) => `keeps ${next.agent.setups} agent setups, one per client`),
      // The saved client names are data: they stay in the clients field, never in this instruction.
      next:
        limits.setups === 1
          ? "Not saved: this plan keeps 1 agent setup, and it is taken (see clients). Sync under that client name, or delete it with forget (setup)."
          : `Not saved: this plan keeps ${limits.setups} agent setups, and all are taken (see clients). Sync under one of those client names, or delete one with forget (setup).`,
    };
  }

  const before = new Map((existing?.items ?? []).map((item) => [itemKey(item.type, item.name), item]));
  const seen = new Set<string>();
  const all: SetupItem[] = [];
  const add = (type: SetupType, entry: { name: string; description?: string; tools?: string[] }) => {
    const id = itemKey(type, entry.name);
    if (seen.has(id)) return;
    seen.add(id);
    const kept = before.get(id);
    all.push({
      name: entry.name,
      type,
      ...(entry.description ? { description: entry.description } : {}),
      ...(entry.tools ? { tool_count: entry.tools.length } : {}),
      caps: capabilitiesOfItem(entry.name, entry.description, entry.tools),
      uses: kept?.uses ?? 0,
      wins: kept?.wins ?? 0,
      ...(kept?.last_used ? { last_used: kept.last_used } : {}),
      ...(kept?.by ? { by: kept.by } : {}),
      ...(kept?.kinds ? { kinds: kept.kinds } : {}),
    });
  };
  // This order is also what survives the plan's item limit: tools first, instructions last.
  for (const entry of input.mcp_servers ?? []) add("mcp_server", entry);
  for (const entry of input.connectors ?? []) add("connector", entry);
  for (const entry of input.plugins ?? []) add("plugin", entry);
  for (const entry of input.skills ?? []) add("skill", entry);

  const items = all.slice(0, limits.setupItems);
  const truncated = all.length - items.length;
  const after = new Set(items.map((item) => itemKey(item.type, item.name)));
  const changes = {
    added: items.filter((item) => !before.has(itemKey(item.type, item.name))).map((item) => item.name).slice(0, MAX_CHANGES),
    removed: [...before.values()].filter((item) => !after.has(itemKey(item.type, item.name))).map((item) => item.name).slice(0, MAX_CHANGES),
  };

  inventory.clients[client] = { client, ...(input.model ? { model: input.model } : {}), synced_at: now.toISOString(), items };
  await writeInventory(store, userId, inventory);

  const view = describeSetup(items, finishedRuns);
  const upgrade = truncated > 0 ? limitUpgradeNote(plan, options.appUrl, (next) => `keeps ${next.agent.setupItems.toLocaleString("en-US")} items per setup`) : "";
  const next = [
    existing
      ? "Saved. start now routes each task to the updated list."
      : "Saved. From now on start routes each task to these. Call setup again when you add or remove something.",
    truncated > 0
      ? `${truncated.toLocaleString("en-US")} ${truncated === 1 ? "item was" : "items were"} left out: this plan keeps ${limits.setupItems.toLocaleString("en-US")} per setup (servers and connectors first, then plugins, then skills).`
      : "",
    view.unused.length > 0 ? UNUSED_ADVICE : "",
  ]
    .filter(Boolean)
    .join(" ");

  return {
    saved: true,
    client,
    ...view,
    changes,
    ...(truncated > 0 ? { truncated } : {}),
    ...(truncated > 0 && upgrade ? { note: upgrade } : {}),
    next,
  };
}

const nameKey = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, "");

/**
 * Count a run's use of installed items, by the names the agent reported. A
 * verified run is a win. When the run is given, the use is also counted for
 * its kind of work and for each capability the request needed that the item
 * provides. Returns the names that matched an item. Never throws.
 */
export async function recordToolUse(
  store: Store,
  userId: string,
  client: string | undefined,
  names: string[],
  success: boolean,
  now: Date = new Date(),
  run?: { goal: string; kind: string; scope?: string },
): Promise<string[]> {
  try {
    const wanted = new Set(names.map(nameKey).filter(Boolean));
    if (wanted.size === 0) return [];
    const inventory = await readInventory(store, userId);
    const setup = resolveSetup(inventory, client);
    if (!setup) return [];
    const needed = run ? capabilitiesForGoal(run.goal, run.kind).map((need) => need.id) : [];
    const counted: string[] = [];
    const items = setup.items.map((item) => {
      if (!wanted.has(nameKey(item.name))) return item;
      counted.push(item.name);
      const used: SetupItem = { ...item, uses: item.uses + 1, wins: item.wins + (success ? 1 : 0), last_used: now.toISOString() };
      if (run) used.kinds = bump(item.kinds, run.kind, success);
      // The same kind of work in one project, so a database used on another app is not offered here.
      if (run?.scope && run.scope !== "global") used.kinds = bump(used.kinds, `${run.kind}@${run.scope}`, success);
      for (const id of needed) if (item.caps.includes(id)) used.by = bump(used.by, id, success);
      return used;
    });
    if (counted.length === 0) return [];
    inventory.clients[setup.client] = { ...setup, items };
    await writeInventory(store, userId, inventory);
    return [...new Set(counted)];
  } catch (error) {
    console.warn("[tact] tool use not recorded", error);
    return [];
  }
}

// ---------------------------------------------------------------- routing

/** Words too common in a request to say which skill it needs. */
const COMMON = new Set(
  "the and for with from into onto this that these those are was were been being have has had not you your our they them all any can will should must use using used when then than what which who how why add new make made build create update change fix fixes fixed fixing get set put run need needs want wants help please task work thing things page pages site app code file files also just like some more most very about after before write writes writing written look looks better good".split(
    " ",
  ),
);

/** Different words for the same job: a skill called "debugging" is the one for a request about a "bug". */
const SAME_JOB: Record<string, string> = { debug: "bug" };

/**
 * What a skill for each kind of work tends to be called. A request such as
 * "why is the build failing" shares no word with "systematic-debugging", and
 * that is still the skill for it. `words` are matched against skill names
 * and descriptions; `label` completes "fits ...".
 */
const KIND_SKILLS: Record<string, { label: string; words: string[] }> = {
  bugfix: { label: "debugging", words: ["bug", "debugging", "troubleshooting"] },
  feature: { label: "feature work", words: ["feature"] },
  refactor: { label: "refactoring", words: ["refactor", "refactoring", "simplify"] },
  test: { label: "testing", words: ["test", "testing", "tdd"] },
  review: { label: "code review", words: ["review"] },
  docs: { label: "documentation", words: ["docs", "documentation", "readme"] },
  ops: { label: "deploys and operations", words: ["deploy", "deployment", "release"] },
  build: { label: "page design", words: ["frontend", "ui", "ux"] },
  redesign: { label: "page design", words: ["frontend", "ui", "ux"] },
  improve: { label: "page design", words: ["frontend", "ui", "ux"] },
  brand: { label: "brand work", words: ["brand", "branding"] },
  copy: { label: "copywriting", words: ["copy", "copywriting"] },
  launch: { label: "a launch", words: ["launch", "release"] },
  marketing: { label: "marketing", words: ["marketing", "social", "growth", "promote"] },
  goal: { label: "a goal", words: ["goal", "trading", "money", "growth"] },
  research: { label: "research", words: ["research"] },
};

/** Verified runs of one kind after which an item is routed to on its record alone. */
const ROUTE_ON_RECORD = 2;

/**
 * A rough stem, the same on both sides of a comparison: "deploying", "deploys"
 * and "deployed" read "deploy"; "debugging" reads "debug"; "pricing" and
 * "price" read "pric".
 */
function stem(word: string): string {
  let base = word;
  // The doubled letter of "debugging" or "planned" goes too; "calling" and "passed" keep theirs, as "call" and "pass" do.
  if (base.length > 5) base = base.replace(/(?:ing|ed)$/, "").replace(/([bdgmnprt])\1$/, "$1");
  if (base.length > 3 && !base.endsWith("ss")) base = base.replace(/s$/, "");
  base = base.replace(/e$/, "");
  return SAME_JOB[base] ?? base;
}

const wordsOf = (text: string) => text.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
const tells = (word: string) => word.length > 2 && !COMMON.has(word);

function meaningful(text: string): Set<string> {
  return new Set(wordsOf(text).filter(tells).map(stem));
}

/** The request's meaningful words by stem, so a match can be shown the way the user wrote it. */
function asWritten(text: string): Map<string, string> {
  const written = new Map<string, string>();
  for (const word of wordsOf(text).filter(tells)) if (!written.has(stem(word))) written.set(stem(word), word);
  return written;
}

const verifiedRuns = (count: number) => `${count} verified ${count === 1 ? "run" : "runs"}`;

/** What an item's record says about this request, or nothing when it has none. */
function recordNote(item: SetupItem, kind: string, capability?: string): string {
  const ofKind = tally(item.kinds, kind).wins;
  if (ofKind > 0) return `used on ${verifiedRuns(ofKind)} of this kind`;
  const atThis = tally(item.by, capability).wins;
  return atThis > 0 ? `used on ${verifiedRuns(atThis)} that needed it` : "";
}

const withRecord = (why: string, note: string) => (note ? `${why}; ${note}` : why);

export interface Route {
  /** Installed servers, connectors and plugins that fit, one per capability the request needs. */
  yours: { name: string; type: SetupType; for: string; why: string }[];
  /** Installed skills that fit the request. */
  your_skills: { name: string; why: string }[];
  /** Capabilities the request needs that nothing installed provides. */
  missing: { capability: string; label: string; why: string; find: string }[];
  synced: boolean;
  client: string | null;
  age_days: number | null;
  items: number;
}

/** Tact provides design judgement itself, and a test runner is part of the project, not something to install. */
const NEVER_MISSING = new Set(["design_judgement", "testing"]);

/**
 * Which installed things fit a request. For each capability the request needs:
 * the installed item that has worked most often, or a note that nothing
 * installed provides it. An item with a record on this kind of work is named
 * even when the request does not mention what it does. Pure: reads the
 * inventory it is given.
 */
export function routeForGoal(inventory: Inventory, client: string | undefined, goal: string, kind: string, now: Date = new Date(), scope?: string): Route {
  const setup = resolveSetup(inventory, client);
  if (!setup) return { yours: [], your_skills: [], missing: [], synced: false, client: null, age_days: null, items: 0 };

  const tooled = setup.items.filter(hasTools);
  const yours: Route["yours"] = [];
  const missing: Route["missing"] = [];
  for (const need of capabilitiesForGoal(goal, kind)) {
    const best = preferred(tooled.filter((item) => item.caps.includes(need.id)), need.id)[0];
    if (best) {
      // Tact's own part is listed under use.tact, not as something of the agent's.
      if (need.id !== "design_judgement") {
        yours.push({ name: best.name, type: best.type, for: need.label, why: withRecord(need.why, recordNote(best, kind, need.id)) });
      }
    } else if (!need.optional && !NEVER_MISSING.has(need.id)) {
      missing.push({ capability: need.id, label: need.label, why: need.why, find: getCapability(need.id)?.find ?? need.id });
    }
  }
  // Named on its record alone only for work in the same project: a record from another app proves nothing here.
  const recordKey = scope && scope !== "global" ? `${kind}@${scope}` : kind;
  const ofKind = (item: SetupItem) => tally(item.kinds, recordKey).wins;
  for (const item of [...tooled].sort((a, b) => ofKind(b) - ofKind(a))) {
    if (ofKind(item) < ROUTE_ON_RECORD) break;
    if (yours.some((entry) => entry.name === item.name && entry.type === item.type)) continue;
    yours.push({ name: item.name, type: item.type, for: getCapability(item.caps[0] ?? "")?.label ?? "This kind of work", why: recordNote(item, kind) });
  }

  const written = asWritten(goal);
  const kindSkills = Object.hasOwn(KIND_SKILLS, kind) ? KIND_SKILLS[kind] : undefined;
  const kindWords = new Set((kindSkills?.words ?? []).map(stem));
  const your_skills = setup.items
    .filter((item) => item.type === "skill")
    .map((item, index) => {
      const inName = [...meaningful(item.name)].filter((word) => written.has(word));
      const inAll = [...meaningful(`${item.name} ${item.description ?? ""}`)].filter((word) => written.has(word));
      // The kind of work counts as one more shared word, unless the request already used that word.
      const kindInName = wordsOf(item.name).some((word) => kindWords.has(stem(word)));
      const kindInText = wordsOf(item.description ?? "").some((word) => kindWords.has(stem(word)) && !inAll.includes(stem(word)));
      return { item, index, inName, inAll, kindInName, shared: inAll.length + (kindInText ? 1 : 0), record: ofKind(item) };
    })
    .filter((entry) => entry.kindInName || entry.inName.length >= 1 || entry.shared >= 2 || entry.record >= ROUTE_ON_RECORD)
    .sort(
      (a, b) =>
        Number(b.kindInName) - Number(a.kindInName) ||
        b.inName.length - a.inName.length ||
        b.shared - a.shared ||
        b.record - a.record ||
        b.item.wins - a.item.wins ||
        a.index - b.index,
    )
    .slice(0, 4)
    .map((entry) => {
      const matched = entry.inAll.slice(0, 3).map((word) => written.get(word) ?? word);
      const fit = entry.kindInName && kindSkills ? `fits ${kindSkills.label}` : matched.length > 0 ? `matches ${matched.join(", ")}` : "";
      return { name: entry.item.name, why: fit ? withRecord(fit, recordNote(entry.item, kind)) : recordNote(entry.item, kind) };
    });

  return {
    yours: yours.slice(0, 6),
    your_skills,
    missing: missing.slice(0, 3),
    synced: true,
    client: setup.client,
    age_days: Math.max(0, Math.floor((now.getTime() - Date.parse(setup.synced_at)) / DAY_MS)),
    items: setup.items.length,
  };
}
