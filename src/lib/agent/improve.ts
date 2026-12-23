import { createHash } from "node:crypto";
import { PostgresStore } from "../store/postgres";
import { SupabaseStore } from "../store/supabase";
import type { Store } from "../store/types";
import { scrub, type SharedLesson } from "./commons";
import { withAccountLock } from "./lock";
import { lessonText, SAME_PROBLEM, sameProblem } from "./memory";
import { MISSION_KINDS } from "./mission";
import { getSkill } from "./skills";

/**
 * How Tact improves itself from results.
 *
 * start offers skills and shared lessons. finish says what was used and how it went. This module
 * counts that, per kind of work, in three places:
 *
 * - one table per account, so the ranking fits this user's own work;
 * - one table for everyone, so what holds up rises for all and what is never used sinks;
 * - one table per week for everyone, which the owner's weekly review reads.
 *
 * What the shared tables hold: skill ids, kinds of work and domain names from fixed lists, a hash of
 * a lesson that already passed the commons scrub, and counts. No account id or code, no request,
 * no word of one.
 *
 * Writers. The account's own table is written under the account's lock, which finish already holds.
 * The shared tables have a queue of their own, and everything waiting is applied in one write, so a
 * burst of finishes in one process costs a few writes and loses nothing. Two processes can still
 * read the same shared table and write one after the other: the first one's batch is then lost.
 * Counts can only come out too low, never too high, and a later finish does not repair them. An
 * account's own table is not affected, unless that same account finishes in two processes at once.
 */

const CROWD_KEY = "learn:improve:v1";
const ownKey = (userId: string) => `learn:improve:v1:u:${userId}`;
const weekKey = (week: string) => `learn:improve:v1:week:${week}`;
/** The table commons.ts keeps. Read only, and only for text that is already public to other accounts. */
const COMMONS_KEY = "learn:commons:v1";
const DAY = 86_400_000;
const TTL_SECONDS = 60 * 60 * 24 * 365;

export const IMPROVE_LIMITS = {
  /** Accounts that must have reported on something before it moves anyone else's ranking. */
  accounts: 3,
  /** Reports of one skill in one kind of work that one account adds to the shared table, per quarter. */
  perAccountQuarter: 6,
  /** The same, for one week's table. */
  perAccountWeek: 3,
  runsPerAccountWeek: 10,
  gapsPerAccountWeek: 3,
  /** Reports of one shared lesson that one account adds, ever. */
  perAccountLesson: 3,
  /** Below this weight a shared lesson is no longer shown. */
  lessonFloor: 0.35,
  /** Finished weeks kept for the review. */
  weeks: 12,
  findings: 10,
  ownRows: 1000,
  ownLessons: 300,
  crowdRows: 2000,
  crowdLessons: 500,
} as const;

export interface Counts {
  offered: number;
  used: number;
  /** Offered, and the agent named the skills it used without this one. Saying nothing is not ignoring. */
  ignored: number;
  won: number;
  lost: number;
}
export interface CrowdRow extends Counts { accounts: number }
interface OwnRow extends Counts { given: number; given_week: number; known: number }
export interface LessonRow { clean: number; hit: number; accounts: number }
export interface KindRow { runs: number; done: number; proven: number; accounts: number }
export interface GapRow { count: number; accounts: number }

type Rows<T> = Record<string, Record<string, T>>;
export interface CrowdTable { offers: Rows<CrowdRow>; lessons: Record<string, LessonRow> }
export interface OwnTable {
  week: string;
  quarter: string;
  offers: Rows<OwnRow>;
  lessons: Record<string, LessonRow>;
  /** This week only: finished runs by kind, and gaps by kind and domain, so one account's share can be capped. */
  runs: Record<string, number>;
  gaps: Record<string, number>;
}
export interface WeekTable {
  /** The Monday the week starts on, UTC. */
  week: string;
  accounts: number;
  /** Finishes with offered skills that said which were used, and those that did not. */
  said: number;
  silent: number;
  kinds: Record<string, KindRow>;
  offers: Rows<CrowdRow>;
  lessons: Record<string, LessonRow>;
  gaps: Rows<GapRow>;
}
export interface Improvement { crowd: CrowdTable; own: OwnTable }

// ---------------------------------------------------------------- what is stored

/** Rows are stored as plain lists of numbers in this order: a start reads the whole table, so it stays small. */
const COUNTS = ["offered", "used", "ignored", "won", "lost"] as const;
const CROWD_FIELDS = [...COUNTS, "accounts"] as const;
const OWN_FIELDS = [...COUNTS, "given", "given_week", "known"] as const;
const LESSON_FIELDS = ["clean", "hit", "accounts"] as const;
const KIND_FIELDS = ["runs", "done", "proven", "accounts"] as const;
const GAP_FIELDS = ["count", "accounts"] as const;

const isRecord = (value: unknown): value is Record<string, unknown> => !!value && typeof value === "object" && !Array.isArray(value);
const count = (value: unknown) => (typeof value === "number" && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0);
const get = <T>(table: Record<string, T>, key: string): T | undefined => (Object.hasOwn(table, key) ? table[key] : undefined);

function unpackRow<F extends string>(value: unknown, fields: readonly F[]): Record<F, number> {
  const list = Array.isArray(value) ? value : [];
  return Object.fromEntries(fields.map((field, index) => [field, count(list[index])])) as Record<F, number>;
}
function unpackRows<F extends string>(value: unknown, fields: readonly F[]): Record<string, Record<F, number>> {
  if (!isRecord(value)) return {};
  return Object.fromEntries(Object.entries(value).filter(([, row]) => Array.isArray(row)).map(([key, row]) => [key, unpackRow(row, fields)]));
}
function unpackKinds<F extends string>(value: unknown, fields: readonly F[]): Rows<Record<F, number>> {
  if (!isRecord(value)) return {};
  return Object.fromEntries(Object.entries(value).filter(([kind]) => isKind(kind)).map(([kind, rows]) => [kind, unpackRows(rows, fields)]));
}
const packRows = <F extends string>(rows: Record<string, Record<F, number>>, fields: readonly F[]) =>
  Object.fromEntries(Object.entries(rows).map(([key, row]) => [key, fields.map((field) => row[field])]));
const packKinds = <F extends string>(kinds: Rows<Record<F, number>>, fields: readonly F[]) =>
  Object.fromEntries(Object.entries(kinds).map(([kind, rows]) => [kind, packRows(rows, fields)]));
const numbers = (value: unknown): Record<string, number> => (isRecord(value) ? Object.fromEntries(Object.entries(value).map(([key, n]) => [key, count(n)])) : {});
const label = (value: unknown) => (typeof value === "string" ? value.slice(0, 10) : "");

