import { createHash } from "node:crypto";
import { z } from "zod";
import type { Store } from "../store/types";
import { cleanText, cutText, scopeSchema } from "./memory";

/**
 * Owner actions: the stored "waiting on the user" list.
 *
 * Some steps only the person can take: approve the launch email, add a DNS
 * record, pay an invoice. An agent used to mention such a step once, and the
 * ask was gone when the turn ended. This module keeps each ask in a small
 * per-account list and hands back one reminder line for the end of every
 * reply, until the person does it, says later, or says stop.
 *
 * What shapes the code:
 *
 * - Only the person's words close an item. Done, snooze and stop all need what
 *   they said: an agent cannot tidy the list on its own judgement.
 * - One line, at the end of a reply. The wording grows with the count: it
 *   asks, then names what is blocked, then offers the ways out.
 * - The person's answer holds. A stopped ask is not added again for 30 days.
 *   An ask they said was done is not brought back for 12 hours by a caller
 *   that only repeats what it stored before they answered.
 * - Reading a reply is deterministic and careful. A missed answer costs one
 *   more reminder, because the agent can still pass the words to
 *   waiting_on_user. A wrong "done" or "stop" would silently drop something
 *   the work needs, so ordinary task text must never match.
 *
 * Storage is one JSON document per account in the store's key/value cache,
 * with a 180 day TTL refreshed on every write. Done and stopped items are
 * kept 30 days. There is no locking here: callers hold the account lock.
 */

/** Items kept per account. Open ones are never dropped to make room, so this is also the most that can be open. */
export const OWNER_ACTIONS_MAX = 40;

const TTL_SECONDS = 60 * 60 * 24 * 180;
const MINUTE_MS = 60_000;
const HOUR = 60;
const DAY = 24 * HOUR;
const WEEK = 7 * DAY;
const MONTH = 30 * DAY;
/** Minutes a done or stopped item is kept. For a stopped one it is also how long "the person said stop" holds. */
const CLOSED_KEPT = MONTH;
/** Several tool calls in one turn are one reminder. */
const REMIND_GAP = 10;
const REMIND_SHOWN = 3;
/** The reminder that starts to name what is blocked, and the one that starts to offer the ways out. */
const NAMES_BLOCKED = 3;
const OFFERS_CHOICES = 5;
/** "Later" with no time means the next session. */
const NEXT_SESSION = 12 * HOUR;
/** How long "the person said it is done" holds against a caller that repeats an ask it stored earlier. */
const DONE_HOLDS = NEXT_SESSION;
const SNOOZE_MIN = 10;
const SNOOZE_MAX = MONTH;
const WHAT_MAX = 160;
const DETAIL_MAX = 200;
const WORDS_MAX = 160;
const SAID_MAX = 300;
const RUN_MAX = 80;
/** An answer to a reminder comes first in a message, so only its start is read. */
const REPLY_WINDOW = 2000;

export interface OwnerAction {
  /** 8 characters, derived from the account, the normalised text and the creation time. */
  id: string;
  /** The thing only the person can do, as a short imperative: "Approve the launch email". */
  what: string;
  /** What it blocks. */
  why?: string;
  /** The single step: where to click or what to send back. */
  how?: string;
  project: string;
  run?: string;
  state: "open" | "snoozed" | "done" | "stopped";
  /** Reminders shown so far. */
  asked: number;
  created_at: string;
  updated_at: string;
  last_reminded_at?: string;
  snoozed_until?: string;
  /** The person's words that closed it. */
  closed_by?: string;
  source: "agent" | "mission" | "finish";
  /** Ids of the asks on the ledger that wait for this. The link is the id, never the wording: a note is reworded and tidied. */
  asks?: string[];
}

/** An ask on the ledger that waits on the person. */
export interface WaitingAsk {
  id: string;
  what: string;
  why?: string;
  /** When the ask last changed state. A later change than the person's "done" means it did not take. */
  changed_at: string;
}

/** One thing to store: what the person must do, what it blocks, and the single step. */
export interface OwnerAsk {
  what: string;
  why?: string;
  how?: string;
}

export interface OwnerActionView {
  id: string;
  what: string;
  why?: string;
  how?: string;
  project: string;
  asked: number;
  /** How long it has been waiting, in words: "2 days". */
  waiting: string;
}

export interface OwnerChanges {
  added: string[];
  done: string[];
  snoozed: string[];
  stopped: string[];
}

export interface OwnerReminder {
  count: number;
  items: OwnerActionView[];
  say: string;
  rule: string;
}

export interface OwnerReply {
  done: string[];
  snooze: { id: string; minutes: number }[];
  stop: string[];
  stop_all: boolean;
  said: string;
  /** Set when the message could mean something else, or says something else too. The agent, which can read, decides. */
  guess?: true;
}

export interface WaitingOnUserResult {
  open: OwnerActionView[];
  changed: OwnerChanges;
  say: string | null;
  rule: string;
  next: string;
}

const askSchema = z.object({
  what: z
    .string()
    .overwrite(cleanText)
    .min(3)
    .max(WHAT_MAX)
    .describe("The one thing only the person can do, as a short imperative, e.g. 'Approve the launch email'"),
  why: z
    .string()
    .overwrite(cleanText)
    .max(DETAIL_MAX)
    .optional()
    .describe("What it blocks, as a phrase that completes 'It blocks', e.g. 'sending the launch'"),
  how: z.string().overwrite(cleanText).max(DETAIL_MAX).optional().describe("The single step: where to click or what to send back"),
});
const idSchema = z.string().trim().toLowerCase().max(40);

export const WaitingOnUserInput = z.object({
  action: z
    .enum(["add", "list", "done", "snooze", "stop"])
    .default("list")
    .describe("add: store things only the person can do. list: what is open. done, snooze, stop: record the person's answer, with their words in said"),
  items: z.array(askSchema).max(10).optional().describe("For add: up to 10 things that wait on the person. Never put a secret in them"),
  id: idSchema.optional().describe("The id of one item, from the open list"),
  ids: z.array(idSchema).max(10).optional().describe("Several item ids"),
  all: z.boolean().optional().describe("Every waiting item. Only when the person said so, e.g. 'all of them'"),
  said: z
    .string()
    .overwrite(cleanText)
    .max(SAID_MAX)
    .optional()
    .describe(
      "The person's own words that closed, snoozed or stopped it. Required for done, snooze and stop: you may not close an item on your own judgement. With add: their words asking for something they stopped to come back",
    ),
  until: z.string().trim().max(40).optional().describe("For snooze: an ISO date-time with a zone, e.g. 2027-01-05T09:00:00Z"),
  minutes: z
    .number()
    .int()
    .min(SNOOZE_MIN)
    .max(SNOOZE_MAX)
    .optional()
    .describe("For snooze: minutes from now, 10 to 43200. Leave out until and minutes to wait for the next session (12 hours)"),
  project: scopeSchema.removeDefault().optional().describe("Use the same project as start, so these come first when work resumes there"),
});
export type WaitingOnUserInput = z.input<typeof WaitingOnUserInput>;

const RULE =
  "End your reply with the say line, every reply, until the person does it, says later or says stop. One line, at the end, never in the middle of a step. When they answer, call waiting_on_user with their own words in said.";

const key = (userId: string) => `owner:v1:${userId}`;
const iso = (date: Date) => date.toISOString();
const minutesBetween = (from: string, to: Date) => (to.getTime() - Date.parse(from)) / MINUTE_MS;
const isLive = (item: OwnerAction) => item.state === "open" || item.state === "snoozed";
const wordSet = (text: string) => new Set(text.split(" "));
const pairs = (text: string) => new Map(text.split(" ").map((pair) => pair.split(":") as [string, string]));
const plural = (count: number, unit: string) => `${count} ${unit}${count === 1 ? "" : "s"}`;

/** A project name the way start stores it. Anything unusable falls back to "global", so adding an item never throws. */
function scopeOf(project: string | undefined): string {
  const parsed = scopeSchema.safeParse(project);
  return parsed.success ? parsed.data : "global";
}

/**
 * The list as it stands at `now`: a snooze that ran out is open again, and a closed item past its keep time is gone.
 * Worked out on every read, never by a timer, so a list nobody wrote to still wakes on time. The entries are copies:
 * callers change them before they decide to write.
 */
function current(stored: OwnerAction[], now: Date): OwnerAction[] {
  const list: OwnerAction[] = [];
  for (const item of stored) {
    if (!isLive(item) && minutesBetween(item.updated_at, now) >= CLOSED_KEPT) continue;
    if (item.state === "snoozed" && !(Date.parse(item.snoozed_until ?? "") > now.getTime())) {
      const { snoozed_until: woke, ...rest } = item;
      // Stamped with the wake time, not the read time: the same list reads the same whenever it is read.
      list.push({ ...rest, state: "open", updated_at: woke ?? item.updated_at });
    } else {
      list.push({ ...item });
    }
  }
  return list;
}

async function read(store: Store, userId: string, now: Date): Promise<OwnerAction[]> {
  const entry = await store.cacheGet(key(userId));
  return current(Array.isArray(entry?.output) ? (entry.output as OwnerAction[]) : [], now);
}

async function write(store: Store, userId: string, list: OwnerAction[]) {
  await store.cacheSet({ key: key(userId), tool: "owner", output: list, ttlSeconds: TTL_SECONDS });
}

/** Open items: this project's first, then the rest, oldest first. With no project the order is by age alone. */
function ordered(list: OwnerAction[], project: string | undefined): OwnerAction[] {
  const mine = project === undefined ? undefined : scopeOf(project);
  const rank = (item: OwnerAction) => (item.project === mine ? 0 : 1);
  return list
    .filter((item) => item.state === "open")
    .sort((a, b) => rank(a) - rank(b) || Date.parse(a.created_at) - Date.parse(b.created_at));
}

/** A length of time in words, largest whole unit: "2 days", "12 hours". */
function span(minutes: number): string {
  const whole = Math.max(0, Math.floor(minutes));
  if (whole < 1) return "under a minute";
  if (whole < HOUR) return plural(whole, "minute");
  if (whole < DAY) return plural(Math.floor(whole / HOUR), "hour");
  if (whole < 2 * MONTH) return plural(Math.floor(whole / DAY), "day");
  return plural(Math.floor(whole / MONTH), "month");
}

const viewAt =
  (now: Date) =>
  (item: OwnerAction): OwnerActionView => ({
    id: item.id,
    what: item.what,
    ...(item.why ? { why: item.why } : {}),
    ...(item.how ? { how: item.how } : {}),
    project: item.project,
    asked: item.asked,
    waiting: span(minutesBetween(item.created_at, now)),
  });

