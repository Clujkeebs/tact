import { isGuest } from "../auth/guest";
import { createHmac } from "node:crypto";
import { keyPepper } from "../env";
import type { Store } from "../store/types";
import { cleanText, cutText, sameProblem, SAME_PROBLEM, words } from "./memory";

/**
 * Shared lessons: what one account's agent learned the hard way helps every other account.
 *
 * When a finish reports a problem with its fix, a scrubbed copy goes into one table all accounts
 * share. start shows another account a shared lesson only after at least MIN_ACCOUNTS different
 * accounts reported the same problem, so a lesson unique to one person's project is never shown to
 * anyone else. What is kept:
 *
 * - the lesson text after scrub(): no email addresses, links, file paths, IP addresses, keys,
 *   tokens or long ids;
 * - the kind of work (bugfix, feature, ...);
 * - for each reporting account, a one-way code (HMAC of the account id with the server pepper),
 *   only so the same account is not counted twice. It cannot be turned back into the account.
 *
 * No account id, email, project name or request text is stored. An account can stop contributing
 * and stop seeing shared lessons at any time (setSharing). Self-hosted copies share only between
 * their own accounts.
 */

const TABLE_KEY = "learn:commons:v1";
const optOutKey = (userId: string) => `learn:commons:v1:optout:u:${userId}`;
const TTL_SECONDS = 60 * 60 * 24 * 365;
/** Accounts that must report the same problem before others are shown it. */
export const MIN_ACCOUNTS = 2;
/** Entries kept; the least reported and oldest go first. */
const TABLE_MAX = 500;
/** Codes kept per entry: enough to count accounts, few enough to stay small. */
const CODES_MAX = 25;
const TEXT_MAX = 300;

export interface SharedLesson {
  text: string;
  kind: string;
  /** One-way account codes, at most CODES_MAX. */
  codes: string[];
  /** The code of the account whose wording `text` is, so deleting that account removes its words. */
  by: string;
  /** Times reported, across all accounts. */
  seen: number;
  first_at: string;
  last_at: string;
}

const REDACTIONS: [RegExp, string][] = [
  [/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, "[email]"],
  [/\b(?:https?|wss?|ftp|file):\/\/\S+/gi, "[link]"],
  [/\bwww\.\S+/gi, "[link]"],
  [/\b(?:\d{1,3}\.){3}\d{1,3}(?::\d+)?\b/g, "[ip]"],
  // Keys and tokens: known prefixes, then anything long, mixed and unbroken.
  [/\b(?:sk|pk|rk|tct|ghp|gho|ghs|github_pat|xox[abprs]|AKIA|AIza|eyJ)[\w-]{8,}/g, "[secret]"],
  [/\b(?=[\w-]*\d)(?=[\w-]*[a-zA-Z])[\w-]{24,}\b/g, "[id]"],
  [/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, "[id]"],
  // Paths that name a person or a machine: home folders and absolute Windows paths.
  [/(?:~|\/Users|\/home|\/root)\/[^\s,;:)]+/g, "[path]"],
  [/\b[A-Z]:\\[^\s,;)]+/g, "[path]"],
  [/\b\d{7,}\b/g, "[number]"],
];

/** The lesson with anything that could point to a person, a machine or a secret taken out. */
export function scrub(text: string): string {
  let out = cleanText(text);
  for (const [pattern, mark] of REDACTIONS) out = out.replace(pattern, mark);
  return cutText(out, TEXT_MAX);
}

/** Worth sharing: a solved lesson that still says something once scrubbed. */
export function shareable(text: string): boolean {
  if (!/^When\s.+\.\sFix:\s.+/i.test(text)) return false;
  const marks = (text.match(/\[(?:email|link|ip|secret|id|path|number)\]/g) ?? []).length;
  return words(text).length >= 5 && marks <= 2;
}

export function accountCode(userId: string): string {
  return createHmac("sha256", keyPepper()).update(`commons:${userId}`).digest("hex").slice(0, 16);
}

async function readTable(store: Store): Promise<SharedLesson[]> {
  try {
    const value = (await store.cacheGet(TABLE_KEY))?.output;
    return Array.isArray(value) ? (value as SharedLesson[]) : [];
  } catch (error) {
    console.warn("[tact] shared lessons unavailable", error);
    return [];
  }
}

/** Whether this account shares lessons and sees shared ones. On unless the account turned it off. */
export async function sharingEnabled(store: Store, userId: string): Promise<boolean> {
  try {
    return (await store.cacheGet(optOutKey(userId)))?.output !== true;
  } catch {
    // Unknown is treated as off: nothing is shared without a known yes.
    return false;
  }
}