const isKind = (kind: string): boolean => (MISSION_KINDS as readonly string[]).includes(kind);

function readCrowd(output: unknown): CrowdTable {
  const saved = isRecord(output) ? output : {};
  return { offers: unpackKinds(saved.offers, CROWD_FIELDS), lessons: unpackRows(saved.lessons, LESSON_FIELDS) };
}
function readOwn(output: unknown): OwnTable {
  const saved = isRecord(output) ? output : {};
  return {
    week: label(saved.week),
    quarter: label(saved.quarter),
    offers: unpackKinds(saved.offers, OWN_FIELDS),
    lessons: unpackRows(saved.lessons, LESSON_FIELDS),
    runs: numbers(saved.runs),
    gaps: numbers(saved.gaps),
  };
}
function readWeek(week: string, output: unknown): WeekTable {
  const saved = isRecord(output) ? output : {};
  return {
    week,
    accounts: count(saved.accounts),
    said: count(saved.said),
    silent: count(saved.silent),
    kinds: Object.fromEntries(Object.entries(unpackRows(saved.kinds, KIND_FIELDS)).filter(([kind]) => isKind(kind))),
    offers: unpackKinds(saved.offers, CROWD_FIELDS),
    lessons: unpackRows(saved.lessons, LESSON_FIELDS),
    gaps: unpackKinds(saved.gaps, GAP_FIELDS),
  };
}

export const emptyImprovement = (): Improvement => ({ crowd: readCrowd(null), own: readOwn(null) });

const save = (store: Store, key: string, output: unknown, ttlSeconds = TTL_SECONDS) => store.cacheSet({ key, tool: "improve", output, ttlSeconds });

/** The Monday of a date's week, UTC. */
export function weekOf(date: Date): string {
  const day = Math.floor(date.getTime() / DAY);
  // Day 0 was a Thursday, so day 4 was a Monday.
  return new Date((day - ((((day - 4) % 7) + 7) % 7)) * DAY).toISOString().slice(0, 10);
}
const quarterOf = (date: Date) => `${date.getUTCFullYear()}-Q${Math.floor(date.getUTCMonth() / 3) + 1}`;

// ---------------------------------------------------------------- reading, for start

/** How old the copy of the shared table in memory may be before a start refreshes it in the background. */
const FRESH_MS = 60_000;
/** A background read that has not come back by now was dropped with its request, and is asked again. */
const GIVE_UP_MS = 15_000;
interface Copy { table: CrowdTable; at: number; loading: number }
/** One copy per database. getStore makes a new object per request for a hosted database, and a process has one database. */
const copies = new WeakMap<object, Copy>();
const copyKey = (store: Store): object => (store instanceof PostgresStore || store instanceof SupabaseStore ? store.constructor : store);

function crowdFromMemory(store: Store): CrowdTable {
  const at = copyKey(store);
  const copy = copies.get(at) ?? { table: readCrowd(null), at: 0, loading: 0 };
  copies.set(at, copy);
  const began = Date.now();
  if (began - copy.at > FRESH_MS && began - copy.loading > GIVE_UP_MS) {
    copy.loading = began;
    const asked = copy.at;
    void Promise.resolve()
      .then(() => store.cacheGet(CROWD_KEY))
      .then((entry) => {
        // A finish may have written a newer table while this read was on its way.
        if (copy.at !== asked) return;
        copy.table = readCrowd(entry?.output);
        copy.at = Date.now();
      })
      .catch((error) => console.warn("[tact] shared ranking unavailable", error))
      .finally(() => {
        if (copy.loading === began) copy.loading = 0;
      });
  }
  return copy.table;
}

/**
 * What start ranks with. Waits for one read, the account's own table: put it in start's Promise.all.
 * The shared table comes from memory and is refreshed behind the start at most once a minute, so
 * the first start after a deploy may rank without it. Never throws.
 */
export async function readImprovement(store: Store, userId: string): Promise<Improvement> {
  crowdFromMemory(store);
  let own = readOwn(null);
  try {
    own = readOwn((await store.cacheGet(ownKey(userId)))?.output);
  } catch (error) {
    console.warn("[tact] own ranking unavailable", error);
  }
  return { crowd: crowdFromMemory(store), own };
}

/** Both tables straight from the store, for tests and tools that must see the last write. */
export async function readImprovementNow(store: Store, userId: string): Promise<Improvement> {
  const [crowd, own] = await Promise.all([store.cacheGet(CROWD_KEY), store.cacheGet(ownKey(userId))]);
  return { crowd: readCrowd(crowd?.output), own: readOwn(own?.output) };
}

// ---------------------------------------------------------------- ranking

/**
 * Small numbers. A share of 1 in 1 is not 100%. Each rate is a Beta posterior mean: the prior is
 * the average for that kind of work, held as if it had already been seen CROWD_PRIOR times, so a
 * skill with no reports is exactly average and a few reports move it a little. The crowd's rate is
 * then the prior for the account's own, held as OWN_PRIOR reports: with seven of its own, the
 * account outweighs everyone else. A mean is used here because ranking needs one smooth number.
 * The weekly review, which proposes to rewrite or remove, uses a Wilson range instead and speaks
 * only when even the kind end of the range is bad.
 */
const CROWD_PRIOR = 8;
const OWN_PRIOR = 6;
/** The kind's average is itself held near a half until there are reports, and never leaves this range. */
const POOL_PRIOR = 20;
const between = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

const noCounts = (): Counts => ({ offered: 0, used: 0, ignored: 0, won: 0, lost: 0 });
function add(into: Counts, row: Counts) {
  for (const field of COUNTS) into[field] += row[field];
}

interface Pool { use: number; win: number }

/** The average share used and share won over everything the crowd reported in a kind (or in all of them). */
function poolOf(crowd: CrowdTable, kind: string | undefined): Pool {
  const sum = noCounts();
  for (const [name, rows] of Object.entries(crowd.offers)) {
    if (kind !== undefined && name !== kind) continue;
    for (const row of Object.values(rows)) if (row.accounts >= IMPROVE_LIMITS.accounts) add(sum, row);
  }
  return {
    use: between((sum.used + POOL_PRIOR / 2) / (sum.used + sum.ignored + POOL_PRIOR), 0.25, 0.75),
    win: between((sum.won + POOL_PRIOR / 2) / (sum.won + sum.lost + POOL_PRIOR), 0.25, 0.75),
  };
}