/** The text without the listed characters at either end. A loop, not a pattern, so it stays linear on any input. */
function strip(text: string, chars: string): string {
  let start = 0;
  let end = text.length;
  while (start < end && chars.includes(text[start])) start += 1;
  while (end > start && chars.includes(text[end - 1])) end -= 1;
  return text.slice(start, end);
}

/** The text without closing punctuation, so a line built around it ends with one full stop. */
function trimEnd(text: string): string {
  let end = text.length;
  while (end > 0 && ".!?;:, \u2026".includes(text[end - 1])) end -= 1;
  return text.slice(0, end);
}

/**
 * Item text is read back to a person inside a Tact line, so it is cleaned, cut to its cap, and its long dashes
 * become "to" between numbers and a comma elsewhere (house style: no en or em dashes in anything Tact says).
 * A cut that lands inside a word goes back to the word's start, unless that would lose half the text.
 */
function tidy(value: string | undefined, max: number): string {
  const text = strip(
    cleanText(value ?? "")
      .replace(/(\d) ?\u2013 ?(?=\d)/g, "$1 to ")
      .replace(/ ?[\u2013\u2014] ?/g, ", "),
    ", ",
  );
  const cut = cutText(text, max);
  const space = cut.length < text.length && text[cut.length] !== " " ? cut.lastIndexOf(" ") : -1;
  return (space > max / 2 ? cut.slice(0, space) : cut).trimEnd();
}

// ---------------------------------------------------------------------------
// Meaning: when two asks are the same ask, and which item a reply is about.
// ---------------------------------------------------------------------------

/** Words that carry no part of an ask: articles, pronouns, helpers, politeness, vague time. */
const FILLER = wordSet(
  "a an the this that thats these those it its them they you your yours we our us i me my mine to of by for with from into about as and or but so if then than is are was were be been being am have has had will would can could should must may might need needs please kindly just now already also again too still yet today yesterday tomorrow later soon here there thing things stuff one some any all both each every very really",
);

/** With one of these a sentence says the thing did not happen, or must not. */
const NEGATION = wordSet(
  "not no nope nah never dont didnt doesnt havent hasnt hadnt wont cant cannot couldnt wouldnt shouldnt isnt arent wasnt werent aint without unable failed nothing nobody none neither nor hardly barely",
);
/** With one of these a longer ask names another one of a kind, not a detail of the same one: "the second launch email". */
const ANOTHER = wordSet("second third other another new next extra additional different more");

/** Past forms a suffix rule cannot derive. */
const PAST_FORMS = pairs(
  "sent:send paid:pay did:do done:do gave:give given:give chose:choose chosen:choose made:make took:take taken:take bought:buy built:build wrote:write written:write told:tell ran:run got:get went:go gone:go sold:sell found:find left:leave kept:keep spoke:speak spoken:speak met:meet saw:see seen:see won:win brought:bring",
);
/** Nouns people use for the act itself: "the approval" is about "approve". */
const ACT_NOUNS = pairs(
  "approval:approve payment:pay confirmation:confirm decision:decide choice:choose signature:sign renewal:renew verification:verify",
);
/** Base forms that only look past: "seed the database" is an order, not a report. */
const LOOKS_PAST = wordSet("need feed seed speed embed proceed succeed exceed indeed");

