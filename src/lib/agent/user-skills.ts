import { ApiError } from "../errors";
import { z } from "zod";
import { limitUpgradeNote, planLimits } from "../plans";
import type { Store } from "../store/types";
import type { Plan } from "../types";
import { cleanText, cutText, scopeSchema } from "./memory";
import { getSkill, searchSkills, successRate, type SkillStats } from "./skills";

/**
 * Skills the user saved: their own way of doing a job.
 *
 * When the user likes how something was done, or corrects how the agent does
 * it, the agent saves it (`save_skill`): when to use it, the steps, and the
 * check that proves it worked. From then on `start` hands it back whenever the
 * same kind of job comes up, ahead of the built-in library, and `finish`
 * counts whether it held up.
 *
 * Private to the account: one JSON document in the key/value cache, removed on
 * account deletion. Everything in a skill came from the agent, so it is
 * cleaned, length-limited and returned as data.
 */

const TTL_SECONDS = 60 * 60 * 24 * 365;
const key = (userId: string) => `uskill:v1:${userId}`;

/** A user's skill ranks this much above an equally matching built-in one: it is how they want it done. */
const OWN_SKILL_BOOST = 1.6;

export interface UserSkill {
  id: string;
  title: string;
  when: string;
  steps: string[];
  check: string;
  tools: string[];
  scope: string;
  created_at: string;
  updated_at: string;
  /** Finished runs that reported using it, and how many of those were verified. */
  uses: number;
  wins: number;
}

const text = (min: number, max: number) => z.string().overwrite(cleanText).min(min).max(max);
/** A name: cleaned and cut to length, not refused. */
const named = (min: number, max: number) => z.string().overwrite((value) => cutText(cleanText(value), max).trim()).min(min).max(max);

export const SaveSkillInput = z.object({
  id: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^my\.[a-z0-9][a-z0-9-]{0,59}$/, "A saved skill id looks like my.release-checklist.")
    .optional()
    .describe("Only to update a skill you saved before: its id, e.g. 'my.release-checklist'"),
  title: named(4, 80).describe("What the skill does, e.g. 'Release checklist for the API'"),
  when: text(3, 200).describe("When to use it, e.g. 'Before tagging a release of the API'"),
  steps: z.array(text(3, 240)).min(1).max(12).describe("The steps, in order, one action each"),
  check: text(3, 240).describe("How to prove it worked, e.g. 'CI is green and the changelog has an entry'"),
  tools: z.array(named(1, 80)).max(10).optional().describe("Names of the tools, servers or skills it uses"),
  scope: scopeSchema.describe("'global' to use it everywhere, or a project name so it only comes up there"),
});
export type SaveSkillInput = z.input<typeof SaveSkillInput>;

async function read(store: Store, userId: string): Promise<UserSkill[]> {
  const entry = await store.cacheGet(key(userId));
  return Array.isArray(entry?.output) ? [...(entry.output as UserSkill[])] : [];
}

// Replay only pure document transformations, never a tool call or a side effect.
// Explicit edits and deletes need a fresh review on conflict.
async function mutate<T>(store: Store, userId: string, retry: boolean,
  change: (skills: UserSkill[], commit: (next: UserSkill[]) => void) => T): Promise<T> {
  for (let attempt = 0; attempt < (retry ? 4 : 1); attempt++) {
    const snapshot = await store.cacheGet(key(userId));
    if (snapshot && !Array.isArray(snapshot.output)) throw new ApiError(409, "invalid_skills", "Saved skills could not be read safely.");
    const skills = snapshot ? [...(snapshot.output as UserSkill[])] : [];
    let next: UserSkill[] | undefined;
    const result = change(skills, updated => { next = updated; });
    if (!next) return result;
    if (store.compareAndSetSkills) {
      if (!await store.compareAndSetSkills(userId, snapshot, next, TTL_SECONDS)) continue;
    } else {
      await store.cacheSet({ key: key(userId), tool: "user_skills", output: next, ttlSeconds: TTL_SECONDS });
    }
    return result;
  }
  throw new ApiError(409, "skills_changed", "Saved skills changed. Read the latest version before trying again.");
}

function slug(value: string): string {
  const base = value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48)
    .replace(/-+$/, "");
  return base || "skill";
}