function rowsOf<T extends Counts>(table: Rows<T>, id: string, kind: string | undefined): T[] {
  const kinds = kind === undefined ? Object.keys(table) : [kind];
  return kinds.map((name) => get(get(table, name) ?? {}, id)).filter((row): row is T => row !== undefined);
}

export interface SkillEvidence {
  crowd: CrowdRow;
  own: Counts;
  use: number;
  win: number;
  /** What its place in the list is multiplied by: 1 for average or unknown, 0.4 at worst, 1.5 at best. */
  multiplier: number;
}

/** What is known about one skill in one kind of work, or over all kinds when none is given. */
export function skillEvidence(id: string, kind: string | undefined, { crowd, own }: Improvement, pool = poolOf(crowd, kind)): SkillEvidence {
  const everyone: CrowdRow = { ...noCounts(), accounts: 0 };
  const trusted = noCounts();
  for (const row of rowsOf(crowd.offers, id, kind)) {
    add(everyone, row);
    everyone.accounts = Math.max(everyone.accounts, row.accounts);
    // Fewer accounts than this and the crowd is one or two people: it says nothing to anyone else.
    if (row.accounts >= IMPROVE_LIMITS.accounts) add(trusted, row);
  }
  const mine = noCounts();
  for (const row of rowsOf(own.offers, id, kind)) add(mine, row);

  const rate = (yes: number, all: number, prior: number, weight: number) => (yes + weight * prior) / (all + weight);
  const use = rate(mine.used, mine.used + mine.ignored, rate(trusted.used, trusted.used + trusted.ignored, pool.use, CROWD_PRIOR), OWN_PRIOR);
  const win = rate(mine.won, mine.won + mine.lost, rate(trusted.won, trusted.won + trusted.lost, pool.win, CROWD_PRIOR), OWN_PRIOR);
  // Rounded, so a skill nobody reported on is exactly 1 and ties keep the order they came in.
  return { crowd: everyone, own: mine, use, win, multiplier: Math.round(between(1 + (use - pool.use) + (win - pool.win), 0.4, 1.5) * 1000) / 1000 };
}

export interface OfferCandidate {
  id: string;
  /** Keeps its place whatever the numbers say: the user's own skill, a layout, a service the job needs. */
  pinned?: boolean;
  /** The search score. Left out, the place in the list stands for how well it fits. */
  fit?: number;
}
export interface RankOptions {
  improvement: Improvement;
  /** Left out for a plain search, which has no kind of work: the counts of all kinds are added up. */
  kind?: string;
  /** Turns exploration on. The same run id always gives the same list. */
  runId?: string;
}

/** How many skills a start puts in front of the agent. The last of these places is the one a new skill can borrow. */
const SHOWN = 3;
/** One run in this many tries a new skill. */
const EXPLORE_ONE_IN = 8;
/** Offered fewer times than this, a skill is still new. Offered this often, the one it replaces is known. */
const NEW_UNDER = 10;
const RANK_MAX = 60;
const PLACE_COST = 0.07;

/** FNV-1a: a spread-out number from a run id, the same every time. */
function hash(text: string): number {
  let value = 0x811c9dc5;
  for (let index = 0; index < Math.min(text.length, 64); index += 1) value = Math.imul(value ^ text.charCodeAt(index), 0x01000193) >>> 0;
  return (value ^ (value >>> 15)) >>> 0;
}

/**
 * The same candidates, better order. Each one's fit is multiplied by its track record, so results
 * move a skill a few places and never put a poor match over a much better one. Items past
 * RANK_MAX keep their place at the end.
 *
 * Exploration: a ranking that only shows its winners never learns about anything else. In one run
 * of eight, picked by the run id and not at random, the third place goes to a skill that has hardly
 * been offered. The first two places are never touched, and nothing is tried while the skill in
 * third place is itself still new.
 */
export function rankOffers<T extends OfferCandidate>(items: readonly T[], { improvement, kind, runId }: RankOptions): T[] {
  const head = items.slice(0, RANK_MAX);
  if (head.length < 2) return [...items];
  const pool = poolOf(improvement.crowd, kind);
  const free = head
    .map((item, index) => {
      const evidence = skillEvidence(item.id, kind, improvement, pool);
      const fit = item.fit ?? Math.max(0.3, 1 - PLACE_COST * index);
      return { item, index, score: fit * evidence.multiplier, seen: evidence.crowd.offered + evidence.own.offered };
    })
    .filter(({ item }) => !item.pinned)
    .sort((a, b) => b.score - a.score || a.index - b.index);

  const pinnedShown = head.slice(0, SHOWN).filter((item) => item.pinned).length;
  const last = SHOWN - pinnedShown - 1;
  if (runId && last >= 0 && free.length > last && free[last].seen >= NEW_UNDER) {
    const roll = hash(runId);
    const fresh = roll % EXPLORE_ONE_IN === 0 ? free.slice(last + 1).filter((entry) => entry.seen < NEW_UNDER) : [];
    if (fresh.length > 0) {
      const pick = fresh[Math.floor(roll / EXPLORE_ONE_IN) % fresh.length];
      free.splice(free.indexOf(pick), 1);
      free.splice(last, 0, pick);
    }
  }
  let next = 0;
  return [...head.map((item) => (item.pinned ? item : free[next++].item)), ...items.slice(RANK_MAX)];
}

// ---------------------------------------------------------------- shared lessons

const SEEN_BY = / \(seen by \d+ Tact users\)$/;

/** A lesson's id: a hash of its shared wording. New wording is a new lesson and starts clean. */
export function lessonId(line: string): string {
  return createHash("sha256").update(line.replace(SEEN_BY, "")).digest("hex").slice(0, 12);
}

/** The share of runs that went clean after a lesson was shown, held at 0.6 as if four had been seen. */
export function lessonWeight(row: Pick<LessonRow, "clean" | "hit"> | undefined): number {
  const clean = row?.clean ?? 0;
  return (clean + 2.4) / (clean + (row?.hit ?? 0) + 4);
}

const crowdDropped = (row: LessonRow | undefined) => !!row && row.accounts >= IMPROVE_LIMITS.accounts && lessonWeight(row) < IMPROVE_LIMITS.lessonFloor;

/**
 * Which of the lines sharedLessonsFor returned to show, best first, and their ids for the run log.
 * A lesson that keeps failing the people it is shown to is dropped, for everyone once three accounts
 * said so, and for this account after two failures of its own and no success.
 */
