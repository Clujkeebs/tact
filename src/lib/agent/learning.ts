import type { Store } from "../store/types";
import { getSkill, type SkillStats } from "./skills";

/**
 * Outcome learning for skills.
 *
 * When an agent finishes a mission step or a run it reports which skills it
 * used and whether the work held up. Tact keeps two win/loss tables:
 *
 * - one across all accounts, so playbooks that keep working rise for everyone
 *   and ones that keep failing sink;
 * - one per account, so the ranking adapts to this user's own work. When an
 *   account has its own counts, they are the ones its searches use.
 *
 * Nothing about the user's project is stored: only skill ids and counts.
 *
 * Counts live in the store's key/value cache with a long TTL. Concurrent
 * reports can occasionally lose an increment; for a ranking signal that is an
 * acceptable trade for needing no schema change.
 */

const GLOBAL_KEY = "learn:skills:v1";
const accountKey = (userId: string) => `learn:skills:v1:u:${userId}`;
const TTL_SECONDS = 60 * 60 * 24 * 365;

async function readTable(store: Store, key: string): Promise<Record<string, SkillStats>> {
  try {
    const entry = await store.cacheGet(key);
    const value = entry?.output;
    if (value && typeof value === "object" && !Array.isArray(value)) return { ...(value as Record<string, SkillStats>) };
  } catch (error) {
    console.warn("[tact] skill stats unavailable", error);
  }
  return {};
}

/** Add one win or loss per skill to a table. False when the write failed; never throws. */
async function bump(store: Store, key: string, ids: string[], success: boolean): Promise<boolean> {
  const stats = await readTable(store, key);
  for (const id of ids) {
    const current = stats[id] ?? { wins: 0, losses: 0 };
    stats[id] = success ? { ...current, wins: current.wins + 1 } : { ...current, losses: current.losses + 1 };
  }
  try {
    await store.cacheSet({ key, tool: "skill_learning", output: stats, ttlSeconds: TTL_SECONDS });
    return true;
  } catch (error) {
    console.warn("[tact] skill stats not saved", error);
    return false;
  }
}

/** Win/loss counts across all accounts. */
export async function readSkillStats(store: Store): Promise<Record<string, SkillStats>> {
  return readTable(store, GLOBAL_KEY);
}

/** This account's own win/loss counts. Empty until it has reported an outcome. */
export async function readAccountSkillStats(store: Store, userId: string): Promise<Record<string, SkillStats>> {
  return readTable(store, accountKey(userId));
}

/**
 * Reports of one skill after which an account's outcomes stop moving the table
 * every account shares. Its own table keeps counting, and that is the one its
 * searches use. The run and mission tokens are unsigned, so without this limit
 * one account could decide the shared ranking by reporting a skill over and over.
 */
const SHARED_REPORTS_PER_SKILL = 20;

const reports = (stats: SkillStats | undefined) => (stats?.wins ?? 0) + (stats?.losses ?? 0);

/**
 * Count an outcome for built-in skills, in the global table and, when the
 * account is known, in its own. Returns the ids that were counted.
 */
export async function recordSkillOutcome(store: Store, skillIds: string[], success: boolean, userId?: string): Promise<string[]> {
  const known = [...new Set(skillIds)].filter((id) => getSkill(id)).slice(0, 10);
  if (known.length === 0) return [];
  if (!userId) return (await bump(store, GLOBAL_KEY, known, success)) ? known : [];
  const before = await readTable(store, accountKey(userId));
  const shared = known.filter((id) => reports(Object.hasOwn(before, id) ? before[id] : undefined) < SHARED_REPORTS_PER_SKILL);
  const global = shared.length > 0 ? await bump(store, GLOBAL_KEY, shared, success) : false;
  const own = await bump(store, accountKey(userId), known, success);
  return global || own ? known : [];
}

/** Remove an account's own counts (called on account deletion). Returns how many skills had counts. */
export async function clearAccountSkillStats(store: Store, userId: string): Promise<number> {
  const stats = await readTable(store, accountKey(userId));
  await store.cacheSet({ key: accountKey(userId), tool: "skill_learning", output: {}, ttlSeconds: TTL_SECONDS });
  return Object.keys(stats).length;
}