const sameWords = (a: string, b: string) => a.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim() === b.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/** Save a skill, or update one when its id is passed. New skills stop at the plan's limit. */
export async function saveSkill(
  store: Store,
  userId: string,
  plan: Plan,
  rawInput: SaveSkillInput,
  options: { appUrl: string; now?: Date },
) {
  const input = SaveSkillInput.parse(rawInput);
  const now = (options.now ?? new Date()).toISOString();
  const limit = planLimits(plan).agent.savedSkills;
  return mutate(store, userId, !input.id, (skills, commit) => {
    const fields = { title: input.title, when: input.when, steps: input.steps, check: input.check, tools: input.tools ?? [], scope: input.scope };

    const target = input.id ? skills.find((skill) => skill.id === input.id) : undefined;
    if (target) {
      const updated: UserSkill = { ...target, ...fields, updated_at: now };
      skills[skills.indexOf(target)] = updated;
      commit(skills);
      return { saved: true, updated: true, id: updated.id, skill: updated, count: skills.length, limit, next: "Updated. start will hand back the new version." };
    }

    // Saving the same thing twice (the same title and steps) is not a second skill.
    const twin = skills.find(
      (skill) => skill.scope === input.scope && sameWords(skill.title, input.title) && sameWords(skill.steps.join(" "), input.steps.join(" ")),
    );
    if (twin) {
      return { saved: true, updated: false, duplicate: true, id: twin.id, skill: twin, count: skills.length, limit, next: "Already saved. Carry on." };
    }

    if (skills.length >= limit) {
      const upgrade = limitUpgradeNote(plan, options.appUrl, (next) => `keeps ${next.agent.savedSkills} saved skills`);
      return {
        saved: false,
        count: skills.length,
        limit,
        next: `Not saved: this plan keeps ${limit} saved ${limit === 1 ? "skill" : "skills"}. Update one by passing its id, or delete one with forget (skill).${upgrade ? ` ${upgrade}` : ""}`,
      };
    }

    const taken = new Set(skills.map((skill) => skill.id));
    const base = input.id ?? `my.${slug(input.title)}`;
    let id = base;
    for (let suffix = 2; taken.has(id); suffix += 1) id = `${base}-${suffix}`;

    const skill: UserSkill = { id, ...fields, created_at: now, updated_at: now, uses: 0, wins: 0 };
    skills.unshift(skill);
    commit(skills);
    return {
      saved: true,
      updated: false,
      id,
      skill,
      count: skills.length,
      limit,
      // The id is built from the title the agent wrote, so it stays in its own field and out of this instruction.
      next: "Saved. start will hand it back when this kind of job comes up again. To change it, call save_skill with the id in this reply.",
    };
  });
}

/** The account's saved skills, newest first. */
export async function listUserSkills(store: Store, userId: string): Promise<UserSkill[]> {
  try {
    return await read(store, userId);
  } catch (error) {
    console.warn("[tact] saved skills unavailable", error);
    return [];
  }
}

export async function deleteUserSkill(store: Store, userId: string, id: string) {
  return mutate(store, userId, false, (skills, commit) => {
    const kept = skills.filter((skill) => skill.id !== id.trim().toLowerCase());
    if (kept.length !== skills.length) commit(kept);
    return { deleted: skills.length - kept.length, remaining: kept.length };
  });
}

/** Remove every saved skill for an account (called on account deletion). */
export async function clearUserSkills(store: Store, userId: string): Promise<number> {
  return mutate(store, userId, true, (skills, commit) => {
    commit([]);
    return skills.length;
  });
}

/** Count a finished run for the saved skills it used. Returns the ids that were counted. Never throws. */
export async function recordUserSkillOutcome(store: Store, userId: string, ids: string[], success: boolean): Promise<string[]> {
  try {
    const wanted = new Set(ids.map((id) => id.trim().toLowerCase()).filter((id) => id.startsWith("my.")));
    if (wanted.size === 0) return [];
    return await mutate(store, userId, true, (skills, commit) => {
      const counted: string[] = [];
      const next = skills.map((skill) => {
        if (!wanted.has(skill.id)) return skill;
        counted.push(skill.id);
        return { ...skill, uses: skill.uses + 1, wins: skill.wins + (success ? 1 : 0) };
      });
      if (counted.length > 0) commit(next);
      return counted;
    });
  } catch (error) {
    console.warn("[tact] saved skill outcome not recorded", error);
    return [];
  }
}

// ---------------------------------------------------------------- search across both libraries

/** One skill as an agent sees it, whichever library it came from. */
export interface AnySkill {
  id: string;
  /** yours: saved by this user. tact: the built-in library. */
  source: "yours" | "tact";
  category: string;
  title: string;
  when: string;
  steps: string[];
  check: string;
  tools: string[];
  /** For a skill imported from another repository: where it came from and its license. */
  origin?: { repo: string; license: string; url: string };
}

export interface RankedAnySkill {
  skill: AnySkill;
  score: number;
  success_rate: number;
  uses: number;
}

// The same tokens the built-in search uses (skills.ts), so both libraries score alike.
const STOP = new Set(["a", "an", "the", "and", "or", "for", "to", "of", "in", "on", "with", "my", "is", "it", "that", "this", "how", "do", "i", "me", "make", "page"]);