export function pickSharedLessons(lines: readonly string[], { crowd, own }: Improvement, limit = 3): { lines: string[]; ids: string[] } {
  const kept = lines
    .slice(0, 20)
    .map((line, index) => {
      const id = lessonId(line);
      const row = get(crowd.lessons, id);
      const mine = get(own.lessons, id);
      return { line, id, index, weight: lessonWeight(row && row.accounts >= IMPROVE_LIMITS.accounts ? row : undefined), dropped: crowdDropped(row) || (!!mine && mine.hit >= 2 && mine.clean === 0) };
    })
    .filter((entry) => !entry.dropped)
    // Fit comes first: a lesson has to be clearly better to pass the one before it.
    .sort((a, b) => b.weight - b.index * 0.05 - (a.weight - a.index * 0.05) || a.index - b.index)
    .slice(0, limit);
  return { lines: kept.map((entry) => entry.line), ids: kept.map((entry) => entry.id) };
}

async function commonsTexts(store: Store): Promise<Map<string, string>> {
  const table = (await store.cacheGet(COMMONS_KEY))?.output;
  const texts = new Map<string, string>();
  for (const entry of Array.isArray(table) ? (table as Partial<SharedLesson>[]).slice(0, 1000) : []) {
    // Two accounts is the threshold commons.ts shows a lesson at.
    if (typeof entry?.text === "string" && Array.isArray(entry.codes) && entry.codes.length >= 2) texts.set(lessonId(entry.text), entry.text);
  }
  return texts;
}

// ---------------------------------------------------------------- gaps

/** What a request can be about when no skill fitted it. Only these names are ever stored. */
const DOMAIN_WORDS = {
  "web-pages": "landing homepage website webpage",
  ecommerce: "ecommerce storefront shopify woocommerce cart checkout",
  payments: "payment stripe paypal invoice refund",
  auth: "login signin signup password oauth sso",
  email: "email inbox gmail outlook smtp",
  "calls-and-sms": "sms whatsapp phone voicemail telephony",
  notifications: "notification reminder push_notification",
  forms: "form survey questionnaire",
  search: "autocomplete elasticsearch full_text search_bar",
  databases: "database sql postgres mysql sqlite mongodb migration schema",
  "data-pipelines": "etl pipeline warehouse dbt airflow csv",
  spreadsheets: "spreadsheet excel sheets formula pivot",
  analytics: "analytics metrics funnel ga4 posthog mixpanel",
  charts: "chart graph plot dashboard visualization",
  seo: "seo backlink sitemap serp keyword",
  ads: "ads adwords ppc ad_campaign campaign",
  "social-media": "tweet twitter linkedin instagram tiktok facebook reddit",
  newsletters: "newsletter substack mailchimp",
  "blog-writing": "blog article essay",
  copywriting: "copywriting headline tagline slogan",
  storytelling: "story novel fiction poem screenplay character plot_twist",
  "academic-writing": "thesis dissertation citation abstract literature_review",
  "writing-style": "tone rewrite proofread grammar paraphrase",
  translation: "translate translation localize localization spanish french german japanese chinese",
  resumes: "resume cv cover_letter",
  presentations: "presentation slide deck powerpoint keynote",
  documents: "pdf docx document contract_template",
  "image-generation": "midjourney flux dalle illustration poster image_prompt generate_image",
  "image-editing": "photoshop retouch crop upscale background_removal",
  video: "video youtube subtitle premiere storyboard",
  "audio-and-music": "audio music song podcast melody",
  speech: "voiceover transcribe transcription tts dictation",
  "3d-models": "3d blender mesh cad stl",
  "game-development": "game unity unreal godot platformer sprite roblox",
  animation: "animation gsap lottie rigging",
  branding: "logo brand branding palette typography",
  "mobile-apps": "ios android flutter expo swiftui react_native",
  "desktop-apps": "electron tauri macos windows_app",
  "browser-extensions": "extension userscript chrome_extension",
  "command-line": "cli terminal bash shell",
  apis: "api endpoint graphql webhook sdk",
  bots: "bot chatbot discord telegram slack",
  "ai-models": "llm rag embedding finetune fine_tune ollama inference",
  "agents-and-mcp": "agent mcp subagent claude cursor",
  scraping: "scrape scraper scraping crawler",
  automation: "automate automation zapier n8n cron workflow",
  hosting: "hosting vercel netlify railway aws azure deploy dns",
  containers: "docker kubernetes container helm",
  monitoring: "monitoring sentry logging alerting uptime",
  security: "security vulnerability xss encryption pentest",
  performance: "latency slow lighthouse profiling",
  accessibility: "accessibility wcag aria screen_reader",
  "maps-and-location": "map geolocation gps",
  crypto: "crypto bitcoin ethereum solana wallet token_launch",
  trading: "trading stock portfolio_risk backtest options forex",
  budgeting: "budget savings mortgage debt spending",
  taxes: "tax vat irs deduction bookkeeping",
  legal: "legal contract nda gdpr lawsuit trademark",
  sales: "sales crm lead prospect outreach quote",
  "customer-support": "helpdesk zendesk support_ticket faq",
  shopping: "buy price cheapest discount coupon deal",
  travel: "travel trip flight hotel itinerary visa",
  "food-and-health": "recipe meal workout diet fitness sleep",
  education: "lesson_plan homework exam flashcard tutor quiz",
  "science-and-math": "physics chemistry biology equation calculus statistics",
} as const satisfies Record<string, string>;

export type GapDomain = keyof typeof DOMAIN_WORDS | "other";
export const GAP_DOMAINS = [...Object.keys(DOMAIN_WORDS), "other"] as GapDomain[];
const DOMAIN_SET: ReadonlySet<string> = new Set(GAP_DOMAINS);
const DOMAIN_OF = new Map<string, GapDomain>();
for (const [domain, list] of Object.entries(DOMAIN_WORDS)) for (const word of list.split(" ")) if (!DOMAIN_OF.has(word)) DOMAIN_OF.set(word, domain as GapDomain);
const GAP_TEXT_MAX = 4000;

/** The one or two fixed domain names a request is about, or "other". The request itself is not kept. */
export function gapDomains(request: string): GapDomain[] {
  const words = request.slice(0, GAP_TEXT_MAX).toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  const hits = new Map<GapDomain, number>();
  words.forEach((word, index) => {
    // A pair says more than a word: "image prompt" is not "prompt".
    const pair = DOMAIN_OF.get(`${word}_${words[index + 1] ?? ""}`);
    const single = DOMAIN_OF.get(word) ?? (word.length > 3 && word.endsWith("s") ? DOMAIN_OF.get(word.slice(0, -1)) : undefined);
    if (pair) hits.set(pair, (hits.get(pair) ?? 0) + 2);
    if (single) hits.set(single, (hits.get(single) ?? 0) + 1);
  });
  if (hits.size === 0) return ["other"];
  // The sort is stable, so ties go to the domain named first.
  return [...hits].sort((a, b) => b[1] - a[1]).slice(0, 2).map(([domain]) => domain);
}

