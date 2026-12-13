import type { Store } from "../store/types";
import { getSkill, type SkillStats } from "./skills";

/**
 * Outcome learning for skills.
 *
 * When an agent finishes a mission step it reports which skills it used and
 * whether the step worked. Tact keeps a win/loss count per skill across all
 * accounts and uses it to reorder search results, so playbooks that keep
 * working rise and ones that keep failing sink. Nothing about the user's
 * project is stored: only skill ids and counts.
 *
 * Counts live in the store's key/value cache under one key with a long TTL.
 * Concurrent reports can occasionally lose an increment; for a ranking signal
 * that is an acceptable trade for needing no schema change.
 */

const KEY = "learn:skills:v1";
const TTL_SECONDS = 60 * 60 * 24 * 365;

export async function readSkillStats(store: Store): Promise<Record<string, SkillStats>> {
  try {
    const entry = await store.cacheGet(KEY);
    const value = entry?.output;
    if (value && typeof value === "object") return value as Record<string, SkillStats>;
  } catch (error) {
    console.warn("[tact] skill stats unavailable", error);
  }
  return {};
}

export async function recordSkillOutcome(store: Store, skillIds: string[], success: boolean): Promise<string[]> {
  const known = [...new Set(skillIds)].filter((id) => getSkill(id)).slice(0, 10);
  if (known.length === 0) return [];
  const stats = await readSkillStats(store);
  for (const id of known) {
    const current = stats[id] ?? { wins: 0, losses: 0 };
    stats[id] = success ? { ...current, wins: current.wins + 1 } : { ...current, losses: current.losses + 1 };
  }
  try {
    await store.cacheSet({ key: KEY, tool: "skill_learning", output: stats, ttlSeconds: TTL_SECONDS });
  } catch (error) {
    console.warn("[tact] skill stats not saved", error);
    return [];
  }
  return known;
}