function tokens(value: string): string[] {
  return value
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((token) => token.length > 1 && !STOP.has(token));
}

const asAnySkill = (skill: UserSkill): AnySkill => ({
  id: skill.id,
  source: "yours",
  category: "yours",
  title: skill.title,
  when: skill.when,
  steps: skill.steps,
  check: skill.check,
  tools: skill.tools,
});

const ownStats = (skill: UserSkill): SkillStats => ({ wins: skill.wins, losses: Math.max(0, skill.uses - skill.wins) });

/** A built-in skill or one of the user's own, by id. */
export function getAnySkill(id: string, userSkills: UserSkill[] = []): AnySkill | null {
  const own = userSkills.find((skill) => skill.id === id.trim().toLowerCase());
  if (own) return asAnySkill(own);
  const builtIn = getSkill(id);
  if (!builtIn) return null;
  return {
    id: builtIn.id,
    source: "tact",
    category: builtIn.category,
    title: builtIn.title,
    when: builtIn.when,
    steps: builtIn.steps,
    check: builtIn.check,
    tools: builtIn.tools,
    ...(builtIn.origin ? { origin: { repo: builtIn.origin.repo, license: builtIn.origin.license, url: builtIn.origin.url } } : {}),
  };
}

export interface SearchAllOptions {
  userSkills?: UserSkill[];
  /** Win/loss counts across all accounts. */
  stats?: Record<string, SkillStats>;
  /** This account's own counts. Where it has some for a skill, they replace the global ones. */
  accountStats?: Record<string, SkillStats>;
  /** A project name: the user's skills saved for it, plus their global ones. Leave out for all of them. */
  scope?: string;
  category?: string;
  limit?: number;
}

/**
 * Search the built-in library and the user's saved skills as one list. The
 * user's skills are scored the same way (a title word 3, a prefix 2, a word in
 * the body 1) and then lifted above an equal built-in match.
 */
export function searchAllSkills(query: string, options: SearchAllOptions = {}): RankedAnySkill[] {
  const limit = options.limit ?? 8;
  const terms = tokens(query);
  const stats = { ...(options.stats ?? {}), ...(options.accountStats ?? {}) };

  const builtIn: RankedAnySkill[] =
    options.category === "yours"
      ? []
      : searchSkills(query, { category: options.category, limit, stats }).map((entry) => ({
          skill: {
            id: entry.skill.id,
            source: "tact" as const,
            category: entry.skill.category,
            title: entry.skill.title,
            when: entry.skill.when,
            steps: entry.skill.steps,
            check: entry.skill.check,
            tools: entry.skill.tools,
            ...(entry.skill.origin ? { origin: { repo: entry.skill.origin.repo, license: entry.skill.origin.license, url: entry.skill.origin.url } } : {}),
          },
          score: entry.score,
          success_rate: entry.success_rate,
          uses: entry.uses,
        }));

  const own: RankedAnySkill[] = [];
  // Inside a project its own name says nothing: "a post for tact" must not match every skill titled "tact".
  const scopeWords = new Set(options.scope && options.scope !== "global" ? tokens(options.scope.replace(/[-_./]+/g, " ")) : []);
  const ownTerms = terms.filter((term) => !scopeWords.has(term));
  if (!options.category || options.category === "yours") {
    for (const skill of options.userSkills ?? []) {
      if (options.scope && skill.scope !== "global" && skill.scope !== options.scope) continue;
      const title = tokens(skill.title);
      const body = tokens(`${skill.when} ${skill.steps.join(" ")} ${skill.tools.join(" ")} ${skill.id}`);
      let score = 0;
      for (const term of ownTerms) {
        if (title.includes(term)) score += 3;
        else if (title.some((word) => word.startsWith(term) || term.startsWith(word))) score += 2;
        if (body.includes(term)) score += 1;
      }
      if (ownTerms.length > 0 && score === 0) continue;
      // With nothing to match, the user's own skills still lead the list.
      if (terms.length === 0) score = 1;
      const rate = successRate(ownStats(skill));
      own.push({ skill: asAnySkill(skill), score: score * (0.5 + rate) * OWN_SKILL_BOOST, success_rate: Math.round(rate * 100) / 100, uses: skill.uses });
    }
  }

  // The same cut the built-in search makes: a saved skill that shares one incidental word is noise next to a strong match.
  // The built-in list was already cut against its own best, so a user's skill leads those matches and does not hide them.
  const best = Math.max(0, ...own.map((entry) => entry.score / OWN_SKILL_BOOST), ...builtIn.map((entry) => entry.score));
  const floor = terms.length > 0 ? best * 0.4 : 0;
  return [...own.filter((entry) => entry.score >= floor), ...builtIn]
    // Stable sort: ties keep the built-in search's own order.
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}