// ---------------------------------------------------------------- counting, from finish

export interface FinishSignal {
  /** The run's kind of work, from the run value start gave. */
  kind: string;
  outcome: "done" | "partial" | "failed" | "abandoned";
  /** What finish counts for skills: a win needs a check that ran, an unproven done is "none". */
  result: "win" | "loss" | "none";
  /** The skills start sent, from the run log and not from the call: a client cannot make them up. */
  offered: readonly string[];
  /** The skills the agent said it used. Undefined when it did not say. */
  used?: readonly string[];
  /** Set when a run left partial is finished again: only what this finish adds is counted. */
  earlier?: { used: readonly string[]; finished_at?: string };
  /** Ids of the shared lessons start showed, from the run log. */
  shared?: readonly string[];
  problems?: readonly { what: string; cause?: string; fix?: string }[];
  /** Domains of a request no skill fitted, from the run log. */
  gap?: readonly GapDomain[];
  /** The owner's and staff accounts: counted for themselves, left out of everything shared. */
  internal?: boolean;
}

interface OfferDelta { id: string; counts: Counts; newAccount: boolean; crowd: boolean; week: boolean; newInWeek: boolean }
interface Delta {
  week: string;
  kind: string;
  newInWeek: boolean;
  said: number;
  silent: number;
  run?: { runs: number; done: number; proven: number; newAccount: boolean };
  offers: OfferDelta[];
  lessons: { id: string; clean: number; hit: number; newAccount: boolean }[];
  gaps: { domain: string; newAccount: boolean }[];
}

/** Past this many reports an own row is halved, so the last months count for more than the first. */
const OWN_HALF = 60;
const CROWD_HALF = 400;
function halve(row: Counts, past: number) {
  if (row.offered + row.used < past) return;
  for (const field of COUNTS) row[field] = Math.floor(row[field] / 2);
}

const known = (ids: readonly string[] | undefined, max: number) => [...new Set((ids ?? []).slice(0, max))].filter((id) => typeof id === "string" && getSkill(id) !== null);
const sizeOf = (rows: Rows<unknown>) => Object.values(rows).reduce((sum, kind) => sum + Object.keys(kind).length, 0);

/** Count one finish in the account's own table and work out what the shared tables get from it. */
function countOwn(own: OwnTable, signal: FinishSignal, hits: ReadonlySet<string>, now: Date): Delta {
  const week = weekOf(now);
  const quarter = quarterOf(now);
  for (const rows of Object.values(own.offers)) {
    for (const row of Object.values(rows)) {
      if (own.quarter !== quarter) row.given = 0;
      if (own.week !== week) row.given_week = 0;
    }
  }
  if (own.week !== week) {
    own.runs = {};
    own.gaps = {};
  }
  own.week = week;
  own.quarter = quarter;

  const { kind, earlier } = signal;
  const won = signal.result === "win" ? 1 : 0;
  const lost = signal.result === "loss" ? 1 : 0;
  const offered = known(signal.offered, 10);
  const used = new Set(known(signal.used, 10));
  const before = new Set(earlier?.used.slice(0, 10) ?? []);
  const said = signal.used !== undefined;

  const delta: Delta = { week, kind, newInWeek: false, said: 0, silent: 0, offers: [], lessons: [], gaps: [] };

  const rows = (own.offers[kind] = get(own.offers, kind) ?? {});
  let room = IMPROVE_LIMITS.ownRows - sizeOf(own.offers);
  for (const id of offered) {
    let row = get(rows, id);
    if (!row) {
      // A full table stops learning about new pairs. Dropping an old row would reset that row's cap.
      if (room <= 0) continue;
      room -= 1;
      row = rows[id] = { ...noCounts(), given: 0, given_week: 0, known: 0 };
    }
    const isUsed = used.has(id);
    const counts: Counts = {
      offered: earlier ? 0 : 1,
      used: isUsed && !before.has(id) ? 1 : 0,
      ignored: said && !isUsed && !earlier ? 1 : 0,
      won: isUsed ? won : 0,
      lost: isUsed ? lost : 0,
    };
    if (COUNTS.every((field) => counts[field] === 0)) continue;
    add(row, counts);
    const crowd = row.given < IMPROVE_LIMITS.perAccountQuarter;
    const inWeek = row.given_week < IMPROVE_LIMITS.perAccountWeek;
    if (crowd || inWeek) delta.offers.push({ id, counts, crowd, week: inWeek, newAccount: crowd && row.known === 0, newInWeek: inWeek && row.given_week === 0 });
    if (crowd) {
      row.given += 1;
      row.known = 1;
    }
    if (inWeek) row.given_week += 1;
    halve(row, OWN_HALF);
  }

  const runs = get(own.runs, kind) ?? 0;
  const sameWeek = !earlier?.finished_at || weekOf(new Date(earlier.finished_at)) === week;
  if (runs < IMPROVE_LIMITS.runsPerAccountWeek && sameWeek) {
    const done = signal.outcome === "done" ? 1 : 0;
    // A partial run was counted as a run when it was first reported.
    delta.run = { runs: earlier ? 0 : 1, done, proven: done ? won : 0, newAccount: runs === 0 && !earlier };
    if (!earlier) {
      delta.newInWeek = Object.values(own.runs).every((n) => n === 0);
      own.runs[kind] = runs + 1;
      if (offered.length > 0) delta[said ? "said" : "silent"] = 1;
    }
  }

  if (!earlier) {
    let lessonRoom = IMPROVE_LIMITS.ownLessons - Object.keys(own.lessons).length;
    for (const id of new Set((signal.shared ?? []).slice(0, 5))) {
      if (typeof id !== "string" || !/^[0-9a-f]{12}$/.test(id)) continue;
      const hit = hits.has(id) ? 1 : 0;
      const clean = !hit && won ? 1 : 0;
      if (!hit && !clean) continue;
      let row = get(own.lessons, id);
      if (!row) {
        if (lessonRoom <= 0) continue;
        lessonRoom -= 1;
        row = own.lessons[id] = { clean: 0, hit: 0, accounts: 0 };
      }
      // In the account's own table `accounts` counts what it gave the shared one.
      if (row.accounts < IMPROVE_LIMITS.perAccountLesson) {
        delta.lessons.push({ id, clean, hit, newAccount: row.accounts === 0 });
        row.accounts += 1;
      }
      row.clean += clean;
      row.hit += hit;
    }
    for (const domain of new Set((signal.gap ?? []).slice(0, 2))) {
      if (!DOMAIN_SET.has(domain)) continue;
      const key = `${kind}:${domain}`;
      const given = get(own.gaps, key) ?? 0;
      if (given >= IMPROVE_LIMITS.gapsPerAccountWeek) continue;
      own.gaps[key] = given + 1;
      delta.gaps.push({ domain, newAccount: given === 0 });
    }
  }
  return delta;
}