export async function setSharing(store: Store, userId: string, enabled: boolean): Promise<void> {
  await store.cacheSet({ key: optOutKey(userId), tool: "commons", output: enabled ? false : true, ttlSeconds: TTL_SECONDS * 10 });
}

/**
 * Add a solved lesson to the shared table. Counted, not duplicated, when another report already
 * describes the same problem. Returns true when it was counted. Never throws.
 */
export async function contributeLesson(
  store: Store,
  userId: string,
  input: { text: string; kind: string; now?: Date },
): Promise<boolean> {
  try {
    if (!(await sharingEnabled(store, userId))) return false;
    const text = scrub(input.text);
    if (!shareable(text)) return false;
    // One person could make many guests, and a lesson is shown once two accounts report it.
    const author = await store.getUserById(userId);
    if (author && isGuest(author.email)) return false;
    const now = (input.now ?? new Date()).toISOString();
    const code = accountCode(userId);
    const table = await readTable(store);

    let best: SharedLesson | undefined;
    let score = 0;
    for (const entry of table) {
      const similarity = sameProblem(text, entry.text);
      if (similarity >= SAME_PROBLEM && similarity > score) {
        best = entry;
        score = similarity;
      }
    }
    if (best) {
      best.seen += 1;
      best.last_at = now;
      if (!best.codes.includes(code) && best.codes.length < CODES_MAX) best.codes.push(code);
      // The wording a second account confirmed with the fuller fix is kept.
      if (text.length > best.text.length && best.codes.length >= MIN_ACCOUNTS) {
        best.text = text;
        best.by = code;
      }
    } else {
      table.push({ text, kind: input.kind, codes: [code], by: code, seen: 1, first_at: now, last_at: now });
    }
    if (table.length > TABLE_MAX) {
      table.sort((a, b) => b.codes.length - a.codes.length || b.seen - a.seen || b.last_at.localeCompare(a.last_at));
      table.length = TABLE_MAX;
    }
    await store.cacheSet({ key: TABLE_KEY, tool: "commons", output: table, ttlSeconds: TTL_SECONDS });
    return true;
  } catch (error) {
    console.warn("[tact] shared lesson not recorded", error);
    return false;
  }
}

/**
 * Shared lessons for this request: reported by MIN_ACCOUNTS or more accounts, none of them this one
 * (it already has its own copy), sharing at least two words with the request; the kind of work and
 * how many accounts saw it break ties. Empty when the account turned sharing off.
 */
export async function sharedLessonsFor(store: Store, userId: string, query: string, kind: string, limit = 3): Promise<string[]> {
  try {
    if (!(await sharingEnabled(store, userId))) return [];
    const queryWords = new Set(words(query));
    if (queryWords.size === 0) return [];
    const code = accountCode(userId);
    const table = await readTable(store);
    return table
      .filter((entry) => entry.codes.length >= MIN_ACCOUNTS && !entry.codes.includes(code))
      .map((entry) => ({ entry, hits: words(entry.text).filter((word) => queryWords.has(word)).length }))
      .filter(({ hits }) => hits >= 2)
      .map(({ entry, hits }) => ({ entry, score: hits * 10 + (entry.kind === kind ? 3 : 0) + Math.min(entry.codes.length, 10) }))
      .sort((a, b) => b.score - a.score)
      .slice(0, limit)
      .map(({ entry }) => `${entry.text} (seen by ${entry.codes.length} Tact users)`);
  } catch (error) {
    console.warn("[tact] shared lessons not read", error);
    return [];
  }
}

/**
 * Take an account out of the shared lessons (account deletion): its code is removed from every
 * entry, and an entry is deleted when only it reported the problem or when the stored wording is
 * its own (another account's report of the same problem adds it back in that account's words).
 * Its sharing setting is cleared. Returns how many entries it had reported.
 */
export async function clearAccountFromCommons(store: Store, userId: string): Promise<number> {
  const code = accountCode(userId);
  const table = await readTable(store);
  let touched = 0;
  const kept: SharedLesson[] = [];
  for (const entry of table) {
    if (!entry.codes.includes(code)) {
      kept.push(entry);
      continue;
    }
    touched += 1;
    const codes = entry.codes.filter((other) => other !== code);
    if (codes.length > 0 && entry.by !== code) kept.push({ ...entry, codes });
  }
  if (touched > 0) await store.cacheSet({ key: TABLE_KEY, tool: "commons", output: kept, ttlSeconds: TTL_SECONDS });
  await store.cacheSet({ key: optOutKey(userId), tool: "commons", output: false, ttlSeconds: 1 });
  return touched;
}