/** Lower case words and numbers only. Apostrophes close up, so "don't" is one word. */
function tokensOf(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/['\u2019]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .split(" ")
    .filter(Boolean);
}

/**
 * A rough stem, the same for every form of a word: "approve", "approved", "approves" and "approving" all give
 * "approv". It does not need to be a real word, only consistent, because both sides of a comparison go through it.
 */
function stem(word: string): string {
  let base = PAST_FORMS.get(word) ?? ACT_NOUNS.get(word) ?? word;
  if (base.length > 4 && base.endsWith("ies")) base = `${base.slice(0, -3)}y`;
  else if (base.length > 3 && base.endsWith("s") && !base.endsWith("ss")) base = base.slice(0, -1);
  if (base.length > 4 && base.endsWith("ied")) base = `${base.slice(0, -3)}y`;
  else if (base.length > 3 && base.endsWith("ed") && !LOOKS_PAST.has(base)) base = base.slice(0, -2);
  else if (base.length > 4 && base.endsWith("ing")) base = base.slice(0, -3);
  if (base.length > 2 && base.endsWith("e")) base = base.slice(0, -1);
  const last = base.length - 1;
  return last > 1 && base[last] === base[last - 1] && !"aeiou".includes(base[last]) ? base.slice(0, last) : base;
}

interface Meaning {
  /** The first word that carries meaning. In an imperative that is the verb: "approv" for "Approve the launch email". */
  head: string;
  stems: Set<string>;
}

function meaningOf(text: string): Meaning {
  const stems = tokensOf(text)
    .filter((token) => !FILLER.has(token))
    .map(stem);
  return { head: stems[0] ?? "", stems: new Set(stems) };
}

/**
 * A lead-in that only says who must act: "User needs to", "You must", "Waiting on you to", "Ask the user to".
 * Only "user" and "you" count: "the owner" in an ask can be someone else, such as the owner of a domain.
 */
const WHO_ACTS =
  /^(?:(?:(?:still )?(?:waiting|blocked|pending) (?:on|for)|needs?|requires?|ask|tell|get) (?:the )?(?:user|you) to |(?:the )?(?:user|you) (?:must|should|needs? to|has to|have to|will need to|is to|to) )(?!not |never )/i;

/**
 * The ask as an order. Callers that copy a note written about the person ("User needs to approve the email")
 * still get a line that reads "approve the email", a reply of "I approved it" still finds the verb, and the
 * note is the same ask as the order.
 */
const orderOf = (what: string) => what.replace(WHO_ACTS, "");

const plain = (text: string) => text.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
/** A capital letter standing alone: "plan B", "the A record". Not "I", which is the person. */
const LETTER_LABEL = /(?<![\p{L}\p{N}])[A-HJ-Z](?![\p{L}\p{N}'\u2019])/gu;

/**
 * What tells two alike asks apart: a number ("invoice 12"), a letter used as a label ("plan B"), a negation
 * ("do not renew") and a word for another one of a kind ("the second email"). The first word is never a label:
 * "A new card" starts with an article.
 */
function marksOf(text: string): string {
  const words = tokensOf(text).filter((token) => NEGATION.has(token) || ANOTHER.has(token));
  const letters = text.replace(/^\S+/, "").match(LETTER_LABEL) ?? [];
  return [...(text.match(/\d+/g) ?? []), ...letters, ...words].sort().join(" ");
}

/**
 * Two asks that say the same thing. Case, punctuation, filler, word order and word form do not count ("Please
 * approve the launch email." is "Launch email approval"), and one added detail still matches on an ask of three
 * words or more ("Approve the launch email draft"). Merging costs more than a duplicate, because a merged ask is
 * never stored, so the test is strict: asks with different marks are different things, so are asks with one word
 * swapped ("the SPF record", "the DKIM record"), and a short ask does not swallow a longer one.
 */
function sameAsk(a: string, b: string): boolean {
  const text = plain(a);
  if (text !== "" && text === plain(b)) return true;
  if (marksOf(a) !== marksOf(b)) return false;
  const [small, large] = [a, b].map((ask) => meaningOf(orderOf(ask)).stems).sort((left, right) => left.size - right.size);
  if (small.size === 0) return false;
  for (const word of small) if (!large.has(word)) return false;
  return large.size === small.size || (small.size >= 3 && large.size === small.size + 1);
}

// ---------------------------------------------------------------------------
// Secrets: nothing that looks like a credential is stored.
// ---------------------------------------------------------------------------

/** Key formats that are recognisable on sight, however short the rest of the text is. */
const KNOWN_KEY =
  /\b(?:sk|pk|rk)[-_](?:live|test|proj|ant|or)[-_]?[A-Za-z0-9_-]{8,}|\bsk-[A-Za-z0-9_-]{16,}|\bgh[pousr]_[A-Za-z0-9]{16,}|\bgithub_pat_[A-Za-z0-9_]{16,}|\bxox[abprs]-[A-Za-z0-9-]{10,}|\bAKIA[0-9A-Z]{16}|\bAIza[0-9A-Za-z_-]{20,}|\btct_live_[A-Za-z0-9_-]{8,}|\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}|-----BEGIN [A-Z ]{0,30}PRIVATE KEY/i;
/** A login inside an address: "postgres://admin:hunter2@db.example.com". */
const URL_LOGIN = /[a-z][a-z0-9+.-]{1,20}:\/\/[^\s/:@]{1,80}:[^\s/@]{1,200}@/i;
/** A secret's name, then "is", "was" or a colon, then the next word: "the password is hunter2", "API key: abc". */
const SECRET_SAID =
  /\b(?:(?:api|secret|access|private|ssh|signing|licen[cs]e)[ _-]?key|pass(?:word|code|phrase)|passwd|pwd|pin|secret|token|credentials?)\b( is| are| was| ?:)? ?["'`]?([^\s"'`]+)/gi;
/** The same with what it opens in between: "the password for the registrar is hunter2". */
const SECRET_FOR =
  /\b(?:key|pass(?:word|code|phrase)|passwd|pwd|pin|secret|token) (?:for|to|of|on) (?:[^\s.:]{1,40} ){0,5}?[^\s.:]{1,40}(?: is| ?:) ?["'`]?([^\s"'`]+)/gi;
/** An assignment to a name that ends in a secret word: "DB_PASSWORD=...", "token = ...". */
const SECRET_SET = /(?:pass(?:word|code|phrase)|passwd|pwd|pin|secret|token|key) ?= ?["'`]?([^\s"'`]+)/gi;
/** What stands where a secret would: "<your key>", "[redacted]", "****", "$STRIPE_KEY". */
const PLACEHOLDER = /^(?:[<[{].*|\*+|[xX]{3,}|\.{3,}|\$\{?[A-Z][A-Z0-9_]*\}?)$/;
/** Words that follow "the password is" in a sentence about a secret, not in one that gives it away. */
const NOT_A_VALUE = wordSet(
  "a an the in on at to of for with from by not no missing expired required needed stored saved kept set wrong invalid valid there here ready your my our their yours what where when why how which still now already also only too so and or but because if then that this it its something nothing see ask use check find get via under inside available visible shown hidden empty blank correct incorrect different new old unknown working broken live public private safe secure weak strong gone lost changed rotated revoked compromised leaked exposed optional enabled disabled reset done fine ok okay good bad active inactive pending due long short true false null none yes off value values pair pairs being generated created sent given shared used written listed printed emailed displayed go open click log sign enter paste copy type choose pick visit run call email send reply tell say read look update change create add remove delete rotate renew regenerate generate please you we i they is are was will should must can need needs",
);

/** A long unbroken run of letters and digits is a token, not a word. */
function hasLongToken(text: string): boolean {
  const mixed = (text.match(/[A-Za-z0-9]{20,}/g) ?? []).some((run) => /[A-Za-z]/.test(run) && /\d/.test(run));
  return mixed || (text.match(/[A-Za-z0-9_-]{32,}/g) ?? []).some((run) => /[a-z]/.test(run) && /[A-Z]/.test(run) && /\d/.test(run));
}

/**
 * Whether text looks like it carries a credential. It leans toward yes: a refused item costs the agent one
 * rewording ("say where the secret lives"), while a stored secret sits in a document for 180 days. Every caller
 * has cut the text to a few hundred characters first, so no pattern here ever meets a long input.
 */
function looksLikeCredential(text: string): boolean {
  if (KNOWN_KEY.test(text) || URL_LOGIN.test(text) || hasLongToken(text)) return true;
  const isValue = (value: string) => value !== "" && !PLACEHOLDER.test(value) && !NOT_A_VALUE.has(value.toLowerCase());
  for (const pattern of [SECRET_SET, SECRET_FOR]) {
    for (const [, value] of text.matchAll(pattern)) if (isValue(trimEnd(value))) return true;
  }
  for (const [, link, raw] of text.matchAll(SECRET_SAID)) {
    const value = trimEnd(raw);
    // With "is" or a colon any word that is not ordinary prose counts. With nothing between, only a value-like word.
    if (link ? isValue(value) : /\d/.test(value) && value.length >= 4 && !PLACEHOLDER.test(value)) return true;
  }
  return false;
}

/** The person's words as kept on a closed item. A secret pasted into a reply is not kept. */
function keptWords(said: string): string {
  const words = tidy(said, SAID_MAX);
  return looksLikeCredential(words) ? "(words not kept: they held a credential)" : cutText(words, WORDS_MAX);
}

// ---------------------------------------------------------------------------
// Adding
// ---------------------------------------------------------------------------

/** 8 hex characters from the account, the normalised text and the creation time. The salt only moves on a clash. */
function idFor(userId: string, what: string, createdAt: string, taken: Set<string>): string {
  for (let salt = 0; ; salt += 1) {
    const id = createHash("sha256").update(JSON.stringify([userId, plain(what), createdAt, salt])).digest("hex").slice(0, 8);
    if (!taken.has(id)) return id;
  }
}

/**
 * Room for one more. The oldest done item goes first, then the oldest stopped one: a stopped item is what keeps
 * the ask from coming back, so it is the last thing dropped. Open and snoozed items are never dropped.
 */
function makeRoom(list: OwnerAction[]): boolean {
  if (list.length < OWNER_ACTIONS_MAX) return true;
  const closed = list
    .filter((item) => !isLive(item))
    .sort(
      (a, b) =>
        Number(a.state === "stopped") - Number(b.state === "stopped") || Date.parse(a.updated_at) - Date.parse(b.updated_at),
    );
  if (closed.length === 0) return false;
  list.splice(list.indexOf(closed[0]), 1);
  return true;
}

interface AddOptions {
  source: OwnerAction["source"];
  run?: string;
  now: Date;
  /** The agent's own call, made now. It may put back what the person said was done: it can have checked since. */
  direct?: boolean;
  /** The person's words asking for an ask they stopped to come back. Nothing else lifts a stop. */
  said?: string;
}

interface Added {
  /** The live item behind each accepted ask, new or already there. */
  items: OwnerAction[];
  added: string[];
  /** One sentence for each ask that was not stored or came back. It names the position, never the text. */
  notes: string[];
  touched: boolean;
}

function addTo(list: OwnerAction[], userId: string, projectName: string | undefined, asks: OwnerAsk[], options: AddOptions): Added {
  const project = scopeOf(projectName);
  const stamp = iso(options.now);
  const run = tidy(options.run, RUN_MAX);
  const ago = (item: OwnerAction) => `${span(minutesBetween(item.updated_at, options.now))} ago`;
  const outcome: Added = { items: [], added: [], notes: [], touched: false };
  for (const [index, ask] of asks.slice(0, OWNER_ACTIONS_MAX).entries()) {
    const label = `Item ${index + 1}`;
    const what = tidy(ask.what, WHAT_MAX);
    const why = tidy(ask.why, DETAIL_MAX);
    const how = tidy(ask.how, DETAIL_MAX);
    // Without a letter or a number there is nothing to compare, so the same ask would be stored again every time.
    if (what.length < 3 || plain(what) === "") {
      outcome.notes.push(`${label} was not stored: what must say in a few words what the person has to do.`);
      continue;
    }
    if ([what, why, how].some(looksLikeCredential)) {
      outcome.notes.push(
        `${label} looks like it holds a credential (a key, a password or a long token), so it was not stored. Say where it lives, never the value. For a link with a long id, name the page instead.`,
      );
      continue;
    }
    const same = list.filter((item) => item.project === project && sameAsk(item.what, what));
    const live = same.find(isLive);
    if (live) {
      // Already waiting: one entry, with its count and its first-asked date untouched however often it is added.
      const fills = { ...(!live.why && why ? { why } : {}), ...(!live.how && how ? { how } : {}) };
      if (Object.keys(fills).length > 0) {
        Object.assign(live, fills, { updated_at: stamp });
        outcome.touched = true;
      }
      if (!outcome.items.includes(live)) outcome.items.push(live);
      continue;
    }
    const stopped = same.filter((item) => item.state === "stopped");
    if (stopped.length > 0 && !options.said) {
      outcome.notes.push(
        `${label} was not added: the person said stop to it ${ago(stopped[0])}. Raise it again only if they ask, then add it with their words in said.`,
      );
      continue;
    }
    const closed = same.find((item) => item.state === "done" && minutesBetween(item.updated_at, options.now) < DONE_HOLDS);
    // A caller that repeats what it stored before the person answered must not undo their "done".
    if (closed && !options.direct) continue;
    // The person asked for it again, so the stop is lifted for good: it must not block the next add either.
    for (const item of stopped) list.splice(list.indexOf(item), 1);
    if (!makeRoom(list)) {
      outcome.notes.push(
        `${label} was not added: ${OWNER_ACTIONS_MAX} things already wait on the person. Help them clear some first.`,
      );
      continue;
    }
    const item: OwnerAction = {
      id: idFor(userId, what, stamp, new Set(list.map((entry) => entry.id))),
      what,
      ...(why ? { why } : {}),
      ...(how ? { how } : {}),
      project,
      ...(run ? { run } : {}),
      state: "open",
      asked: 0,
      created_at: stamp,
      updated_at: stamp,
      source: options.source,
    };
    list.push(item);
    outcome.items.push(item);
    outcome.added.push(item.id);
    outcome.touched = true;
    if (closed) {
      outcome.notes.push(`${label} was closed ${ago(closed)} in the person's words and is open again. Tell them what is still missing.`);
    }
  }
  return outcome;
}

/**
 * Store things only the person can do. Safe to call again and again with the same asks: an ask that an open or
 * snoozed item in the same project already makes is not stored twice. The existing item comes back, its reminder
 * count, first-asked date and snooze untouched, and its why and how filled in if they were empty.
 *
 * This is the door for callers that repeat what they stored earlier (start, a mission, finish), so it never
 * overrides the person. Left out of the result: an ask they stopped in the last 30 days, an ask they said was
 * done in the last 12 hours, one that looks like a credential, and one that does not fit because
 * OWNER_ACTIONS_MAX items already wait.
 */
export async function addOwnerActions(
  store: Store,
  userId: string,
  project: string,
  items: OwnerAsk[],
  options: { source: OwnerAction["source"]; run?: string; now: Date },
): Promise<OwnerAction[]> {
  const list = await read(store, userId, options.now);
  const outcome = addTo(list, userId, project, items, { source: options.source, run: options.run, now: options.now });
  if (outcome.touched) await write(store, userId, list);
  // Copies: the stored list must not change because a caller edits what it was handed.
  return outcome.items.map((item) => ({ ...item }));
}

/** Every item, closed and snoozed ones too. It only reads. */
export async function allOwnerActions(store: Store, userId: string, now: Date): Promise<OwnerAction[]> {
  return read(store, userId, now);
}

/**
 * Bring a project's items in line with its asks that wait on the person. An item whose asks all moved on is taken
 * off, not closed as the person's "done". A reworded ask keeps its item and its count. Returns the ids of the asks
 * that could not be kept (they looked like a credential, or the list is full), so the caller can say them another way.
 */
export async function syncOwnerActions(store: Store, userId: string, projectName: string, waiting: WaitingAsk[], options: { run?: string; now: Date }): Promise<string[]> {
  const project = scopeOf(projectName);
  const { now } = options;
  const list = await read(store, userId, now);
  const before = JSON.stringify(list);
  const unkept: string[] = [];
  for (const item of list.filter((entry) => entry.project === project && isLive(entry) && entry.asks)) {
    item.asks = item.asks?.filter((id) => waiting.some((ask) => ask.id === id));
    if (item.asks?.length === 0) list.splice(list.indexOf(item), 1);
  }
  for (const ask of waiting) {
    const mine = list.filter((item) => item.asks?.includes(ask.id));
    const live = mine.find(isLive);
    const what = tidy(ask.what, WHAT_MAX);
    if (live?.state === "snoozed" && Date.parse(ask.changed_at) > Date.parse(live.updated_at) && !sameAsk(live.what, what)) {
      // "Later" was said about something else: a new need under the same ask is not covered by it.
      live.asks = live.asks?.filter((id) => id !== ask.id);
      if (live.asks?.length === 0) list.splice(list.indexOf(live), 1);
    } else if (live) {
      if (live.what !== what && live.asks?.length === 1 && what.length >= 3 && ![what, tidy(ask.why, DETAIL_MAX)].some(looksLikeCredential)) live.what = what;
      continue;
    }
    // The person answered after the ask last moved: their answer stands. Marked waiting again since, it did not take.
    if (mine.some((item) => Date.parse(item.updated_at) >= Date.parse(ask.changed_at))) continue;
    const outcome = addTo(list, userId, project, [{ what: ask.what, ...(ask.why ? { why: ask.why } : {}) }], { source: "finish", run: options.run, now, direct: true });
    const item = outcome.items[0];
    if (item) item.asks = [...new Set([...(item.asks ?? []), ask.id])];
    else {
      // Refused because they said stop to the same thing: the ask goes quiet with it.
      const stopped = list.find((entry) => entry.project === project && entry.state === "stopped" && sameAsk(entry.what, what));
      if (stopped) stopped.asks = [...new Set([...(stopped.asks ?? []), ask.id])];
      else unkept.push(ask.id);
    }
  }
  if (JSON.stringify(list) !== before) await write(store, userId, list);
  return unkept;
}

/**
 * What is waiting on the person at `now`: open items, and snoozed ones whose time has passed. This project's
 * come first, then other projects', oldest first. It only reads, so it needs no lock.
 */
export async function openOwnerActions(store: Store, userId: string, project: string | undefined, now: Date): Promise<OwnerAction[]> {
  return ordered(await read(store, userId, now), project);
}

// ---------------------------------------------------------------------------
// Reminding
// ---------------------------------------------------------------------------

/** First words of an order: "Approve the launch email". */
const IMPERATIVES = wordSet(
  "please approve confirm review check read sign pay send reply answer ask contact add set update change choose pick decide give share create connect verify log enter paste upload download install run open click tell say provide grant allow accept reject cancel renew buy book call email write record test try publish post merge deploy enable disable turn remove delete reset rotate invite fund fill complete finish submit authorize authorise schedule move rename link point look make do get put take forward export import sync restart restore top launch build ship fix rebuild draft",
);
/** First words of a phrase that names a thing: "the launch", "your approval". */
const ARTICLES = wordSet("the your a an my our this that these those");
/** A why with one of these is a sentence of its own, not a phrase that can follow "It blocks". */
const OWN_SENTENCE = /\b(?:is|are|was|were|will|cannot|can|cant|wont|needs?|must|until|because|without|has|have)\b/i;

const firstWord = (text: string) => text.split(" ", 1)[0];
const startsOrder = (text: string) => IMPERATIVES.has(firstWord(text).toLowerCase());
/** "The launch" and "Sending the launch" name a thing. A name ("Stripe") is left for the caller to place. */
const startsPhrase = (text: string) => ARTICLES.has(firstWord(text).toLowerCase()) || /^[A-Za-z]+ing$/.test(firstWord(text));

/** Text that continues a line: a leading order or phrase word loses its capital, a leading name keeps its own. */
function lowerLead(text: string): string {
  const shouted = /^[A-Z]{2}/.test(text);
  return !shouted && (startsOrder(text) || startsPhrase(text)) ? text[0].toLowerCase() + text.slice(1) : text;
}

/**
 * What is blocked, as its own short sentence. Empty when the item has no why. A why can be a phrase ("sending the
 * launch"), an order copied from a task ("Send the launch email"), a full sentence, or anything a caller had to
 * hand, and each must still read as one sentence after the ask.
 */
function blockedSentence(why: string | undefined): string {
  const text = trimEnd(why ?? "").replace(/^(?:(?:it|this|that) )?blocks? /i, "");
  if (text === "") return "";
  const order = startsOrder(text);
  if (!order && OWN_SENTENCE.test(text.replace(/['\u2019]/g, ""))) return ` ${text[0].toUpperCase()}${text.slice(1)}.`;
  return ` It blocks ${!order && startsPhrase(text) ? "" : "this: "}${lowerLead(text)}.`;
}

/**
 * The one line for the end of a reply. It grows with how often the top item has been shown: the first two times
 * it asks, from the third it names what is blocked, from the fifth it offers every way out, because by then a
 * plain ask has not worked.
 */
function sayLine(top: OwnerAction, count: number, project: string | undefined): string {
  const here = project === undefined ? "global" : scopeOf(project);
  const elsewhere = top.project !== here && top.project !== "global" ? ` (project ${top.project})` : "";
  const ask = `${lowerLead(trimEnd(orderOf(top.what)))}${elsewhere}`;
  const more = count > 1 ? ` (+${count - 1} more)` : "";
  if (top.asked >= OFFERS_CHOICES) {
    return `Reminder ${top.asked}: ${ask}. Do it, tell me 'later' and when, give me another route, or say 'stop' and I will drop it.${more}`;
  }
  if (top.asked >= NAMES_BLOCKED) return `Still waiting on you: ${ask}.${blockedSentence(top.why)}${more}`;
  return `Still needed from you: ${ask}.${more}`;
}

/**
 * Count one reminder for each item handed back, and build the line. An item counted in the last 10 minutes is
 * not counted again, so the several tool calls of one turn are one reminder.
 */
function remind(list: OwnerAction[], project: string | undefined, now: Date): { reminder: OwnerReminder; counted: boolean } | null {
  const open = ordered(list, project);
  if (open.length === 0) return null;
  const shown = open.slice(0, REMIND_SHOWN);
  const due = shown.filter((item) => item.last_reminded_at === undefined || minutesBetween(item.last_reminded_at, now) >= REMIND_GAP);
  for (const item of due) {
    item.asked += 1;
    item.last_reminded_at = iso(now);
  }
  return {
    counted: due.length > 0,
    reminder: { count: open.length, items: shown.map(viewAt(now)), say: sayLine(open[0], open.length, project), rule: RULE },
  };
}

/**
 * The reminder to end a reply with, or null when nothing is waiting. `items` holds at most 3, this project's
 * first and then the longest waiting. `say` is one line about the first of them, worded by how often it has
 * been asked, and `rule` tells the agent how to use it. It counts a reminder for every item in `items`, at most
 * once in 10 minutes each, so the caller holds the account lock.
 */
export async function remindOwner(store: Store, userId: string, project: string | undefined, now: Date, within: (item: OwnerAction) => boolean = () => true): Promise<OwnerReminder | null> {
  const list = await read(store, userId, now);
  const result = remind(list.filter(within), project, now);
  if (result?.counted) await write(store, userId, list);
  return result?.reminder ?? null;
}

// ---------------------------------------------------------------------------
// Reading the person's reply
// ---------------------------------------------------------------------------

interface Clause {
  /** The clause as the person wrote it. */
  raw: string;
  /** "The email was approved but the app says pending": a state someone disputes in the next breath reports a bug. */
  disputed?: boolean;
  tokens: string[];
  question: boolean;
  /** Inside a sentence that opened with a story or a condition: "As a customer, I paid the invoice". */
  framed: boolean;
}

interface Target extends Meaning {
  id: string;
  asked: number;
}

/** Where a clause stands in the message. */
interface Place {
  /** True while only answers and small talk came before it: the message has not turned to the task yet. */
  lead: boolean;
  /** True when the message is read as answers and small talk only, with no task text beside them. */
  alone: boolean;
}

/** The items a clause points at. `all` is every waiting item, whatever was listed. */
interface Pointed {
  ids: string[];
  all: boolean;
}

type Finding = { kind: "done"; ids: string[] } | ({ kind: "stop" } & Pointed) | ({ kind: "snooze"; minutes: number; stated: boolean } & Pointed);

/** Small talk around an answer. A clause made only of these keeps the answer part of the message going. */
const CHATTER = wordSet(
  "ok okay k kk yes yeah yep yup no nope nah hey hi hello thanks thank you ty sure alright all fine cool great nice good got it right sorry tact claude please well so oh ah hmm um and but then also btw fyi lgtm looks not yet",
);
/** Words before the point of a clause: "ok tomorrow", "please stop reminding me". */
const LEAD = wordSet(
  "ok okay yes yeah yep yup hey hi please just already finally well so oh and but then also actually honestly look listen ugh fine alright sure tact claude btw fyi",
);
const ASKING = wordSet("can could would will");
const QUESTION_VERB = wordSet("did do does have has had is are was were");
const ASKED_OF = wordSet("you they we he she i u ya anyone someone somebody");
/** "Done, continue": an order to carry on, with no work of its own. */
const GO_ON = /^(?:(?:now|so|please|ok|okay) )?(?:keep going|continue|go on|go ahead|carry on|proceed|next)(?: (?:now|please|then))?$/;
const TAKES_BACK = wordSet("no nope nah not yet sorry");
/** Words after the point of a clause: "drop it already", "done now thanks". */
const TRAIL = wordSet("please pls already again anymore now today yesterday finally too thanks thank you man ever earlier");
/**
 * With one of these a clause is a plan, a wish or a condition, or it reports something other than the ask:
 * "I will", "when it's done", "to be approved", "I sent the wrong file", "everything except the email".
 */
const HEDGE = wordSet(
  "will ill gonna going should shall must need needs want wants wanna if when once unless until till whether can could would might may lets let almost nearly half part partly partially only maybe perhaps probably try trying be being get getting waiting awaiting pending wrong mistake accident accidentally except instead other another different",
);
/** Verbs that fit any ask. "I did the DNS thing" goes by its object, because no ask starts with "do". */
const GENERIC = wordSet("do finish complet handl sort");
/** Verbs that do the thing by being said: "I approve" is the approval. */
const PERFORMATIVE = wordSet("approv confirm accept agre authoriz authoris consent");
const SUBJECT = wordSet("i we ive weve");
const HELPER = wordSet("have just already finally also now all both actually hereby");
const COPULA = wordSet("is are was were its thats theyre been got");
const OBJECT_START = wordSet("the my that this your you a an both all it them those these our");
const SOMEONE_ELSE = wordSet("you they he she");
/** A sentence that opens with one of these describes a case, so what follows its comma is not a report. */
const FRAME = wordSet("as when whenever if once where suppose imagine given scenario");
/** Words that say when, not what: "I approved it this morning" names no object. */
const WHEN = wordSet(
  "morning afternoon evening night last ago earlier hour hours minute minutes day days week weeks month months year years monday tuesday wednesday thursday friday saturday sunday weekend",
);
/** Verbs whose past form is the base form. They count as past only after "I" or a form of "is". */
const SAME_FORM = wordSet("set reset put read cut");
const ONE_THING = wordSet("it that this");
/** Words that rename an ask without making it another one: "I approved the email draft". */
const SAME_THING = wordSet("draft version copy final whole thing stuff bit");
const EVERY_THING = wordSet("them all everything those these");

/** "Done", "it's done", "did it", "I've done that", "I got it done". Not "I'm done", which is as often about the day as about the ask. */
const BARE_DONE =
  /^(?:(?:its|it is|thats|that is|this is) )?(?:all )?(?:done|finished|completed)$|^(?:(?:i|we|ive|weve|i have|we have) )?(?:just |already )?(?:did|done|finished|completed)(?: (?:it|that|this|them|so))?$|^(?:i|we|ive|weve) (?:just |already )?got (?:it|that|this|them) done$/;
/** The word the fifth reminder offers, as a whole message. */
const BARE_STOP = /^stop(?: (?:it|that|this))?$/;
/**
 * Orders to stop the reminders: "stop reminding me", "shut up", "stop asking", "no more reminders". The frame is
 * the whole clause and its object is the one group, so "stop the server" and "stop asking for confirmation
 * before every edit" are left alone.
 */
const STOP_FRAMES = [
  // The first three can only be about reminders. The rest are said about the work as often: "shut up and fix the build".
  /^(?:no more|enough|enough of the|enough with the|stop the|stop with the) (?:reminders?|nagging|nags)(?: (?:about|for) (.+))?$/,
  /^(?:stop|quit) (?:reminding|nagging|bugging|bothering|pestering|hounding|pinging) (?:me|us)(?: (?:about|to|for|of) (.+))?$/,
  /^(?:dont|do not|never) (?:remind|nag|bug|bother|ping) (?:me|us)(?: (?:about|to|for|of) (.+))?$/,
  /^(?:shut up|leave me alone)(?: (?:about|with) (.+))?$/,
  /^(?:stop|quit) (?:asking|telling|nagging|reminding)(?: (?:me|us))?(?: (?:about|to|for) (.+))?$/,
  /^(?:dont|do not) ask (?:me|us)(?: (?:about|to|for) (.+))?$/,
];
const ABOUT_REMINDERS = 3;
/** A refusal. It names one thing: "I'm not doing that", "I won't pay the invoice". */
const REFUSE_FRAMES = [
  /^(?:(?:im|i am|were|we are) )?not (?:doing|going to do|gonna do|going to|gonna) (.+)$/,
  /^(?:i|we) (?:wont|will not|refuse to|dont want to|do not want to|am not going to) (?:do )?(.+)$/,
];
/** "Drop it", "forget the email one". Not "forget everything", which is about memory. */
const DROP_FRAME = /^(?:drop|forget(?: about)?) (?!everything|about)(.+)$/;
/** With a time and nothing else: "later", "tomorrow", "I'll do it next week", "I can't do it today". */
const BARE_LATER =
  /^(?:(?:ill|i will|i can|i cant|i cannot|cant|we will|will|gonna|im gonna|im going to|i am going to|let me|lets)(?: (?:do|handle|sort|finish|get to|look at|take care of|deal with|get)(?: (?:it|that|this|them|it done|that done))?)?)?$/;
const REMIND_ME = /^(?:remind|ask|ping|nudge) (?:me|us)(?: (?:about|to|for|of) (.+))?$/;
const I_WILL = /^(?:ill|i will|i can|we will|will|gonna|im gonna|im going to|i am going to|let me|lets) (\S+)(?: (.+))?$/;
/** The word for putting a reminder off: "snooze", "snooze it for a day", "snooze the invoice". */
const SNOOZE_IT = /^snooze(?: (.+))?$/;

const numberMap = (text: string) => new Map([...pairs(text)].map(([word, amount]) => [word, Number(amount)] as const));
const UNIT_MINUTES = numberMap("minute:1 minutes:1 min:1 mins:1 hour:60 hours:60 hr:60 hrs:60 day:1440 days:1440 week:10080 weeks:10080 month:43200 months:43200");
/** "2h", "30m", "3d", "1w". */
const SHORT_UNIT = numberMap("m:1 h:60 d:1440 w:10080");
const QUANTITY = numberMap("a:1 an:1 one:1 two:2 three:3 four:4 five:5 six:6 seven:7 eight:8 nine:9 ten:10 couple:2 few:3 half:0.5");
/** Words that lead into a length of time: "in 2 hours", "give me a day". */
const TIME_LEAD = wordSet("in for within another after about around roughly");
/** Words left over around a time that say nothing: "maybe later", "until tomorrow", "a little later". */
const TIME_NOISE = wordSet("maybe perhaps probably sometime some again instead until till a little");
const PART_OF_DAY = wordSet("morning afternoon evening night");

const isPast = (token: string | undefined) =>
  token !== undefined && (PAST_FORMS.has(token) || (token.length > 3 && token.endsWith("ed") && !LOOKS_PAST.has(token)));
const isNumber = (word: string) => /^\d+$/.test(word);
const onlyOne = (targets: Target[]) => (targets.length === 1 ? [targets[0].id] : []);
const isChatter = (tokens: string[]) => tokens.every((token) => CHATTER.has(token)) || /^(?:thanks|thank you)(?: (?:so|very))?(?: much)?(?: for (?:that|this|it|the \w+))?$/.test(tokens.join(" "));

/** The words of an object that name something. "It this morning" and "it 2 hours ago" name nothing. */
function objectStems(object: string[]): string[] {
  return object
    .filter((token, at) => !FILLER.has(token) && !WHEN.has(token) && !(isNumber(token) && WHEN.has(object[at + 1] ?? "")))
    .map(stem);
}

/** The clause without its opening small talk. `request` marks "can you ...", an order even when it ends in a question mark. */
function opening(tokens: string[]): { words: string[]; request: boolean } {
  let start = 0;
  let request = false;
  while (start < tokens.length) {
    if (LEAD.has(tokens[start])) start += 1;
    else if (ASKING.has(tokens[start]) && tokens[start + 1] === "you") {
      start += 2;
      request = true;
    } else break;
  }
  return { words: tokens.slice(start), request };
}

function dropTrail(tokens: string[]): string[] {
  let end = tokens.length;
  while (end > 0 && TRAIL.has(tokens[end - 1])) end -= 1;
  return tokens.slice(0, end);
}

/** "The invoice was paid last week" and "paid 2 days ago" without the words that say when. */
function dropWhen(tokens: string[]): string[] {
  let end = tokens.length;
  while (end > 1 && (WHEN.has(tokens[end - 1]) || (end < tokens.length && (isNumber(tokens[end - 1]) || tokens[end - 1] === "this")))) end -= 1;
  return tokens.slice(0, end);
}

/**
 * The message as short clauses. Only the first REPLY_WINDOW characters are read, nothing after a code fence, and
 * no quoted line: pasted material is data, not the person's answer.
 */
function clausesOf(request: string): Clause[] {
  const clauses: Clause[] = [];
  for (const line of request.slice(0, REPLY_WINDOW).split("```", 1)[0].split(/\r\n?|\n/)) {
    if (line.trimStart().startsWith(">")) continue;
    const parts = cleanText(line)
      .replace(/[\u2013\u2014]| - /g, ", ")
      .split(/([.!?;,](?= |$)| (?:and|but|then) )/);
    let subject = "";
    let framed = false;
    for (let index = 0; index < parts.length; index += 2) {
      const raw = parts[index].trim();
      const tokens = tokensOf(raw);
      if (tokens.length === 0) continue;
      // "I approved the email and paid the invoice": the second half borrows the "I" of the first.
      const joined = index > 0 && parts[index - 1].startsWith(" ");
      if (joined && subject !== "" && isPast(tokens[0])) tokens.unshift(subject);
      const question = `${raw}${parts[index + 1] ?? ""}`.includes("?");
      const before = clauses[clauses.length - 1];
      // "Snooze the email and the invoice" has one object made of two. "... and the header is broken" is a new clause.
      const listed = before !== undefined && (before.tokens.includes("about") || ["snooze", "drop"].includes(opening(before.tokens).words[0]));
      if (listed && parts[index - 1] === " and " && OBJECT_START.has(tokens[0]) && !tokens.some((token) => COPULA.has(token))) {
        before.raw += ` and ${raw}`;
        before.tokens.push("and", ...tokens);
        before.question ||= question;
        continue;
      }
      if (/^[.!?;]/.test(parts[index - 1] ?? "")) framed = false;
      const first = opening(tokens).words[0];
      subject = SUBJECT.has(first) ? first : joined ? subject : "";
      const disputed = /^ but $/.test(parts[index + 1] ?? "") || (parts[index + 1] === "," && /^\s*but\b/i.test(parts[index + 2] ?? ""));
      clauses.push({ raw, tokens, question, framed, ...(disputed ? { disputed } : {}) });
      framed ||= FRAME.has(first);
    }
  }
  return clauses;
}

/**
 * The item a verb and its object point at. The verb has to be the item's own ("approved" for "Approve the launch
 * email"), so "we launched" never closes an item that merely mentions a launch. With an object, the item sharing
 * most of its words wins, and a tie is nobody. A number in the object has to be the item's: "I paid invoice 13"
 * is not about invoice 12. With no object, or just "it", the verb must fit exactly one item, and the clause must
 * be an answer: "I fixed it" deep in a message is about the work.
 */
function byVerb(verb: string, object: string[], targets: Target[], lead: boolean): string[] {
  const head = stem(verb);
  const candidates = targets.filter((target) => target.head === head);
  const stems = objectStems(object);
  if (stems.length === 0) return lead ? onlyOne(candidates) : [];
  let best: string[] = [];
  let top = 0;
  for (const candidate of candidates) {
    // Every word has to be the item's: "I approved the email from legal" is about another email.
    if (stems.some((word) => !candidate.stems.has(word) && !SAME_THING.has(word))) continue;
    const score = stems.filter((word) => candidate.stems.has(word)).length;
    if (score > top) [top, best] = [score, [candidate.id]];
    else if (score === top && score > 0) best.push(candidate.id);
  }
  return best.length === 1 ? best : [];
}

/**
 * The item a state points at: "the invoice is paid", "invoice paid". The words before the verb come from
 * anywhere in a sentence ("make the page say the invoice is paid"), so every one of them has to be the item's.
 * A verb that fits any ask ("the DNS record is done") goes by those words alone, and only in an answer.
 */
function byState(verb: string, subject: string[], targets: Target[], lead: boolean): string[] {
  const head = stem(verb);
  const anyAsk = GENERIC.has(head);
  if (anyAsk && !lead) return [];
  const candidates = anyAsk ? targets : targets.filter((target) => target.head === head);
  const stems = objectStems(subject);
  if (stems.length === 0) return lead ? onlyOne(candidates) : [];
  return onlyOne(candidates.filter((candidate) => stems.every((word) => candidate.stems.has(word))));
}

/**
 * The same for something the person says they did or will do. A verb that fits any ask ("did", "finished",
 * "sorted") goes by its object: the one item that holds every word of it.
 */
function byAct(verb: string, object: string[], targets: Target[], lead: boolean): string[] {
  const found = byVerb(verb, object, targets, lead);
  if (found.length > 0 || !GENERIC.has(stem(verb))) return found;
  const stems = objectStems(object);
  if (stems.length === 0) return lead ? onlyOne(targets) : [];
  return onlyOne(targets.filter((target) => stems.every((word) => target.stems.has(word))));
}

/** Every item that contains all the words of a topic: "about the email" is each open item that mentions an email. */
function byTopic(topic: string[], targets: Target[]): string[] {
  const split = topic.lastIndexOf("and");
  if (split > 0) {
    // "The email and the invoice": both halves have to name something, or the list was not understood.
    const halves = [topic.slice(0, split), topic.slice(split + 1)].map((half) => byTopic(half, targets));
    return halves.every((ids) => ids.length > 0) ? [...new Set(halves.flat())] : [];
  }
  const stems = [...new Set(topic.filter((token) => !FILLER.has(token)).map(stem))];
  if (stems.length === 0) return [];
  return targets.filter((target) => stems.every((word) => target.stems.has(word))).map((target) => target.id);
}

/**
 * Whether a clause says a thing is done, and which. "Done" and "did it" close the only open item. A statement
 * closes the item with that verb: "I approved the email", "I approve", "the invoice is paid", and, at the start
 * of a message, "it's paid", "invoice paid" and "sent". A clause with a negation, a plan or a condition never
 * closes ("not done yet", "send it when done", "to be approved").
 */
function doneIds(tokens: string[], targets: Target[], lead: boolean, disputed = false): string[] {
  if (tokens.some((token) => NEGATION.has(token) || HEDGE.has(token))) return [];
  const words = dropWhen(dropTrail(tokens));
  if (BARE_DONE.test(words.join(" "))) return lead ? onlyOne(targets) : [];
  if (SUBJECT.has(words[0])) {
    let at = 1;
    while (HELPER.has(words[at])) at += 1;
    const verb = words[at];
    const said = verb !== undefined && (isPast(verb) || SAME_FORM.has(verb) || PERFORMATIVE.has(stem(verb)));
    if (said) return byAct(verb, words.slice(at + 1), targets, lead);
  }
  if (disputed) return [];
  const last = words.length - 1;
  if (last >= 1 && (isPast(words[last]) || SAME_FORM.has(words[last]))) {
    let link = last - 1;
    while (link > 0 && HELPER.has(words[link])) link -= 1;
    if (COPULA.has(words[link])) return byState(words[last], words.slice(0, link), targets, lead);
    // "Invoice paid" and "all sent": the same statement with "is" left out. "The record you added" is someone
    // else's work, and "it worked" has a subject of its own that names no ask.
    const subject = words.slice(0, last);
    const theirs = words.some((word) => SOMEONE_ELSE.has(word));
    const named = objectStems(subject).length > 0 || subject.every((word) => HELPER.has(word));
    if (lead && isPast(words[last]) && !theirs && named) return byState(words[last], subject, targets, true);
  }
  if (!lead) return [];
  if (isPast(words[0])) {
    // "Paid invoice 12" is a report. "Paid plans need a badge" is not, so a bare noun has to be the item's own.
    const object = words.slice(1);
    return object.length === 0 || OBJECT_START.has(object[0]) ? byAct(words[0], object, targets, lead) : byState(words[0], object, targets, lead);
  }
  // "Approve" and "approve it" answer an ask to approve. With a named object it is as likely an order to the agent.
  return PERFORMATIVE.has(stem(words[0] ?? "")) && words.slice(1).every((word) => ONE_THING.has(word)) ? byVerb(words[0], [], targets, lead) : [];
}

interface Wait {
  /** Minutes to wait, or null when the clause names no time. */
  minutes: number | null;
  /** True for a stated length ("in 2 hours"), false for a vague one ("later"). */
  stated: boolean;
  /** The clause without its time words. */
  rest: string[];
}

/** A length of time starting at one word: "2 hours", "an hour", "a couple of days", "half an hour", "2h". */
function lengthAt(tokens: string[], start: number): { minutes: number; size: number } | null {
  let at = start;
  if (tokens[at] === "a" && (tokens[at + 1] === "couple" || tokens[at + 1] === "few")) at += 1;
  const word = tokens[at] ?? "";
  const short = /^(\d{1,4})([mhdw])$/.exec(word);
  if (short) return { minutes: Number(short[1]) * (SHORT_UNIT.get(short[2]) ?? 0), size: 1 };
  const amount = /^\d{1,4}$/.test(word) ? Number(word) : QUANTITY.get(word);
  if (amount === undefined) return null;
  at += 1;
  if (tokens[at] === "of" || (word === "half" && (tokens[at] === "an" || tokens[at] === "a"))) at += 1;
  const unit = UNIT_MINUTES.get(tokens[at] ?? "");
  return unit === undefined ? null : { minutes: amount * unit, size: at + 1 - start };
}

/**
 * Find when the person means: "tomorrow", "next week", "in 2 hours", or a vague "later" and "not now", which
 * stand for the next session. "Today" and "now" are a time only after a negation ("I'm not doing that today").
 */
function takeTime(tokens: string[]): Wait {
  const rest: string[] = [];
  let stated: number | null = null;
  let vague = false;
  let negated = false;
  for (let at = 0; at < tokens.length; at += 1) {
    const [word, next, third] = [tokens[at], tokens[at + 1], tokens[at + 2]];
    const length = lengthAt(tokens, at);
    const soon = word === "now" || word === "today" ? 1 : word === "right" && next === "now" ? 2 : 0;
    let found: number | null = null;
    let size = 0;
    if (word === "day" && next === "after" && third === "tomorrow") {
      [found, size] = [2 * DAY, 3];
      if (rest[rest.length - 1] === "the") rest.pop();
    } else if (word === "tomorrow") [found, size] = [DAY, PART_OF_DAY.has(next) ? 2 : 1];
    else if (word === "next" && (next === "week" || next === "month")) [found, size] = [next === "week" ? WEEK : MONTH, 2];
    else if (length) {
      [found, size] = [length.minutes, length.size];
      while (TIME_LEAD.has(rest[rest.length - 1])) rest.pop();
      if (rest[rest.length - 2] === "give" && ["me", "it", "us"].includes(rest[rest.length - 1])) rest.splice(-2);
    } else if (word === "tonight" || word === "later" || (word === "for" && next === "now") || ((word === "another" || word === "other") && next === "time")) {
      [vague, size] = [true, word === "later" || word === "tonight" ? 1 : 2];
    } else if (soon > 0 && negated) {
      [vague, size] = [true, soon];
      if (rest[rest.length - 1] === "not") rest.pop();
    }
    if (found !== null) stated ??= found;
    // "Not until next week" puts it off. A bare "not tomorrow" or "not later" is left unread.
    if (size > 0 && rest[rest.length - 2] === "not" && ["until", "till", "before"].includes(rest[rest.length - 1])) rest.splice(-2);
    if (size > 0) at += size - 1;
    else {
      negated ||= NEGATION.has(word);
      rest.push(word);
    }
  }
  const minutes = stated ?? (vague ? NEXT_SESSION : null);
  return {
    minutes: minutes === null ? null : Math.min(SNOOZE_MAX, Math.max(SNOOZE_MIN, Math.round(minutes))),
    stated: stated !== null,
    rest: minutes === null ? rest : rest.filter((word) => !TIME_NOISE.has(word)),
  };
}

/**
 * What the object of an order points at. "It" is the only open item and "all of them" is everything, both only
 * where the caller reads the clause as an answer. Anything else is a topic: every item that holds all its words,
 * or with `single`, the one item that does. Nothing is returned when it points at no item.
 */
function pointedAt(object: string, targets: Target[], answer: boolean, single: boolean): Pointed | null {
  const words = object.split(" ").filter((word) => word !== "one" && word !== "of");
  if (words.every((word) => ONE_THING.has(word))) return answer && targets.length === 1 ? { ids: onlyOne(targets), all: false } : null;
  if (words.every((word) => EVERY_THING.has(word))) return answer ? { ids: [], all: true } : null;
  const ids = byTopic(words, targets);
  return ids.length === 1 || (ids.length > 1 && !single) ? { ids, all: false } : null;
}

/**
 * Whether a clause tells the agent to stop. With no object it means every reminder ("stop reminding me", "shut
 * up"), and counts only as an answer: later in a message the same words are as likely copy for a button. With
 * an object it means the items about that ("shut up about the email"). A refusal names one thing ("I won't pay
 * the invoice"), and so does "drop it". The vaguest forms ("I'm not doing that", "drop it") count only as the
 * whole message, and a bare "stop" only once the reminder itself has offered it.
 */
function stopTargets(words: string[], targets: Target[], place: Place): Pointed | null {
  const clause = words.join(" ");
  if (BARE_STOP.test(clause)) {
    const offered = place.alone && targets.length === 1 && targets[0].asked >= OFFERS_CHOICES;
    return offered ? { ids: [targets[0].id], all: false } : null;
  }
  for (const [at, frame] of STOP_FRAMES.entries()) {
    const match = frame.exec(clause);
    if (!match) continue;
    if (match[1] !== undefined) {
      const pointed = pointedAt(match[1], targets, place.lead, false);
      // "Quit asking for approval" shares only the verb with "Approve the launch email". It is about every question.
      const stems = objectStems(match[1].split(" "));
      const onlyVerb = at >= ABOUT_REMINDERS && !place.alone && pointed?.ids.some((id) => stems.every((word) => word === targets.find((target) => target.id === id)?.head));
      return onlyVerb ? null : pointed;
    }
    return (at < ABOUT_REMINDERS ? place.lead : place.alone) ? { ids: [], all: true } : null;
  }
  for (const frame of REFUSE_FRAMES) {
    const match = frame.exec(clause);
    // "That" is the thing waiting only when the refusal is the whole message. Beside other text it is the work.
    if (match) return pointedAt(match[1], targets, place.alone, true);
  }
  // The whole message only: beside other text "drop the email" is as likely about a form field.
  const drop = place.alone ? DROP_FRAME.exec(clause) : null;
  return drop ? pointedAt(drop[1], targets, true, true) : null;
}

/** Which items a clause puts off: "later", "remind me about the email tomorrow", "I'll pay it next week", "snooze it". */
function laterIds(words: string[], targets: Target[], lead: boolean): string[] {
  const clause = words.join(" ");
  if (BARE_LATER.test(clause)) return lead ? onlyOne(targets) : [];
  const remind = REMIND_ME.exec(clause);
  if (remind) {
    // "It" counts only at the start of the message, where it is the thing the reminder was about.
    const words = (remind[1] ?? "").split(" ").filter((word) => !ONE_THING.has(word) && word !== "");
    return words.length > 0 ? byTopic(words, targets) : remind[1] === undefined || lead ? onlyOne(targets) : [];
  }
  const snooze = lead ? SNOOZE_IT.exec(clause) : null;
  if (snooze) {
    const pointed = snooze[1] === undefined ? { ids: onlyOne(targets), all: false } : pointedAt(snooze[1], targets, true, false);
    return pointed?.all ? targets.map((target) => target.id) : (pointed?.ids ?? []);
  }
  const plan = I_WILL.exec(clause);
  return plan ? byVerb(plan[1], (plan[2] ?? "").split(" ").filter(Boolean), targets, lead) : [];
}

/** "Did you pay the invoice" without its question mark, as people type and dictate it. */
const isAsking = (words: string[]) => QUESTION_VERB.has(words[0]) && (ASKED_OF.has(words[1]) || (words[0] !== "did" && OBJECT_START.has(words[1])));

function readClause(clause: Clause, targets: Target[], place: Place): Finding | null {
  const { words: tokens, request } = opening(clause.tokens);
  // "Done?" asks, it does not tell. "Can you stop reminding me?" is still an order.
  if ((clause.question && !request) || clause.framed || isAsking(tokens)) return null;
  const done = clause.question ? [] : doneIds(tokens, targets, place.lead, clause.disputed);
  if (done.length > 0) return { kind: "done", ids: done };
  const wait = takeTime(tokens);
  const words = dropTrail(wait.rest);
  const stop = stopTargets(words, targets, place);
  // "Stop reminding me until tomorrow" and "I'm not doing that today" ask for a pause, not an end.
  if (stop) return wait.minutes === null ? { kind: "stop", ...stop } : { kind: "snooze", ...stop, minutes: wait.minutes, stated: wait.stated };
  // "Snooze" with no time waits for the next session, as "later" does.
  const minutes = wait.minutes ?? (words[0] === "snooze" ? NEXT_SESSION : null);
  if (minutes === null) return null;
  const ids = laterIds(words, targets, place.lead);
  return ids.length > 0 ? { kind: "snooze", ids, all: false, minutes, stated: wait.stated } : null;
}

/** What each clause says, in order, or null for a clause that is no answer. */
function findingsOf(clauses: Clause[], targets: Target[], alone: boolean): (Finding | null)[] {
  let lead = true;
  return clauses.map((clause) => {
    const found = readClause(clause, targets, { lead, alone });
    if (!found) lead &&= isChatter(clause.tokens);
    return found;
  });
}

/**
 * Read the person's new message for an answer to something that is waiting on them. `open` is what
 * openOwnerActions returned. Returns what to close, put off or stop, with the words that said so, or null when
 * the message holds no answer.
 *
 * It is deliberately narrow. "Done" and "did it" close an item only when exactly one is open. A statement needs
 * the item's own verb. "Later" and "tomorrow" put off the only open item, or the one the clause names. A stop
 * with no object stops everything, but only in a message that closes and puts off nothing. Short answers count
 * only at the start of the message, before the task text begins. Anything it cannot place is left for the agent
 * to pass to waiting_on_user.
 */
export function ownerReply(request: string, open: OwnerAction[]): OwnerReply | null {
  if (open.length === 0) return null;
  const targets: Target[] = open.map((item) => ({ id: item.id, asked: item.asked, ...meaningOf(orderOf(item.what)) }));
  const clauses = clausesOf(request);
  // Read first as a message that only answers. A clause left over means it also carries task text, and then the
  // vaguest forms no longer count.
  const asAnswers = findingsOf(clauses, targets, true);
  // Text that was not read (a code fence, a quoted line, the end of a long message) may hold work too.
  const unread = request.includes("```") || request.length > REPLY_WINDOW || /^\s*>/m.test(request);
  const onlyAnswers = !unread && clauses.every((clause, at) => asAnswers[at] !== null || isChatter(clause.tokens) || GO_ON.test(clause.tokens.join(" ")));
  const findings = onlyAnswers ? asAnswers : findingsOf(clauses, targets, false);
  const done = new Set<string>();
  const stop = new Set<string>();
  const later = new Map<string, { minutes: number; stated: boolean }>();
  const said: string[] = [];
  let stopAll = false;
  for (const [at, found] of findings.entries()) {
    if (!found) continue;
    said.push(trimEnd(clauses[at].raw));
    if (found.kind === "stop" && found.all) {
      stopAll = true;
      continue;
    }
    const ids = found.kind === "snooze" && found.all ? targets.map((target) => target.id) : found.ids;
    for (const id of ids) {
      if (found.kind === "done") done.add(id);
      else if (found.kind === "stop") stop.add(id);
      // A stated time beats a vague one in the same message: "later, in 2 hours" means 2 hours.
      else if (!later.has(id) || (found.stated && !later.get(id)?.stated)) later.set(id, { minutes: found.minutes, stated: found.stated });
    }
  }
  if (said.length === 0) return null;
  // "Stop reminding me. I approved the email." is about the email. Stopping everything takes a message that
  // closes and puts off nothing, because it is the one outcome that drops asks the person never saw by name.
  stopAll &&= done.size === 0 && later.size === 0;
  if (stopAll) for (const target of targets) stop.add(target.id);
  // One item gets one outcome: done first, then stop, then later.
  const order = open.map((item) => item.id);
  // "Done, no, not yet" takes it back.
  const takenBack = done.size > 0 && clauses.some((clause, at) => !findings[at] && clause.tokens.some((token) => TAKES_BACK.has(token)));
  const outcome = {
    done: order.filter((id) => done.has(id)),
    snooze: order.flatMap((id) => {
      const wait = later.get(id);
      return wait && !done.has(id) && !stop.has(id) ? [{ id, minutes: wait.minutes }] : [];
    }),
    stop: order.filter((id) => stop.has(id) && !done.has(id)),
    stop_all: stopAll,
    said: cutText(said.join(". "), SAID_MAX),
  };
  return { ...outcome, ...(onlyAnswers && !takenBack && isPlainMessage(request, outcome, open) ? {} : { guess: true as const }) };
}


/** Small talk around a plain answer. Not "please" (an order), not a name (then someone else did it), not "well". */
const BEFORE_ANSWER = wordSet("ok okay yes yeah yep yup hey hi thanks great cool");
const AFTER_ANSWER = /(?:^| )(?:thanks|thank you|now|already|please continue|continue|keep going|go on|carry on)$/;
const OWN = wordSet("the my our this that");
const JOINS = /[,;&+/]|\b(?:and|or|then|plus)\b/i;
const PLAIN_STOP =
  /^(?:(?:please )?(?:(?:stop|quit) (?:reminding|nagging|bugging|bothering|pestering|hounding|pinging)|(?:dont|do not|never) (?:remind|nag|bug|bother|ping)) (?:me|us)|shut up|leave me alone|(?:no more|enough|enough with the|stop the) (?:reminders|nagging))(?: again| anymore)?(?: (?:about|with|for) (.+))?$/;

/**
 * Whether the whole message is one of a few fixed answers. Closing an item tells the agent to go ahead with what
 * waited for it, so nothing is inferred here: "done", "I approved the launch email", "the invoice is paid", "stop
 * reminding me about the email", "later". The verb has to be the item's own, every word has to be the item's, and
 * an item with two parts takes only a bare "done". Any other wording ("well done", "I approved it, right?", "I paid
 * some of it") is for the agent, which can read.
 */
function isPlainMessage(request: string, reply: Pick<OwnerReply, "done" | "stop" | "snooze" | "stop_all">, open: OwnerAction[]): boolean {
  if (request.includes("?")) return false;
  const tokens = tokensOf(cleanText(request));
  while (BEFORE_ANSWER.has(tokens[0]) && tokens.length > 1) tokens.shift();
  let text = tokens.join(" ");
  for (let cut = text.replace(AFTER_ANSWER, ""); cut !== "" && cut !== text; cut = text.replace(AFTER_ANSWER, "")) text = cut;
  const picked = (ids: string[]) => open.filter((item) => ids.includes(item.id)).map((item) => ({ item, ...meaningOf(orderOf(item.what)) }));
  const names = (words: string[], stems: Set<string>) => words.length > 0 && words.every((word) => stems.has(stem(word)));
  const thing = (words: string[], stems: Set<string>) => names(OWN.has(words[0]) ? words.slice(1) : words, stems);
  if (reply.done.length + reply.stop.length === 0) return true; // Only put off: it comes back by itself.
  if (reply.snooze.length > 0 || (reply.done.length > 0 && reply.stop.length > 0)) return false;
  if (reply.stop.length > 0) {
    if (BARE_STOP.test(text)) return reply.stop.length === 1;
    const about = PLAIN_STOP.exec(text);
    if (!about) return false;
    const object = about[1]?.split(" ");
    if (!object || ["it", "this", "that"].includes(about[1])) return reply.stop_all || reply.stop.length === 1;
    return ["them", "all of them", "everything"].includes(about[1]) || picked(reply.stop).every(({ stems }) => thing(object, stems));
  }
  if (reply.done.length !== 1) return false;
  if (/^(?:(?:its|it is|thats|that is) )?(?:all )?done$|^(?:i |we |ive |weve |i have |we have )?(?:just )?(?:did|done) (?:it|that)$/.test(text)) return true;
  const [{ item, head, stems }] = picked(reply.done);
  const theVerb = (word: string | undefined) => word !== undefined && stem(word) === head && head !== stem("get") && (isPast(word) || SAME_FORM.has(word));
  const words = text.replace(/ (?:today|yesterday|this morning|this afternoon|just now)$/, "").split(" ");
  let at = 0;
  if (/^(?:i|we|ive|weve)$/.test(words[0])) {
    at = 1;
    while (["have", "just", "already", "finally"].includes(words[at])) at += 1;
    if (!theVerb(words[at])) return false;
    const object = words.slice(at + 1);
    if (object.length === 1 && (object[0] === "it" || object[0] === "that")) return !JOINS.test(item.what);
    return !JOINS.test(item.what) && thing(object, stems);
  }
  // "The invoice is paid", "it's approved".
  if (!theVerb(words[words.length - 1]) || JOINS.test(item.what)) return false;
  const subject = words.slice(0, -1);
  if (["its", "it is", "thats", "that is"].includes(subject.join(" "))) return true;
  return subject.length >= 3 && subject[subject.length - 1] === "is" && OWN.has(subject[0]) && names(subject.slice(1, -1), stems);
}

/** "Aproved" and "approved" are one word here. */
const loose = (word: string) => stem(word).replace(/(.)\1+/g, "$1");
const CLOSING = wordSet("done finished cancel cancelled canceled skip drop forget sorted handled");

/**
 * The waiting items a message may be about when it is not plainly an answer. Each item is read as if it were the
 * only one, so "done" with three waiting names all three. Nothing is changed on the strength of this.
 */
export function mayAnswer(request: string, open: OwnerAction[]): OwnerAction[] {
  const words = tokensOf(cleanText(request.slice(0, REPLY_WINDOW)));
  const said = new Set(words.map(loose));
  const happened = new Set(words.filter((word) => isPast(word) || SAME_FORM.has(word)).map(loose));
  const short = words.length <= 12;
  const closing = words.some((word) => CLOSING.has(word));
  const theyDid = SUBJECT.has(opening(words).words[0]) && happened.size > 0;
  return open.filter((item) => {
    if (ownerReply(request, [item])) return true;
    const { head, stems } = meaningOf(orderOf(item.what));
    const named = [...stems].some((word) => word !== head && !GENERIC.has(word) && said.has(loose(word)));
    if (happened.has(loose(head))) return named || (words.length <= 5 && head !== "get");
    return named && short && (closing || theyDid);
  });
}

// ---------------------------------------------------------------------------
// Changing the list
// ---------------------------------------------------------------------------

const noChanges = (): OwnerChanges => ({ added: [], done: [], snoozed: [], stopped: [] });

function close(item: OwnerAction, state: "done" | "stopped", words: string, now: Date) {
  item.state = state;
  item.closed_by = words;
  item.updated_at = iso(now);
  delete item.snoozed_until;
}

function putOff(item: OwnerAction, until: Date, now: Date) {
  item.state = "snoozed";
  item.snoozed_until = iso(until);
  item.updated_at = iso(now);
}

/** When a wait of this many milliseconds ends, kept between 10 minutes and 30 days. */
const wakeAfter = (now: Date, wait: number) =>
  new Date(now.getTime() + Math.min(SNOOZE_MAX * MINUTE_MS, Math.max(SNOOZE_MIN * MINUTE_MS, wait)));

/**
 * Apply what ownerReply found. Done wins over stop, and stop over snooze. `stop_all` stops every waiting item,
 * snoozed ones and other projects' included. A reply with no words changes nothing: only what the person said
 * closes an item.
 */
export async function applyOwnerReply(store: Store, userId: string, reply: OwnerReply | null, now: Date, within: (item: OwnerAction) => boolean = () => true): Promise<OwnerChanges> {
  const changed = noChanges();
  if (!reply || cleanText(reply.said) === "") return changed;
  const list = await read(store, userId, now);
  const words = keptWords(reply.said);
  for (const item of list.filter((entry) => isLive(entry) && within(entry))) {
    const wait = reply.snooze.find((entry) => entry.id === item.id);
    if (reply.done.includes(item.id)) {
      close(item, "done", words, now);
      changed.done.push(item.id);
    } else if (reply.stop_all || reply.stop.includes(item.id)) {
      close(item, "stopped", words, now);
      changed.stopped.push(item.id);
    } else if (wait) {
      putOff(item, wakeAfter(now, wait.minutes * MINUTE_MS), now);
      changed.snoozed.push(item.id);
    }
  }
  if (changed.done.length + changed.stopped.length + changed.snoozed.length > 0) await write(store, userId, list);
  return changed;
}

const ISO_WITH_ZONE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,9})?)?(?:Z|[+-]\d{2}:?\d{2})$/i;

/** When a snooze ends, or a sentence that says why the time given cannot be used. */
function wakeTime(input: { until?: string; minutes?: number }, now: Date): Date | string {
  // Minutes win over a date: an agent's clock can be wrong, a length of time cannot.
  if (input.minutes !== undefined) return wakeAfter(now, input.minutes * MINUTE_MS);
  if (input.until === undefined) return wakeAfter(now, NEXT_SESSION * MINUTE_MS);
  const until = ISO_WITH_ZONE.test(input.until) ? Date.parse(input.until) : Number.NaN;
  if (!(until > now.getTime())) {
    return `Nothing changed. until must be an ISO date-time with a zone, later than now (${iso(now)}). Or pass minutes.`;
  }
  return wakeAfter(now, until - now.getTime());
}

type Parsed = z.infer<typeof WaitingOnUserInput>;

/** The items an answer is about, or a sentence that says why none could be picked. */
function pick(list: OwnerAction[], input: Parsed): OwnerAction[] | string {
  const live = list.filter(isLive);
  if (input.all) return live.filter((item) => input.project === undefined || item.project === input.project);
  const ids = [...new Set([...(input.ids ?? []), ...(input.id ? [input.id] : [])])].filter(Boolean);
  if (ids.length > 0) {
    const missing = ids.filter((id) => !live.some((item) => item.id === id));
    if (missing.length > 0) return `Nothing changed. No waiting item has the id ${missing.join(", ")}. Use an id from the open list.`;
    return live.filter((item) => ids.includes(item.id));
  }
  const awake = live.filter((item) => item.state === "open");
  // With nothing open the answer is about what was put off: "I approved it after all".
  const open = awake.length > 0 ? awake : live;
  return open.length < 2
    ? open
    : `Nothing changed. ${open.length} items are ${awake.length > 0 ? "open" : "snoozed"}: pass the id of the one the person meant, or all when they said all of them.`;
}

/** What one add did, in sentences. */
function addNote(outcome: Added, asked: number): string[] {
  if (asked === 0) return ["Nothing was added: pass items, each with what the person must do."];
  const already = outcome.items.length - outcome.added.length;
  return [
    ...(outcome.added.length > 0 ? [`Added ${outcome.added.length}.`] : []),
    ...(already > 0 ? [`${already} already on the list: no second copy was made.`] : []),
    ...outcome.notes,
  ];
}

/** Up to 3 snoozed items, so the agent knows they exist and when they come back. */
function snoozedNote(list: OwnerAction[], now: Date): string[] {
  const snoozed = list.filter((item) => item.state === "snoozed");
  if (snoozed.length === 0) return [];
  const shown = snoozed
    .slice(0, REMIND_SHOWN)
    .map((item) => `${item.id} (${trimEnd(item.what)}) for ${span(-minutesBetween(item.snoozed_until ?? iso(now), now))} more`);
  return [`Snoozed: ${shown.join(", ")}${snoozed.length > shown.length ? `, and ${snoozed.length - shown.length} more` : ""}.`];
}

/** What recording the person's answer did, in sentences. */
function answerNote(action: "done" | "snooze" | "stop", count: number, wake: Date, now: Date): string {
  const [they, them] = count === 1 ? ["It", "it"] : ["They", "them"];
  if (action === "snooze") {
    return `Snoozed ${count} for ${span((wake.getTime() - now.getTime()) / MINUTE_MS)}. ${they} ${count === 1 ? "comes" : "come"} back after that.`;
  }
  if (action === "done") return `Closed ${count} in the person's words.`;
  return `Stopped ${count} in the person's words. ${they} ${count === 1 ? "stays" : "stay"} off the list for 30 days: bring ${them} back only if the person asks, with their words in said.`;
}

/**
 * The waiting_on_user tool: add things only the person can do, list them, or record the person's answer.
 * Done, snooze and stop need `said`, the person's own words, and change nothing without it. The reply carries
 * the open items, what changed, the line to end the agent's reply with, and what to do now.
 *
 * An add here is the agent's own call, so it can put back what the person said was done, and with `said` (the
 * person asking for it) what they stopped. It counts a reminder like remindOwner does.
 */
export async function waitingOnUser(
  store: Store,
  userId: string,
  rawInput: WaitingOnUserInput,
  options: { now: Date; project?: string },
): Promise<WaitingOnUserResult> {
  const input = WaitingOnUserInput.parse(rawInput);
  const { now } = options;
  const project = scopeOf(input.project ?? options.project);
  const list = await read(store, userId, now);
  const changed = noChanges();
  const note: string[] = [];
  let touched = false;

  if (input.action === "add") {
    const outcome = addTo(list, userId, project, input.items ?? [], { source: "agent", now, direct: true, said: input.said });
    changed.added = outcome.added;
    touched = outcome.touched;
    note.push(...addNote(outcome, input.items?.length ?? 0));
  } else if (input.action === "list") {
    note.push(...snoozedNote(list, now));
  } else if (!input.said) {
    note.push("Nothing changed. Only the person's own words close, snooze or stop an item: pass them in said.");
  } else {
    const picked = pick(list, input);
    const wake = input.action === "snooze" ? wakeTime(input, now) : now;
    if (typeof picked === "string") note.push(picked);
    else if (typeof wake === "string") note.push(wake);
    else if (picked.length === 0) note.push("Nothing changed. Nothing is waiting.");
    else {
      const ids = picked.map((item) => item.id);
      const words = keptWords(input.said);
      for (const item of picked) {
        if (input.action === "snooze") putOff(item, wake, now);
        else close(item, input.action === "done" ? "done" : "stopped", words, now);
      }
      changed[input.action === "snooze" ? "snoozed" : input.action === "done" ? "done" : "stopped"] = ids;
      touched = true;
      note.push(answerNote(input.action, ids.length, wake, now));
      if (input.action === "snooze" && input.minutes === undefined && Date.parse(input.until ?? "") > wake.getTime()) {
        note.push("That is the longest wait there is: tell the person it comes back sooner than they said.");
      }
    }
  }

  const result = remind(list, project, now);
  if (touched || result?.counted) await write(store, userId, list);
  note.push(
    result
      ? "End your reply with the say line. When the person answers, call waiting_on_user with their words in said."
      : "Nothing is waiting on the person. Carry on.",
  );
  return {
    open: ordered(list, project).map(viewAt(now)),
    changed,
    say: result?.reminder.say ?? null,
    rule: RULE,
    next: note.join(" "),
  };
}

/** Remove every stored item for an account (called on account deletion). Returns how many there were. */
export async function clearOwnerActions(store: Store, userId: string): Promise<number> {
  const entry = await store.cacheGet(key(userId));
  const count = Array.isArray(entry?.output) ? entry.output.length : 0;
  if (count > 0) await store.cacheSet({ key: key(userId), tool: "owner", output: [], ttlSeconds: 1 });
  return count;
}