function rowIn<T>(table: Record<string, T>, key: string, empty: () => T): T {
  return get(table, key) ?? (table[key] = empty());
}
const emptyCrowdRow = (): CrowdRow => ({ ...noCounts(), accounts: 0 });
const emptyLesson = (): LessonRow => ({ clean: 0, hit: 0, accounts: 0 });

function addLessons(into: Record<string, LessonRow>, delta: Delta) {
  for (const { id, clean, hit, newAccount } of delta.lessons) {
    const row = rowIn(into, id, emptyLesson);
    row.clean += clean;
    row.hit += hit;
    row.accounts += newAccount ? 1 : 0;
  }
}

function addToCrowd(table: CrowdTable, delta: Delta) {
  for (const offer of delta.offers) {
    if (!offer.crowd) continue;
    const row = rowIn(rowIn(table.offers, delta.kind, () => ({})), offer.id, emptyCrowdRow);
    add(row, offer.counts);
    row.accounts += offer.newAccount ? 1 : 0;
    halve(row, CROWD_HALF);
  }
  addLessons(table.lessons, delta);
}

function addToWeek(table: WeekTable, delta: Delta) {
  table.accounts += delta.newInWeek ? 1 : 0;
  table.said += delta.said;
  table.silent += delta.silent;
  if (delta.run) {
    const row = rowIn(table.kinds, delta.kind, () => ({ runs: 0, done: 0, proven: 0, accounts: 0 }));
    row.runs += delta.run.runs;
    row.done += delta.run.done;
    row.proven += delta.run.proven;
    row.accounts += delta.run.newAccount ? 1 : 0;
  }
  for (const offer of delta.offers) {
    if (!offer.week) continue;
    const row = rowIn(rowIn(table.offers, delta.kind, () => ({})), offer.id, emptyCrowdRow);
    add(row, offer.counts);
    row.accounts += offer.newInWeek ? 1 : 0;
  }
  addLessons(table.lessons, delta);
  for (const gap of delta.gaps) {
    const row = rowIn(rowIn(table.gaps, delta.kind, () => ({})), gap.domain, () => ({ count: 0, accounts: 0 }));
    row.count += 1;
    row.accounts += gap.newAccount ? 1 : 0;
  }
}

/** Keep the shared table small: the rows the fewest accounts reported go first. */
function trim(table: CrowdTable) {
  if (sizeOf(table.offers) > IMPROVE_LIMITS.crowdRows) {
    const all = Object.entries(table.offers).flatMap(([kind, rows]) => Object.entries(rows).map(([id, row]) => ({ kind, id, row })));
    all.sort((a, b) => b.row.accounts - a.row.accounts || b.row.offered - a.row.offered);
    for (const { kind, id } of all.slice(IMPROVE_LIMITS.crowdRows)) delete table.offers[kind][id];
  }
  const lessons = Object.entries(table.lessons);
  if (lessons.length > IMPROVE_LIMITS.crowdLessons) {
    lessons.sort((a, b) => b[1].accounts - a[1].accounts || b[1].clean + b[1].hit - a[1].clean - a[1].hit);
    table.lessons = Object.fromEntries(lessons.slice(0, IMPROVE_LIMITS.crowdLessons));
  }
}

/** What finishes have counted and nobody has written yet, per database. */
const waiting = new WeakMap<object, Delta[]>();

async function writeShared(store: Store, batch: Delta[]) {
  const crowdWrite = async () => {
    const table = readCrowd((await store.cacheGet(CROWD_KEY))?.output);
    for (const delta of batch) addToCrowd(table, delta);
    trim(table);
    await save(store, CROWD_KEY, { offers: packKinds(table.offers, CROWD_FIELDS), lessons: packRows(table.lessons, LESSON_FIELDS) });
    copies.set(copyKey(store), { table, at: Date.now(), loading: 0 });
  };
  const weekWrite = async (week: string) => {
    const table = readWeek(week, (await store.cacheGet(weekKey(week)))?.output);
    for (const delta of batch) if (delta.week === week) addToWeek(table, delta);
    const { week: _week, kinds, offers, lessons, gaps, ...rest } = table;
    void _week;
    const output = { ...rest, kinds: packRows(kinds, KIND_FIELDS), offers: packKinds(offers, CROWD_FIELDS), lessons: packRows(lessons, LESSON_FIELDS), gaps: packKinds(gaps, GAP_FIELDS) };
    // Kept for the running week and the twelve before it, then the store lets it go.
    await save(store, weekKey(week), output, (IMPROVE_LIMITS.weeks + 2) * 7 * 24 * 3600);
  };
  const results = await Promise.allSettled([crowdWrite(), ...[...new Set(batch.map((delta) => delta.week))].map(weekWrite)]);
  // A read that failed is never treated as an empty table: that write is skipped and its counts are lost.
  for (const result of results) if (result.status === "rejected") console.warn("[tact] shared improvement counts not saved", result.reason);
}

async function share(store: Store, delta: Delta) {
  const key = copyKey(store);
  const queue = waiting.get(key) ?? [];
  waiting.set(key, queue);
  queue.push(delta);
  // A queue of its own, never the account's: finish holds that one while it calls this.
  await withAccountLock("improve:shared", async () => {
    const batch = queue.splice(0);
    // An earlier finish in the queue may have written this one's counts along with its own.
    if (batch.length > 0) await writeShared(store, batch);
  });
}

/** Which of the shown lessons came back as a problem in this run. */
async function lessonsHit(store: Store, signal: FinishSignal): Promise<ReadonlySet<string>> {
  const hits = new Set<string>();
  if (signal.earlier || !signal.shared?.length || !signal.problems?.length) return hits;
  const texts = await commonsTexts(store);
  const problems = signal.problems.slice(0, 10).map((problem) => scrub(lessonText(problem.what, problem.cause, problem.fix)));
  for (const id of signal.shared.slice(0, 5)) {
    const text = texts.get(id);
    if (text && problems.some((problem) => sameProblem(problem, text) >= SAME_PROBLEM)) hits.add(id);
  }
  return hits;
}

/**
 * Count one finished run. Call it from finish, inside the account's lock, once per recorded finish
 * and before the run's problems go to the shared lessons (they can change the wording it compares
 * with). False when nothing was counted. Never throws.
 */
export async function recordFinishSignal(store: Store, userId: string, signal: FinishSignal, now = new Date()): Promise<boolean> {
  // A dropped run says nothing about what it was given.
  if (!isKind(signal.kind) || signal.outcome === "abandoned") return false;
  try {
    const [saved, hits] = await Promise.all([store.cacheGet(ownKey(userId)), lessonsHit(store, signal)]);
    const own = readOwn(saved?.output);
    const delta = countOwn(own, signal, hits, now);
    // The own table first: it holds what this account has given, so without it nothing is shared.
    await save(store, ownKey(userId), { ...own, offers: packKinds(own.offers, OWN_FIELDS), lessons: packRows(own.lessons, LESSON_FIELDS) });
    if (!signal.internal) await share(store, delta);
    return true;
  } catch (error) {
    console.warn("[tact] improvement counts not saved", error);
    return false;
  }
}

/** Remove an account's own table (account deletion, inside the account's lock). Returns how many skills it had counts for. */
export async function clearAccountImprovement(store: Store, userId: string): Promise<number> {
  // The count is only for the caller: a read that fails must not keep the table from being removed.
  const own = readOwn(await store.cacheGet(ownKey(userId)).then((entry) => entry?.output, () => null));
  await save(store, ownKey(userId), {}, 1);
  return new Set(Object.values(own.offers).flatMap((rows) => Object.keys(rows))).size;
}

// ---------------------------------------------------------------- the weekly review

/** The range a true share is likely in (90%), given k of n. Wide for few reports, so few reports prove nothing. */
export function wilson(k: number, n: number, z = 1.645): { low: number; high: number } {
  if (n <= 0) return { low: 0, high: 1 };
  const share = Math.min(1, k / n);
  const z2 = z * z;
  const middle = (share + z2 / (2 * n)) / (1 + z2 / n);
  const spread = (z * Math.sqrt((share * (1 - share)) / n + z2 / (4 * n * n))) / (1 + z2 / n);
  return { low: Math.max(0, middle - spread), high: Math.min(1, middle + spread) };
}

export type FindingType = "falling" | "rewrite" | "retire" | "gap" | "lesson_check";
export interface Finding {
  type: FindingType;
  /** A skill id, a domain name, a lesson id or a kind of work. */
  subject: string;
  kind?: string;
  title: string;
  evidence: string;
  change: string;
  /** The number the finding is about, last week and the week before. Null when there was no week before. */
  now: number;
  before: number | null;
  measure: string;
  /** About how many runs a week it touches. Findings are listed by it. */
  impact: number;
}
export interface Moved { id: string; kind: string; multiplier: number; evidence: string }
export interface WeeklyReview {
  status: "ready" | "not_enough_data";
  week: string;
  say: string;
  runs: number;
  runs_before: number | null;
  findings: Finding[];
  left_out: number;
  notes: string[];
  /** What the ranking has already done with no one's help. */
  already: { lifted: Moved[]; sunk: Moved[]; lifted_total: number; sunk_total: number; lessons_hidden: number };
}
export interface ReviewInput {
  weeks: readonly WeekTable[];
  crowd: CrowdTable;
  /** Shared wording by lesson id. A lesson without it is left out: it was reworded or deleted. */
  lessonTexts?: Record<string, string>;
  now: Date;
}

const REVIEW = { runs: 20, kindRuns: 20, decided: 10, said: 25, gapCount: 5, lessonClean: 8 } as const;
const percent = (share: number) => Math.round(share * 100);
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
const runsIn = (week: WeekTable) => Object.values(week.kinds).reduce((sum, row) => sum + row.runs, 0);

/**
 * The week that just ended, against the one before it, as at most ten things worth doing. Pure: the
 * same tables always give the same list. The week still running is never judged.
 */
export function weeklyReview({ weeks, crowd, lessonTexts = {}, now }: ReviewInput): WeeklyReview {
  const running = weekOf(now);
  const lastWeek = weekOf(new Date(Date.parse(running) - DAY));
  const weekBefore = weekOf(new Date(Date.parse(lastWeek) - DAY));
  const last = weeks.find((week) => week.week === lastWeek);
  const prior = weeks.find((week) => week.week === weekBefore);
  const runs = last ? runsIn(last) : 0;
  const enough = !!last && runs >= REVIEW.runs;
  const { accounts } = IMPROVE_LIMITS;
  const found: Finding[] = [];

  const lifted: Moved[] = [];
  const sunk: Moved[] = [];
  const nobody = readOwn(null);
  for (const [kind, rows] of Object.entries(crowd.offers)) {
    const pool = poolOf(crowd, kind);
    let won = 0;
    let decidedInKind = 0;
    for (const row of Object.values(rows)) {
      won += row.won;
      decidedInKind += row.won + row.lost;
    }
    for (const [id, row] of Object.entries(rows)) {
      // A skill taken out of the library is done with, whatever its counts were.
      if (row.accounts < accounts || !getSkill(id)) continue;
      const { multiplier } = skillEvidence(id, kind, { crowd, own: nobody }, pool);
      const said = row.used + row.ignored;
      const decided = row.won + row.lost;
      const evidence = `used in ${row.used} of ${plural(said, "run")} that said, held up in ${row.won} of ${decided}, ${plural(row.accounts, "account")}`;
      if (multiplier >= 1.1) lifted.push({ id, kind, multiplier, evidence });
      if (multiplier <= 0.85) sunk.push({ id, kind, multiplier, evidence });

      const recent = last ? get(get(last.offers, kind) ?? {}, id) : undefined;
      const earlier = prior ? get(get(prior.offers, kind) ?? {}, id) : undefined;
      // Judged against the other skills of the kind: some work fails more often whatever is read first.
      const others = decidedInKind > decided ? (won - row.won) / (decidedInKind - decided) : 0.5;
      if (decided >= REVIEW.decided && wilson(row.won, decided).high < Math.max(0.35, others)) {
        found.push({
          type: "rewrite", subject: id, kind, title: `Rewrite ${id}`,
          evidence: `On ${kind} work it was used and the run held up in only ${row.won} of ${decided}, from ${plural(row.accounts, "account")}. Other skills there: ${percent(others)}%.`,
          change: "Rewrite its steps and its check from the runs that failed. Agents follow it, so the steps are the problem, not the title.",
          now: recent?.lost ?? 0, before: prior ? (earlier?.lost ?? 0) : null, measure: "runs lost", impact: recent?.lost ?? 0,
        });
      } else if (said >= REVIEW.said && wilson(row.used, said).high < 0.12) {
        found.push({
          type: "retire", subject: id, kind, title: `Retire ${id} from ${kind} work`,
          evidence: `Offered and passed over in ${row.ignored} of ${plural(said, "run")} that said what they used, from ${plural(row.accounts, "account")}.`,
          change: `Take it out of the ${kind} list, or rewrite its title and its "when" line if it should be there.`,
          now: recent?.ignored ?? 0, before: prior ? (earlier?.ignored ?? 0) : null, measure: "times passed over", impact: (recent?.ignored ?? 0) * 0.5,
        });
      }
    }
  }

  if (last) {
    for (const [kind, row] of Object.entries(last.kinds)) {
      const old = prior ? get(prior.kinds, kind) : undefined;
      // One account adds up to ten runs a week, so two of them could make up the whole number.
      if (!old || row.runs < REVIEW.kindRuns || old.runs < REVIEW.kindRuns || row.accounts < accounts || old.accounts < accounts) continue;
      const [rate, oldRate] = [Math.min(1, row.done / row.runs), Math.min(1, old.done / old.runs)];
      const both = Math.min(1, (row.done + old.done) / (row.runs + old.runs));
      const spread = Math.sqrt(both * (1 - both) * (1 / row.runs + 1 / old.runs));
      // Ten points at least, and more than chance would give nineteen times in twenty.
      if (oldRate - rate < 0.1 || spread === 0 || (oldRate - rate) / spread < 1.645) continue;
      const worst = Object.entries(get(last.offers, kind) ?? {}).filter(([, offer]) => offer.lost > 0).sort((a, b) => b[1].lost - a[1].lost).slice(0, 2);
      found.push({
        type: "falling", subject: kind, kind, title: `${kind} work is finishing less often`,
        evidence: `${row.done} of ${row.runs} runs were done, ${percent(rate)}%. The week before: ${old.done} of ${old.runs}, ${percent(oldRate)}%.`,
        change: `Check what changed that week for ${kind} work, in Tact and in its skills. ${worst.length > 0 ? `Lost most often with: ${worst.map(([id, offer]) => `${id} (${offer.lost})`).join(", ")}.` : "No single skill stands out."}`,
        now: percent(rate), before: percent(oldRate), measure: "% done", impact: (oldRate - rate) * row.runs + REVIEW.kindRuns,
      });
    }
    for (const [kind, rows] of Object.entries(last.gaps)) {
      for (const [domain, row] of Object.entries(rows)) {
        if (row.count < REVIEW.gapCount || row.accounts < accounts || !DOMAIN_SET.has(domain)) continue;
        const other = domain === "other";
        found.push({
          type: "gap", subject: domain, kind, title: other ? `Name what is missing in ${kind} work` : `Write a skill for ${domain} (${kind} work)`,
          evidence: `No skill fitted ${plural(row.count, "request")} from ${plural(row.accounts, "account")}.`,
          change: other
            ? "These matched none of the fixed domain names. Ask a few users what they were doing, then add the name to the list."
            : `Write one skill for ${domain} that ${kind} runs can start from, and test that a plain request for it finds it.`,
          now: row.count, before: prior ? (get(get(prior.gaps, kind) ?? {}, domain)?.count ?? 0) : null, measure: "requests", impact: other ? row.count * 0.5 : row.count,
        });
      }
    }
  }

  let hidden = 0;
  for (const [id, row] of Object.entries(crowd.lessons)) {
    if (crowdDropped(row)) hidden += 1;
    const text = get(lessonTexts, id);
    if (!text || row.accounts < accounts || row.clean < REVIEW.lessonClean || wilson(row.clean, row.clean + row.hit).low < 0.7) continue;
    const recent = last ? (get(last.lessons, id)?.clean ?? 0) : 0;
    found.push({
      type: "lesson_check", subject: id, title: "Turn a shared lesson into a built-in check",
      evidence: `Shown before ${plural(row.clean + row.hit, "run")} from ${plural(row.accounts, "account")}, and ${row.clean} went clean: "${text.slice(0, 300)}"`,
      change: "Add it to the steps or the check of the skill for that work, so every account gets it and not only those whose words match.",
      now: recent, before: prior ? (get(prior.lessons, id)?.clean ?? 0) : null, measure: "clean runs", impact: recent * 0.5,
    });
  }

  found.sort((a, b) => b.impact - a.impact || a.title.localeCompare(b.title));
  const findings = enough ? found.slice(0, IMPROVE_LIMITS.findings) : [];
  const notes: string[] = [];
  if (enough && last.said + last.silent >= REVIEW.runs && last.said < last.silent) {
    notes.push(`Only ${last.said} of ${last.said + last.silent} finishes said which skills they used. The rest teach the ranking nothing: make finish ask for skills_used more clearly.`);
  }
  if (enough && !prior) notes.push("There is no week before to compare with.");
  const top = (list: Moved[], best: 1 | -1) => list.sort((a, b) => best * (b.multiplier - a.multiplier) || a.id.localeCompare(b.id)).slice(0, 5);
  return {
    status: enough ? "ready" : "not_enough_data",
    week: lastWeek,
    say: !enough
      ? `Not enough data: ${plural(runs, "run")} counted in the week of ${lastWeek}, and a review needs ${REVIEW.runs}.`
      : findings.length === 0
        ? `Nothing to change from ${runs} runs in the week of ${lastWeek}.`
        : `${plural(findings.length, "finding")} from ${runs} runs by ${plural(last.accounts, "account")} in the week of ${lastWeek}.`,
    runs,
    runs_before: prior ? runsIn(prior) : null,
    findings,
    left_out: enough ? found.length - findings.length : 0,
    notes,
    already: { lifted: top(lifted, 1), sunk: top(sunk, -1), lifted_total: lifted.length, sunk_total: sunk.length, lessons_hidden: hidden },
  };
}

export interface ImproveReport { review: WeeklyReview; weeks: WeekTable[] }

/** The review and the finished weeks kept, newest first. Operator only: authorize before calling. */
export async function weeklyReport(store: Store, now = new Date()): Promise<ImproveReport> {
  const running = Date.parse(weekOf(now));
  const names = Array.from({ length: IMPROVE_LIMITS.weeks }, (_, index) => weekOf(new Date(running - (index + 1) * 7 * DAY)));
  const [crowd, texts, ...saved] = await Promise.all([store.cacheGet(CROWD_KEY), commonsTexts(store), ...names.map((name) => store.cacheGet(weekKey(name)))]);
  const weeks = saved.flatMap((entry, index) => (entry ? [readWeek(names[index], entry.output)] : []));
  return { review: weeklyReview({ weeks, crowd: readCrowd(crowd?.output), lessonTexts: Object.fromEntries(texts), now }), weeks };
}
