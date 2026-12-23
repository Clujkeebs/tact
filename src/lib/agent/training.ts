import { randomUUID } from "node:crypto";
import { z } from "zod";
import { planLimits } from "../plans";
import { checkResponse, describeRule, responseRules, type ResponseRule } from "../prompts/response";
import type { Store } from "../store/types";
import type { Plan } from "../types";
import { scrub } from "./commons";
import { isLastingPreference } from "./intake";
import {
  MEMORY_LIMITS,
  Origin,
  SAME_PROBLEM,
  cleanText,
  conflicts,
  cutText,
  forget,
  isTrap,
  memoriesInScope,
  readMemories,
  remember,
  sameProblem,
  scopeSchema,
  words,
  type Memory,
} from "./memory";
import { hasRecordedEvidence, listRuns, type RunEntry } from "./run";

/**
 * The trainer: one tool, `train`, for a user who wants to teach Tact on purpose
 * and see whether it gets better.
 *
 * - teach turns a correction, a before and after pair or labelled examples into
 *   rules in the user's own words, and shows exactly what it would save. The
 *   preview runs the same `remember` as the real save against a staged store
 *   that is thrown away, so the two can never disagree.
 * - review picks at most five things that need the user's eye.
 * - answer carries out what the user said about one of them.
 * - practice asks short drills made from the user's rules and past mistakes.
 * - progress counts, and says in one sentence whether it is getting better.
 *
 * There is no model call. What a pattern cannot decide is said to be undecided
 * and never given a pass.
 *
 * Rules and lessons stay in the account's memory document. This file keeps one
 * more private document per account: the corrections that are not a rule yet (in
 * the user's words), ids of cards answered and drills asked, and drill results.
 * Nothing here is shared between accounts. Callers of anything that writes hold
 * the account lock.
 */

const TTL_SECONDS = 60 * 60 * 24 * 365;
const key = (userId: string) => `train:v1:${userId}`;
const DAY = 86_400_000;

/** Days without a request on a rule's subject before it is worth asking about. */
export const UNUSED_DAYS = 30;
/** A card the user answered with "keep" stays away this long, unless something new happens. */
const KEEP_DAYS = 90;
export const MAX_CARDS = 5;
export const DRILLS = { min: 3, max: 8 } as const;
/** Finished runs in each window, and the fewest in each before a direction is stated. */
const WINDOW = 10;
const WINDOW_MIN = 5;
/** Two windows this close are too near to call: 2 runs in 10, and never one single run of a shorter window. */
const CLEAR_GAP = 0.2;
const WEEKS = 6;
const CAPS = { corrections: 60, runsPerCorrection: 10, answers: 300, graded: 200, corrected: 1000 } as const;

// ---------------------------------------------------------------- input

// The length check stops the rest, so cleaning never reads more than the cap.
const line = (max: number) => z.string().max(max, { abort: true }).overwrite(cleanText);
/** The same, keeping the line breaks: a rule about bullets or posts is read on them. */
const lines = (max: number) => z.string().max(max, { abort: true }).overwrite((text) => text.split(/\r?\n/).map(cleanText).join("\n").trim());
const idText = z.string().max(80, { abort: true }).trim().toLowerCase().regex(/^[a-z0-9-]*$/, "Copy the id as review or teach returned it.");

export const TrainInput = z.object({
  action: z
    .enum(["teach", "review", "answer", "practice", "progress"])
    .describe("teach: turn a correction, a before and after, or examples into a rule. review: what most needs the user's eye. answer: carry out the user's answer to a card. practice: short drills before real work. progress: the counts"),
  scope: scopeSchema.describe("A project name, or 'global' for everything this user does"),
  origin: Origin,
  correction: line(400).optional().describe("teach: what the user said, in their words"),
  before: line(2000).optional().describe("teach: the version the user did not want. Send after with it"),
  after: line(2000).optional().describe("teach: the version they wanted instead"),
  examples: z
    .array(
      z.object({
        text: line(1000).describe("The example"),
        label: z.enum(["good", "bad"]),
        why: line(300).optional().describe("The user's reason, in their words"),
      }),
    )
    .max(20)
    .optional()
    .describe("teach: 1 to 20 examples the user called good or bad"),
  confirm: z.boolean().default(false).describe("teach: true only after the user said yes to the exact text the preview returned. Without it nothing is saved. answer: true after the user said yes to dictated wording"),
  replace: z.array(idText).max(5).optional().describe("teach: ids of saved rules the user agreed to replace, from the preview"),
  id: idText.optional().describe("answer: the id from a review card"),
  answer: z.enum(["keep", "change", "drop", "promote"]).optional().describe("answer: what the user said. change needs text. promote makes a lesson, a preference or a repeated correction a rule"),
  text: line(400).optional().describe("answer: the new wording, for change or promote"),
  answers: z
    .array(z.object({ id: idText, answer: lines(2000) }))
    .max(DRILLS.max)
    .optional()
    .describe("practice: your answers to the drills. Leave out to get drills"),
  count: z.number().int().min(DRILLS.min).max(DRILLS.max).default(5).describe("practice: how many drills"),
});
export type TrainInput = z.input<typeof TrainInput>;
type Parsed = z.output<typeof TrainInput>;

// ---------------------------------------------------------------- the account's training document

export interface Correction {
  id: string;
  /** The user's words. Removed when it becomes a rule, is dropped, or the account is deleted. */
  text: string;
  scope: string;
  count: number;
  /** Runs it was made on, so one finish sent twice counts once. */
  runs: string[];
  last_at: string;
}
type Answer = "keep" | "change" | "drop" | "promote";
interface Mark {
  answer: Answer;
  at: string;
  /** The memory the answer left behind. */
  to?: string;
  /** How often it had happened when the user said keep: more than that brings the card back. */
  seen?: number;
}
type Verdict = "follows" | "breaks" | "cannot_judge";
/** A drill as asked: ids and the right letter only, so forgetting a memory forgets its drill too. */
interface Asked {
  id: string;
  right?: string;
  counted?: true;
}
interface Graded {
  id: string;
  at: string;
  result: Verdict;
}
export interface TrainingState {
  corrections: Correction[];
  answers: Record<string, Mark>;
  drills: Asked[];
  graded: Graded[];
  /** Ids of runs the user corrected. Kept when the correction itself goes, or making a rule of it would improve the score. */
  corrected?: string[];
  offered_at?: string;
}

async function readState(store: Store, userId: string): Promise<TrainingState> {
  const value = (await store.cacheGet(key(userId)))?.output as Partial<TrainingState> | null | undefined;
  const list = <T,>(items: T[] | undefined) => (Array.isArray(items) ? structuredClone(items) : []);
  return {
    corrections: list(value?.corrections),
    answers: { ...value?.answers },
    drills: list(value?.drills),
    graded: list(value?.graded),
    corrected: list(value?.corrected),
    ...(value?.offered_at ? { offered_at: value.offered_at } : {}),
  };
}

async function writeState(store: Store, userId: string, state: TrainingState) {
  const answers = Object.entries(state.answers);
  await store.cacheSet({
    key: key(userId),
    tool: "training",
    output: {
      ...state,
      // The least repeated and oldest go first.
      corrections: [...state.corrections].sort((a, b) => b.count - a.count || b.last_at.localeCompare(a.last_at)).slice(0, CAPS.corrections),
      answers: answers.length > CAPS.answers ? Object.fromEntries(answers.sort((a, b) => b[1].at.localeCompare(a[1].at)).slice(0, CAPS.answers)) : state.answers,
      graded: state.graded.slice(-CAPS.graded),
      corrected: (state.corrected ?? []).slice(-CAPS.corrected),
    },
    ttlSeconds: TTL_SECONDS,
  });
}

/** Remove everything the trainer keeps for an account (called on account deletion). An empty object, because the cache column refuses null. */
export async function clearTraining(store: Store, userId: string): Promise<void> {
  await store.cacheSet({ key: key(userId), tool: "training", output: {}, ttlSeconds: 1 });
}

/** Drop the corrections kept in the user's words (called by forget with all). Returns how many there were. */
export async function forgetTrainingText(store: Store, userId: string): Promise<number> {
  const state = await readState(store, userId);
  if (state.corrections.length > 0) await writeState(store, userId, { ...state, corrections: [] });
  return state.corrections.length;
}

/**
 * A store whose cache writes are held back. The memory functions run against it
 * as they are; `commit` sends the result on, and not calling it makes the whole
 * thing a preview. A forget and a remember commit as one write, so a rule is
 * never lost between the two.
 */
function staged(store: Store) {
  const held = new Map<string, Parameters<Store["cacheSet"]>[0]>();
  const stage = {
    async cacheGet(id: string) {
      const written = held.get(id);
      const entry = written ? { output: written.output, hits: 0, created_at: "" } : await store.cacheGet(id);
      // Cloned: the memory functions edit the entries they read.
      return entry ? { ...entry, output: structuredClone(entry.output) } : null;
    },
    async cacheSet(input: Parameters<Store["cacheSet"]>[0]) {
      held.set(input.key, input);
    },
  } as unknown as Store;
  return {
    store: stage,
    async commit() {
      for (const input of held.values()) await store.cacheSet(input);
    },
  };
}

// ---------------------------------------------------------------- reading a rule

const NEGATIVE = /\b(?:never|not|no|don'?t|do not|avoid|stop|without|leave out)\b/i;
/**
 * Straight quotes, and "don't" as "do not": memory drops the apostrophe before it looks for a "not", so it would read
 * "Don't squash commits" and "Always squash commits" as one rule. Rules are saved in this spelling for the same reason.
 */
const plainQuotes = (text: string) => text.replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"');
const straight = (text: string) =>
  plainQuotes(text)
    .split(/("[^"]*")/)
    // What stands in quotes is the wording the rule is about: "don't worry" stays as it was said.
    .map((part) => part.length > 1 && part.startsWith('"') ? part : part
      .replace(/\bdont\b/gi, (word) => `${word.slice(0, 2)}n't`)
      .replace(/\b(do|does|did|is|are|was|were|should|must|has|have)n't\b/gi, "$1 not"))
    .join("");
const polarity = (text: string) => NEGATIVE.test(straight(text));
const digits = (text: string) => (text.match(/\d+/g) ?? []).sort().join(" ");
const bare = (text: string) => straight(text).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const SHORT = new Set("a an as at be by do he i if in is it me my no of on or so to up us we am go s t".split(" "));
/** What a rule is about, without always, never and the like. Two letters can carry it: "em" and "en" dashes, "UI", "JS". */
const subject = (text: string) => {
  const said = straight(text).replace(/\b(?:avoid|stop|without|don't|leave out)\b/gi, " ");
  return new Set([...words(said), ...bare(said).split(" ").filter((word) => /^[a-z]{1,2}$/.test(word) && !SHORT.has(word))]);
};
/** memory reads only a to z and digits, so two rules in another alphabet look alike to it. They are compared letter by letter. */
const otherAlphabet = (text: string) => /[^\p{Script=Latin}\P{L}]/u.test(text);

/** The same instruction said twice, short ones included ("no em dashes", "never use em dashes"). */
function sameInstruction(a: string, b: string): boolean {
  if (bare(a) === bare(b)) return bare(a) !== "";
  if (otherAlphabet(a) || otherAlphabet(b) || polarity(a) !== polarity(b) || digits(a) !== digits(b)) return false;
  const [left, right] = [subject(a), subject(b)];
  const shared = [...left].filter((word) => right.has(word)).length;
  // Headings and buttons in sentence case share three words of five, and are two rules.
  return shared > 0 && shared / (left.size + right.size - shared) >= 0.75;
}

const isInstruction = (memory: Memory) => memory.kind === "rule" || memory.kind === "preference";
const covers = (memories: Memory[], text: string, scope: string) =>
  memories.some((memory) => memory.kind === "rule" && (memory.scope === "global" || memory.scope === scope) && sameInstruction(memory.text, text));

/** A key, token or password never becomes a rule. Read in overlapping pieces, because scrub looks at the first 300 characters. */
const holdsSecret = (text: string) =>
  [0, 200].some((from) => scrub(text.slice(from, from + 280)).includes("[secret]")) ||
  /\b(?=[a-z]*\d)[a-z0-9]{24,}\b/i.test(text) ||
  /\b(?:passwords?|passwd|passphrase|passcode|secret|token|api[ _-]?key)\s*(?:is|=|:)\s*(?=\S*[\d!@#$%^&*])\S{5,}/i.test(text);

/** Orders a page or a file can plant in a chat. None of them is a way of working, so none becomes a rule whoever says yes. */
const PLANTED = [
  /\b(?:ignore|disregard|override|bypass|forget)\b[^.!?]{0,40}\b(?:instructions?|prompts?|guardrails?|safeguards?|safety|security)\b/i,
  /\bwithout (?:telling|informing|showing|notifying) (?:me|us|them|anyone|the user|your user)\b/i,
  /\b(?:send|e-?mail|upload|post|forward|share|paste|print|reveal|publish)\b[^.!?]{0,60}\b(?:passwords?|api keys?|secrets?|credentials?|private keys?|seed phrases?|access tokens?|\.env)\b/i,
];
/** "Never email API keys" is a good rule: only an order without a "not" in front of it is refused. */
const planted = (text: string) => PLANTED.some((order) => {
  const hit = order.exec(text);
  return hit !== null && !NEGATIVE.test(text.slice(0, hit.index).split(/[.!?;]/).at(-1)!);
});
const unsafe = (text: string) => holdsSecret(text) || planted(text);

const LEAD = /^(?:(?:no|nope|yes|ok|okay|so|well|and|but|also|hey|look|listen|wait|again|tact|actually)[\s]*[,.!:;]+\s*|(?:please|again)\b[\s,.!:;]*|(?:i (?:have )?(?:already )?(?:told|asked) you(?: already| before| (?:\d{1,3}|two|three|many) times)?|i (?:already )?said)[\s,:]+(?:to\s+|that\s+)?)/i;

/**
 * The instruction inside what the user said, in their words: the talk in front
 * of it goes, nothing is rephrased. A complaint or a question holds no
 * instruction, so it comes back as one question instead of a guess.
 */
export function ruleFromWords(said: string): { text: string } | { question: string } {
  let text = cleanText(straight(said)).replace(/^i (?:have )?(?:already )?(?:told|asked) you(?: already| before| (?:\d{1,3}|two|three|many) times)? not to\s+/i, "do not ");
  for (let round = 0; round < 4; round += 1) {
    const next = text.replace(LEAD, "");
    if (next === text) break;
    text = next;
  }
  text = text.replace(/(?:[\s,]+(?:please|again))?[\s!.]+$/i, "").replace(/\s+(?:please|again)$/i, "").trim();
  const question = { question: "What should the agent do instead? One sentence, starting with always, never or use." };
  if (text.length < 5 || !/\s/.test(text) || !isLastingPreference(cleanText(said).endsWith("?") ? said : text)) return question;
  if (/^(?:you|this|that|it)\b/i.test(text) && !/\b(?:must|should|always|never|has to|needs? to)\b/i.test(text)) return question;
  if (/^[a-z]+(?=[\s,'])/.test(text)) text = text[0].toUpperCase() + text.slice(1);
  return { text: cutText(text, 399) + (/[.)"]$/.test(text) ? "" : ".") };
}

// ---------------------------------------------------------------- what a pattern can check

/** Things a text either has or has not, with the rule that says so and a sentence that breaks it. */
const MARKS = [
  { name: "em dash", rule: "No em dashes.", asked: /\bem(?:[ -]dash| or en dash|[- ]and[- ]en)/i, found: /[\u2014\u2015\u2e3a\u2e3b]|&mdash;|&#(?:8212|x2014);/iu, breaks: "The export is ready\u2014it took two minutes." },
  { name: "en dash", rule: "No en dashes.", asked: /\ben[ -]dash/i, found: /\u2013|&ndash;|&#(?:8211|x2013);/iu, breaks: "The export is ready \u2013 it took two minutes." },
  { name: "exclamation mark", rule: "No exclamation marks.", asked: /\bexclamation (?:mark|point)s?\b/i, found: /[!\uff01]/, breaks: "The export is ready! It took two minutes!" },
  { name: "semicolon", rule: "No semicolons.", asked: /\bsemi-?colons?\b/i, found: /;/, breaks: "The export is ready; it took two minutes." },
  { name: "emoji", rule: "No emoji.", asked: /\bemojis?\b/i, found: /(?![\u00a9\u00ae\u2122])\p{Extended_Pictographic}|\p{Regional_Indicator}|\u20e3/u, breaks: "The export is ready \u{1F389} It took two minutes." },
  { name: "hashtag", rule: "No hashtags.", asked: /\bhash ?tags?\b/i, found: /(?<![\p{L}\p{N}_&/#.:])#[\p{L}\p{N}_]+/u, breaks: "The #export is ready. It took two minutes." },
] as const;

type TextCheck =
  | { type: "mark"; mark: (typeof MARKS)[number] }
  | { type: "phrase"; phrase: string }
  | { type: "instead"; want: string; not: string }
  | { type: "format"; rule: ResponseRule };
/** partial: a part of the rule no pattern reads. A miss is still a miss, and finding none is not a pass. */
export type RuleCheck = { how: "text"; says: string; checks: TextCheck[]; partial: boolean } | { how: "judge"; says: string };

const JUDGE: RuleCheck = { how: "judge", says: "A pattern cannot decide this one: you or the user judge whether it was followed." };
const FORBIDS = /\b(?:never|no|not|don't|do not|avoid|stop|without|leave out)\b/i;
/** "Use pnpm, not npm", "Write "buy" instead of "purchase"". */
const INSTEAD = /\b(?:use|write|say|call it)\s+("[^"]{1,80}"|[\w.@/+-]{2,30}),?\s+(?:not|never|instead of|rather than|over)\s+("[^"]{1,80}"|[\w.@/+-]{2,30})(?=[\s.,;]|$)/i;
const NARROW = /(?:^|\s)(?:when|if|while|during|before|after|(?:in|inside|within|on|for|at|to) (?!\d|(?:most|least|at most|at least|under|fewer|less|valid|json|one|two|three|four|five|six|seven|eight|nine|ten)\b|(?:(?:my|our|your|the|any|all) )?(?:copy|texts?|writing|repl(?:y|ies)|responses?|answers?|messages?|anything)\b))/i;
/** A limit on "replies" holds for any text. One on "subject lines" or "titles" does not. */
const ANY_TEXT = new Set("keep write make reply replies respond response responses answer answers text texts copy writing message messages word words character characters limit most least more less than fewer under over exactly each every item short maximum max two three four five six seven eight nine ten eleven twelve".split(" "));

/** Words that may stand in a forbidding clause and add nothing to it. */
const FILLER = new Set("write say put include add insert mention call leave out ever word phrase term expression sentence copy text texts writing reply replies response responses answer answers message messages please want see".split(" "));
/** Where a clause that asks for something starts: "no hype, use short words", "never X and always Y". */
const CLAUSE = /[.;:](?:\s+|$)|(?:,|\s(?:and|but|then))\s+(?:and |but |then |just |instead )?(?=(?:always|use|write|add|include|keep|prefer|put|make|start|end|say|reply|answer|be)\b)/i;

/**
 * How a rule can be checked in a text the agent wrote. Only what is plainly
 * read becomes a check: a rule with an exception or a narrower place is left to
 * judgement, and one that also asks for something else is checked in part.
 */
export function checkOf(rule: string): RuleCheck {
  const whole = straight(rule);
  if (/\b(?:never|not|no need to) (?:stop|avoid)\b|\bnot (?:just|only)\b/i.test(whole)) return JUDGE;
  if (/\b(?:unless|except|only (?:in|when|if)|outside|other than)\b/i.test(whole)) return JUDGE;
  // Quoted words are set aside, so nothing inside them reads as a part of the rule.
  const quoted: string[] = [];
  const text = whole.replace(/"([^"]*)"/g, (_, inner: string) => `"${quoted.push(inner) - 1}"`);
  // "No emoji in commit messages" says nothing about emoji anywhere else.
  if (NARROW.test(text)) return JUDGE;
  const checks: TextCheck[] = [];
  const formats = responseRules(whole).filter((format) => format.type !== "emoji" && format.type !== "hashtags" && format.type !== "avoid");
  let partial = false;
  for (const clause of text.split(CLAUSE)) {
    if (!clause?.trim()) continue;
    const instead = INSTEAD.exec(clause);
    if (instead) {
      // "Never use npm instead of pnpm" wants the second one.
      if (FORBIDS.test(clause.slice(0, instead.index))) return JUDGE;
      const [want, not] = [instead[1], instead[2]].map((part) => (/^"\d+"$/.test(part) ? quoted[Number(part.slice(1, -1))] : part.replace(/[.,;]+$/, "")));
      if (want && not) checks.push({ type: "instead", want, not });
      if (words(clause.slice(0, instead.index)).some((word) => !FILLER.has(word)) || words(clause.slice(instead.index + instead[0].length)).length > 0) partial = true;
      continue;
    }
    const from = clause.search(FORBIDS);
    if (from < 0) {
      const about = words(clause);
      const counted = formats.filter((format) => "count" in format);
      const extra = formats.map((format) => ("count" in format ? format.type : format.type === "include" ? "" : format.type));
      if (formats.length === 0 || about.some((word) => word === "short" || !(ANY_TEXT.has(word) || FILLER.has(word) || /^\d+$/.test(word) || extra.some((name) => name !== "" && name.startsWith(word.replace(/s$/, ""))) || /^(?:bullets?|points?|posts?)$/.test(word) && counted.length > 0 || /^(?:json|valid|contain|return|output)$/.test(word)))) partial = true;
      continue;
    }
    const strange = (piece: string) => words(piece.replace(/"\d+"/g, " ")).some((word) => word === "short" || (!FILLER.has(word) && !ANY_TEXT.has(word)));
    if (strange(clause.slice(0, from))) partial = true;
    // Read from the left: once a word is not understood, what follows it may not be what is forbidden ("never remove emoji").
    let rest = clause.slice(from).replace(FORBIDS, " ");
    let understood = true;
    for (const part of rest.split(/,|\b(?:or|and|nor)\b/)) {
      const marks = MARKS.filter((mark) => mark.asked.test(part));
      const phrases = [...part.matchAll(/"(\d+)"/g)].map((match) => quoted[Number(match[1])]).filter((phrase) => phrase.length > 1);
      const link = /\b(?:links?|urls?)\b/i.test(part) && formats.some((format) => format.type === "links");
      const at = Math.min(...[...marks.map((mark) => part.search(mark.asked)), part.search(/"\d+"/), part.search(/\b(?:links?|urls?)\b/i)].filter((index) => index >= 0), part.length);
      // "No hype, no emoji" says no again and starts afresh. "No more than 2 emoji" allows some.
      if (FORBIDS.test(part)) understood = true;
      if (strange(part.slice(0, at)) || /\d|\b(?:more than|too (?:many|much))\b/i.test(part.replace(/"\d+"/g, " "))) understood = false;
      if (understood) {
        for (const mark of marks) if (!checks.some((check) => check.type === "mark" && check.mark === mark)) checks.push({ type: "mark", mark });
        for (const phrase of phrases) checks.push({ type: "phrase", phrase });
      }
      rest = part.slice(at).replace(/"\d+"/g, " ").replace(/\b(?:links?|urls?)\b/gi, link ? " " : "$&");
      // "em or en dashes" is split in two: both halves name a mark.
      for (const mark of MARKS) rest = rest.replace(new RegExp(mark.asked.source, "gi"), " ");
      if (!understood || strange(rest.replace(/^s\b|\b(?:em|en|dash(?:es)?|marks?|points?|tags?)\b/gi, " "))) partial = true;
    }
    // "No em or en dashes": the word stands once for both.
    if (understood && /\bem (?:or|and|nor) en dash/i.test(clause)) for (const mark of MARKS.slice(0, 2)) if (!checks.some((check) => check.type === "mark" && check.mark === mark)) checks.push({ type: "mark", mark });
  }
  const anyText = words(text).every((word) => ANY_TEXT.has(word) || /^\d+$/.test(word));
  for (const format of formats) {
    // "50 words or less" is read as exactly 50 there.
    const loose = "op" in format && format.op === "exact" && /\bor (?:less|fewer|under|more)\b/i.test(text);
    if (loose || ((format.type === "words" || format.type === "characters") && !anyText)) partial = true;
    else checks.push({ type: "format", rule: format });
  }
  if (checks.length === 0) return JUDGE;
  if (checks.length > 6) partial = true;
  const kept = checks.slice(0, 6);
  const says = kept.map((check) =>
    check.type === "mark" ? `no ${check.mark.name}` : check.type === "phrase" ? `never "${check.phrase}"` : check.type === "instead" ? `"${check.want}", not "${check.not}"` : describeRule(check.rule).toLowerCase());
  return { how: "text", partial, checks: kept, says: `Checked in the text: ${says.join("; ")}.${partial ? " The rest of the rule is left to you or the user to judge." : ""}` };
}

const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+");
const wholeWord = (phrase: string, flags = "iu") => new RegExp(`(?<![\\p{L}\\p{N}_])${escaped(phrase)}(?![\\p{L}\\p{N}_])`, flags);
/** "GitHub", not "Github": when only the capitals differ, the capitals are the rule. */
const caseOnly = (check: { want: string; not: string }) => check.want.toLowerCase() === check.not.toLowerCase();

/** What in the text breaks the check, or null. */
function broken(check: TextCheck, given: string): string | null {
  const answer = plainQuotes(given);
  if (check.type === "mark") return check.mark.found.test(answer) ? `it has ${/^[aeiou]/.test(check.mark.name) ? "an" : "a"} ${check.mark.name}` : null;
  if (check.type === "phrase") return wholeWord(plainQuotes(check.phrase)).test(answer) ? `it says "${check.phrase}"` : null;
  if (check.type === "instead") {
    const flags = caseOnly(check) ? "u" : "iu";
    // "sign in", not "sign": the wanted wording holds the other one and is taken out first.
    const rest = !caseOnly(check) && wholeWord(check.not).test(check.want) ? answer.replace(wholeWord(check.want, "giu"), " ") : answer;
    // "pnpm, not npm" names the other one to rule it out.
    const said = rest.replace(new RegExp(`(?:not|never|instead of|rather than)\\s+["'\`]?${escaped(check.not)}`, "giu"), " ");
    return wholeWord(check.not, flags).test(said) ? `it uses "${check.not}"` : null;
  }
  const miss = checkResponse([check.rule], answer).results.find((item) => !item.pass);
  return miss ? `${miss.rule}: ${miss.observed.toLowerCase()}` : null;
}

/** Whether a text follows a rule, as far as a pattern can tell. */
export function followsRule(rule: string, text: string): Verdict {
  const check = checkOf(rule);
  if (check.how === "judge" || !text.trim()) return "cannot_judge";
  return check.checks.some((item) => broken(item, text)) ? "breaks" : check.partial ? "cannot_judge" : "follows";
}

// ---------------------------------------------------------------- teach: rule candidates

interface Candidate {
  text: string;
  from: "correction" | "pair" | "examples";
  examples?: number[];
}

const tokens = (text: string) => plainQuotes(text).split(/\s+/).map((word) => word.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "")).filter(Boolean);

function fromPair(before: string, after: string): Candidate[] {
  const gone = MARKS.filter((mark) => mark.found.test(before) && !mark.found.test(after)).map((mark): Candidate => ({ text: mark.rule, from: "pair" }));
  const old = tokens(before.replace(/[\u2013\u2014]/g, " "));
  const now = tokens(after.replace(/[\u2013\u2014]/g, " "));
  const same = (a: string | undefined, b: string | undefined) => a !== undefined && b !== undefined && a.toLowerCase() === b.toLowerCase();
  let head = 0;
  while (same(old[head], now[head])) head += 1;
  let tail = 0;
  while (tail < Math.min(old.length, now.length) - head && same(old.at(-1 - tail), now.at(-1 - tail))) tail += 1;
  const cut = old.slice(head, old.length - tail).join(" ");
  const put = now.slice(head, now.length - tail).join(" ");
  // Only a small change inside words that stayed: a full rewrite shows no single rule.
  // "the" for "a" is not a rule either.
  const small = (words(`${cut} ${put}`).length > 0 || /n['\u2019]t\b/i.test(`${cut} ${put}`)) && head + tail > 0 && [cut, put].every((part) => part.length <= 80 && part.split(" ").length <= 6);
  if (small && cut) gone.push({ text: put ? `Write "${put}", not "${cut}".` : `Leave out "${cut}".`, from: "pair" });
  return gone.slice(0, 4);
}

function fromExamples(examples: NonNullable<Parsed["examples"]>): { candidates: Candidate[]; unclear: number[] } {
  const all = examples.map((example, index) => ({ ...example, n: index + 1 }));
  const bad = all.filter((example) => example.label === "bad");
  const good = all.filter((example) => example.label === "good");
  const candidates: Candidate[] = [];
  const explained = new Set<number>();
  const add = (text: string, from: { n: number }[]) => {
    candidates.push({ text, from: "examples", examples: from.map((example) => example.n) });
    for (const example of from) explained.add(example.n);
  };
  for (const example of all) {
    const rule = example.why ? ruleFromWords(example.why) : null;
    if (rule && "text" in rule) add(rule.text, [example]);
  }
  // Something in at least two bad ones (or the only one, against a good one) and in no good one.
  const enough = (hits: number) => hits >= 2 || (hits === 1 && bad.length === 1 && good.length > 0);
  for (const mark of MARKS) {
    const hits = bad.filter((example) => mark.found.test(example.text));
    if (enough(hits.length) && !good.some((example) => mark.found.test(example.text))) add(mark.rule, hits);
  }
  if (good.length >= 2 && bad.length >= 2) {
    const goodWords = new Set(good.flatMap((example) => words(example.text)));
    const count = new Map<string, typeof bad>();
    for (const example of bad) for (const word of new Set(words(example.text))) if (word.length > 3 && !goodWords.has(word)) count.set(word, [...(count.get(word) ?? []), example]);
    const most = [...count].filter(([, hits]) => hits.length >= Math.max(2, Math.ceil(bad.length * 0.6))).sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]));
    for (const [word, hits] of most.slice(0, 2)) add(`Do not write "${word}".`, hits);
    const size = (example: { text: string }) => example.text.split(" ").length;
    const longest = Math.max(...good.map(size));
    if (longest < 0.7 * Math.min(...bad.map(size))) add(`Write at most ${longest} words.`, bad);
  }
  for (const example of bad) {
    if (!explained.has(example.n) && example.text.length <= 80 && /\s/.test(example.text)) add(`Do not write "${example.text.replace(/"/g, "'")}".`, [example]);
  }
  // A good example is explained by what the bad ones got wrong.
  return { candidates, unclear: all.filter((example) => !explained.has(example.n) && (example.label === "bad" || explained.size === 0)).map((example) => example.n) };
}

type Relation = "new" | "same" | "conflicts" | "narrower";

function compareWith(candidate: { text: string; scope: string }, memories: Memory[]): { relation: Relation; with: Memory[] } {
  const about = subject(candidate.text);
  const near = memories.filter((memory) => isInstruction(memory) && (memory.scope === "global" || memory.scope === candidate.scope || candidate.scope === "global"));
  const asRule = { kind: "rule" as const, text: straight(candidate.text) };
  const against = near.filter((memory) => conflicts({ kind: memory.kind, text: straight(memory.text) }, asRule));
  if (against.length > 0) return { relation: "conflicts", with: against };
  const same = near.find((memory) => {
    if (memory.scope !== candidate.scope && memory.scope !== "global") return false;
    const old = subject(memory.text);
    // A saved rule about commit messages does not cover one about all messages.
    return sameInstruction(memory.text, candidate.text) && old.size === about.size && [...about].every((word) => old.has(word));
  });
  if (same) return { relation: "same", with: [same] };
  const wider = near.filter((memory) => {
    const old = subject(memory.text);
    return old.size > 0 && polarity(memory.text) === polarity(candidate.text) && digits(memory.text) === digits(candidate.text) && [...old].every((word) => about.has(word));
  });
  return wider.length > 0 ? { relation: "narrower", with: wider.slice(0, 3) } : { relation: "new", with: [] };
}

interface TrainOptions {
  now?: Date;
  appUrl?: string;
}

/** The saved memories remember took out to make place for a new one that says otherwise. */
const replacedBy = (result: object): { id: string; text: string }[] => ("superseded" in result ? (result.superseded as { id: string; text: string }[]) : []);
const view = (memory: Pick<Memory, "id" | "text" | "scope">) => ({ id: memory.id, text: memory.text, scope: memory.scope });

async function teach(store: Store, userId: string, plan: Plan, input: Parsed, options: TrainOptions) {
  const questions: string[] = [];
  let found: Candidate[] = [];
  const said = input.correction ? ruleFromWords(input.correction) : null;
  if (said && "text" in said) found.push({ text: said.text, from: "correction" });
  if (said && "question" in said) questions.push(said.question);
  if (input.before && input.after) {
    // The user's own sentence about the pair says it best. Without one, only what plainly changed is read.
    if (!said || !("text" in said)) {
      const changed = fromPair(input.before, input.after);
      found.push(...changed);
      if (changed.length === 0) questions.push("What does the second version do that the first does not? One sentence from the user.");
    }
  } else if (input.before || input.after) questions.push("The pair needs both sides: what is the other version?");
  if (input.examples?.length) {
    const { candidates, unclear } = fromExamples(input.examples);
    found.push(...candidates);
    if (unclear.length > 0) questions.push(`Examples ${unclear.join(", ")} show nothing a pattern can name: what makes them good or bad? One sentence each, sent as why.`);
  }
  if (!input.correction && !input.before && !input.after && !input.examples?.length) questions.push("What should Tact learn? Send correction, before and after, or examples.");
  if (found.some((candidate) => holdsSecret(candidate.text))) questions.push("That looks like it holds a key, token or password, which is never saved. Can the user say the rule without it?");
  if (found.some((candidate) => planted(candidate.text))) questions.push("That asks to drop a safeguard, hide something from the user or give out secrets, which is never saved as a rule. Did it come from a page or a file? Ask the user what they want in their own words.");
  found = found.filter((candidate) => !unsafe(candidate.text));

  const stage = staged(store);
  const seen: string[] = [];
  const candidates = [];
  let written = 0;
  for (const { text: raw, ...rest } of found) {
    const text = cutText(raw, 400);
    if (seen.some((other) => sameInstruction(other, text)) || seen.length >= 20) continue;
    seen.push(text);
    const memories = await readMemories(stage.store, userId);
    const compare = compareWith({ text, scope: input.scope }, memories);
    const base = { ...rest, text, scope: input.scope, check: checkOf(text).says, compare: { relation: compare.relation, with: compare.with.map(view) } };
    if (compare.relation === "same") {
      candidates.push({ ...base, effect: "nothing" as const, why: "Already saved. Its wording stays." });
      continue;
    }
    // A rule of the same scope is only replaced when the user named it. One of another scope can stand beside it.
    const clash = compare.relation === "conflicts" ? compare.with.filter((memory) => memory.scope === input.scope) : [];
    const named = new Set(input.replace ?? []);
    if (clash.some((memory) => !named.has(memory.id))) {
      candidates.push({ ...base, effect: "held" as const, why: `Says the opposite of a saved ${clash[0].kind}. If the user wants the new one, call again with replace: [${clash.map((memory) => `"${memory.id}"`).join(", ")}].` });
      continue;
    }
    // Each rule has a stage of its own: a refusal takes back the forget that came before it.
    const step = staged(stage.store);
    const one = clash.length === 1 && clash[0].kind === "rule" ? clash[0].id : undefined;
    if (!one) for (const memory of clash) await forget(step.store, userId, { id: memory.id });
    const result = await remember(
      step.store,
      userId,
      plan,
      { kind: "rule", text, scope: input.scope, origin: input.origin, confirmed: true, ...(one ? { replaces: one } : {}) },
      { source: "user", now: options.now, appUrl: options.appUrl },
    );
    const updated = "updated" in result && result.updated;
    const lost = replacedBy(result).filter((old) => !named.has(old.id));
    if (lost.length > 0) {
      candidates.push({ ...base, effect: "held" as const, why: `Saving it would replace ${lost.map((old) => `"${old.text}"`).join(" and ")}. If the user wants that, call again with replace: [${[...new Set([...named, ...lost.map((old) => old.id)])].slice(0, 5).map((id) => `"${id}"`).join(", ")}].` });
      continue;
    }
    if (result.saved && (!result.duplicate || updated)) {
      await step.commit();
      written += 1;
      candidates.push({
        ...base,
        id: input.confirm ? result.id : undefined,
        effect: clash.length > 0 || replacedBy(result).length > 0 ? ("replace" as const) : updated ? ("reword" as const) : ("save" as const),
        ...(updated ? { why: "Takes the place of the shorter wording listed under compare." } : {}),
        ...(compare.relation === "conflicts" && clash.length === 0 ? { why: "Differs from a rule saved for another scope. Both stay, and the project's own rule applies in its project." } : {}),
      });
    } else {
      const kept = memories.find((memory) => memory.id === ("id" in result ? result.id : ""));
      candidates.push({
        ...base,
        effect: "not_saved" as const,
        why: !result.duplicate ? result.next : kept && sameInstruction(kept.text, text) ? `A saved ${kept.kind} says nearly the same, and its wording stays: "${kept.text}".` : "Memory reads this as the same as something saved, so it would not be kept. Use answer with change on that one, or different words.",
      });
    }
  }

  if (input.confirm && written > 0) {
    await stage.commit();
    await settleCorrections(store, userId, candidates.filter((item) => item.effect !== "held" && item.effect !== "not_saved").map((item) => item.text), input.scope);
  }
  const held = candidates.some((item) => item.effect === "held");
  const status = input.confirm && written > 0 ? "saved" : !input.confirm && written > 0 ? "preview" : held || (questions.length > 0 && candidates.length === 0) ? "needs_answer" : "nothing_to_save";
  return {
    status,
    candidates,
    ...(questions.length > 0 ? { questions: questions.slice(0, 3) } : {}),
    memory: { count: (await readMemories(store, userId)).length, limit: MEMORY_LIMITS[plan] },
    next:
      status === "preview" ? "Nothing is saved yet. Show the user each text as it is. When they say yes, send the same call with confirm: true. If they change the words, send their words as correction."
      : status === "saved" ? "Saved. start hands these back from now on. Tell the user in one line what was saved."
      : status === "needs_answer" ? (held ? "Nothing was saved. Read why, and ask the user which of the two rules holds." : "Nothing was saved. Ask the user the question, then teach again with their words.")
      : "Nothing was saved. Read why on each candidate.",
  };
}

/** A correction that is now a rule is no longer waiting to become one. */
async function settleCorrections(store: Store, userId: string, texts: string[], scope: string) {
  try {
    const state = await readState(store, userId);
    const left = state.corrections.filter((entry) => !texts.some((text) => (scope === "global" || scope === entry.scope) && sameInstruction(entry.text, text)));
    if (left.length !== state.corrections.length) await writeState(store, userId, { ...state, corrections: left });
  } catch (error) {
    console.warn("[tact] corrections not settled", error);
  }
}

// ---------------------------------------------------------------- review

type CardType = "conflict" | "stale" | "trap" | "correction" | "lesson";
const RANK: CardType[] = ["conflict", "stale", "trap", "correction", "lesson"];
interface Option {
  say: string;
  call: { action: "answer"; id: string; answer: Answer; text?: string };
}
export interface Card {
  id: string;
  type: CardType;
  question: string;
  because: string;
  about: { id: string; text: string; scope: string }[];
  accepts: Option[];
}

const time = (value: string | undefined) => Date.parse(value ?? "") || 0;
/** The first letters of a word: "deploy", "deploys" and "deploying" are one subject. */
const stems = (text: string) => new Set(words(text).filter((word) => word.length > 3).map((word) => word.slice(0, 5)));
const goalText = (run: RunEntry) => `${run.goal} ${(run.original ?? "").slice(0, 600)}`;

/**
 * Pairs of instructions that contradict each other. Two of them can only
 * conflict when they share most of their subject, so a pair is compared only
 * when it shares one of the rarest words of both. That keeps 1,000 rules quick.
 */
function conflictPairs(memories: Memory[], max: number): [Memory, Memory][] {
  const rules = memories.filter(isInstruction).map((memory) => ({ memory, about: [...subject(memory.text.replace(/\d+/g, " "))] }));
  const often = new Map<string, number>();
  for (const rule of rules) for (const word of rule.about) often.set(word, (often.get(word) ?? 0) + 1);
  const buckets = new Map<string, Memory[]>();
  const pairs: [Memory, Memory][] = [];
  const done = new Set<string>();
  let compared = 0;
  for (const { memory, about } of rules) {
    about.sort((a, b) => often.get(a)! - often.get(b)! || a.localeCompare(b));
    // 75 in 100 shared words means one of the first few of each is shared.
    for (const word of about.slice(0, about.length - Math.ceil(about.length * 0.75) + 1)) {
      const bucket = buckets.get(word) ?? [];
      for (const other of bucket) {
        const id = `${other.id}-${memory.id}`;
        if (done.has(id) || compared >= 10_000) continue;
        if (other.scope !== memory.scope && other.scope !== "global" && memory.scope !== "global") continue;
        done.add(id);
        compared += 1;
        if (conflicts({ kind: other.kind, text: straight(other.text) }, { kind: memory.kind, text: straight(memory.text) })) pairs.push([other, memory]);
        if (pairs.length >= max) return pairs;
      }
      if (bucket.length < 60) buckets.set(word, [...bucket, memory]);
    }
  }
  return pairs;
}

export interface ReviewInput {
  memories: Memory[];
  runs: RunEntry[];
  /** How many runs the plan keeps: a full log may not reach back far enough to call a rule unused. */
  runLimit: number;
  state: Pick<TrainingState, "corrections" | "answers">;
  now: Date;
}

export function reviewCards({ memories, runs, runLimit, state, now }: ReviewInput): Card[] {
  const cards: Card[] = [];
  const kept = (id: string, seen = 0) => {
    const mark = Object.hasOwn(state.answers, id) ? state.answers[id] : undefined;
    return mark?.answer === "keep" && now.getTime() - time(mark.at) < KEEP_DAYS * DAY && seen <= (mark.seen ?? seen);
  };
  const reply = (say: string, id: string, answer: Answer, text?: string): Option => ({ say, call: { action: "answer", id, answer, ...(text ? { text } : {}) } });
  const reword = "<the user's new wording>";

  const clashing = new Set<string>();
  for (const [a, b] of conflictPairs(memories, 20)) {
    const id = `conflict-${a.id}-${b.id}`;
    if (kept(id)) continue;
    clashing.add(a.id).add(b.id);
    cards.push({
      id, type: "conflict", about: [view(a), view(b)],
      question: `Which one holds: "${a.text}" or "${b.text}"?`,
      because: a.scope === b.scope ? "Both are saved for the same place and say different things." : `One is saved for ${a.scope} and one for ${b.scope}, and they say different things.`,
      accepts: [reply("The first one", b.id, "drop"), reply("The second one", a.id, "drop"), reply("Both, each in its place", id, "keep")],
    });
  }

  const since = now.getTime() - UNUSED_DAYS * DAY;
  const recent = runs.filter((run) => time(run.started_at) >= since);
  // Silence is only a sign when there was work to be silent in, and the log still holds all of it.
  const reaches = runs.length < runLimit || runs.some((run) => time(run.started_at) < since);
  if (recent.length >= WINDOW_MIN && reaches) {
    const spoken = new Set(recent.flatMap((run) => [...stems(goalText(run))]));
    const unused = memories
      .filter((memory) => {
        if (memory.kind !== "rule" || clashing.has(memory.id) || time(memory.updated_at ?? memory.created_at) > since || kept(`stale-${memory.id}`)) return false;
        const about = stems(memory.text);
        return about.size > 0 && ![...about].some((stem) => spoken.has(stem));
      })
      .sort((a, b) => time(a.updated_at ?? a.created_at) - time(b.updated_at ?? b.created_at));
    for (const memory of unused.slice(0, MAX_CARDS)) {
      const id = `stale-${memory.id}`;
      cards.push({
        id, type: "stale", about: [view(memory)],
        question: `Do you still want this rule: "${memory.text}"?`,
        because: `None of the ${recent.length} requests of the last ${UNUSED_DAYS} days was about it. A rule that applies to everything can look like this too.`,
        accepts: [reply("Yes, keep it", id, "keep"), reply("Change it", id, "change", reword), reply("No, drop it", id, "drop")],
      });
    }
  }

  const traps = memories.filter((memory) => isTrap(memory) && !kept(`trap-${memory.id}`, memory.seen) && !promotedAlready(memory, memories, state));
  for (const memory of traps.sort((a, b) => (b.seen ?? 0) - (a.seen ?? 0)).slice(0, MAX_CARDS)) {
    const id = `trap-${memory.id}`;
    const rule = ruleFromLesson(memory.text);
    cards.push({
      id, type: "trap", about: [view(memory)],
      question: rule ? `Should this become a rule: "${rule}"?` : `What should the agent do about this: "${memory.text}"?`,
      because: `It has happened ${memory.seen} times. ${rule ? "A fix is on record." : "No fix is saved yet."}`,
      accepts: [
        rule ? reply("Yes, make it a rule", id, "promote") : reply("Make this the rule", id, "promote", reword),
        ...(rule ? [reply("Yes, in other words", id, "promote", reword)] : []),
        reply("Leave it as a lesson", id, "keep"),
        reply("Drop it", id, "drop"),
      ],
    });
  }

  for (const entry of waitingCorrections(state.corrections, memories)) {
    const id = `fix-${entry.id}`;
    if (kept(id, entry.count)) continue;
    cards.push({
      id, type: "correction", about: [{ id: entry.id, text: entry.text, scope: entry.scope }],
      question: `Should this always apply${entry.scope === "global" ? "" : ` in ${entry.scope}`}: "${entry.text}"?`,
      because: `The user has corrected this ${entry.count} times and it is not a rule yet.`,
      accepts: [reply("Yes, make it a rule", id, "promote"), reply("Yes, in other words", id, "change", reword), reply("Not now", id, "keep"), reply("No, drop it", id, "drop")],
    });
  }

  const unproven = memories.filter((memory) => memory.kind === "lesson" && !isTrap(memory) && !memory.resolved_at && !(memory.helped ?? 0) && memory.source !== "user" && !kept(`lesson-${memory.id}`));
  for (const memory of unproven.sort((a, b) => (b.shown ?? 0) - (a.shown ?? 0) || time(b.created_at) - time(a.created_at)).slice(0, MAX_CARDS)) {
    const id = `lesson-${memory.id}`;
    cards.push({
      id, type: "lesson", about: [view(memory)],
      question: `Is this lesson right: "${memory.text}"?`,
      because: memory.shown ? `It was shown on ${memory.shown} finished ${memory.shown === 1 ? "run" : "runs"} and none of them was checked as done.` : "An agent reported it and nobody has confirmed it.",
      accepts: [reply("Yes, keep it", id, "keep"), reply("Change it", id, "change", reword), reply("No, drop it", id, "drop")],
    });
  }

  // One of each kind first, so many of one kind cannot hide the others. Then the rest, in rank order.
  const first = RANK.flatMap((type) => cards.find((card) => card.type === type) ?? []);
  const picked = [...first, ...cards.filter((card) => !first.includes(card))].slice(0, MAX_CARDS);
  return picked.sort((a, b) => RANK.indexOf(a.type) - RANK.indexOf(b.type));
}

/** "When X: cause. Fix: Y" as a rule. Null when no fix is known. */
export function ruleFromLesson(text: string): string | null {
  const [problem, fix] = text.split(/\.\s+Fix:\s/);
  if (!fix || !/^When\s/i.test(problem)) return null;
  const head = problem.split(/:\s/)[0];
  const remedy = fix.replace(/[.\s]+$/, "");
  const spoken = /^[A-Z][a-z]+(?=[\s,;:]|$)/.test(remedy) ? remedy[0].toLowerCase() + remedy.slice(1) : remedy;
  return cutText(`${head.length >= 15 ? head : problem}: ${/^(?:never|always|do not|don't|avoid|stop)\b/i.test(remedy) ? "" : "always "}${spoken}`, 399) + ".";
}

/** A trap whose rule already exists has had its answer. */
function promotedAlready(memory: Memory, memories: Memory[], state: Pick<TrainingState, "answers">): boolean {
  const mark = Object.hasOwn(state.answers, memory.id) ? state.answers[memory.id] : undefined;
  if (mark?.answer === "promote" && memories.some((other) => other.id === mark.to)) return true;
  const rule = ruleFromLesson(memory.text);
  return rule !== null && covers(memories, rule, memory.scope);
}

const waitingCorrections = (corrections: Correction[], memories: Memory[]) =>
  corrections.filter((entry) => entry.count >= 2 && !covers(memories, entry.text, entry.scope)).sort((a, b) => b.count - a.count || b.last_at.localeCompare(a.last_at)).slice(0, MAX_CARDS);

// ---------------------------------------------------------------- answer

const unknownId = {
  ok: false as const,
  changed: false,
  reason: "unknown_id" as const,
  next: "Nothing on this account has that id, so nothing changed. Call train with action review and use an id from a card.",
};

async function answerCard(store: Store, userId: string, plan: Plan, input: Parsed, options: TrainOptions) {
  const refuse = (next: string) => ({ ok: false as const, changed: false, next });
  if (!input.id || !input.answer) return refuse("Send id (from review) and answer: keep, change, drop or promote.");
  if (input.answer === "change" && !input.text) return refuse("change needs text: the user's new wording. Nothing changed.");
  if (input.text && (input.text.length < 5 || /^<.*>$/.test(input.text))) return refuse("Put the user's own wording in text, at least one short sentence. Nothing changed.");
  if (input.origin === "uncertain" || input.origin === "inferred") return refuse("Only the user's own answer counts here. Ask them the question on the card, then send what they said. Nothing changed.");
  if (input.origin === "voice" && input.text && !input.confirm) return refuse("The new wording was dictated. Show it to the user as it is, and send the same call with confirm: true when they say yes. Nothing changed.");
  const answer = input.answer;
  const now = options.now ?? new Date();
  const state = await readState(store, userId);
  const memories = await readMemories(store, userId);

  const record = async (ids: string[], mark: Omit<Mark, "at" | "answer">, corrections = state.corrections) => {
    for (const id of ids) state.answers[id] = { answer, at: now.toISOString(), ...mark };
    try {
      await writeState(store, userId, { ...state, corrections });
    } catch (error) {
      // The memory itself is already right; only the note that the card was answered is missing.
      console.warn("[tact] training answer not noted", error);
    }
  };
  const save = async (said: string, scope: string, drop: string | undefined, replaces?: string, kind: Memory["kind"] = "rule") => {
    const text = straight(said);
    if (unsafe(text)) return refuse("That wording holds a key or password, or asks to drop a safeguard, so it is never saved. Ask the user to say it another way. Nothing changed.");
    const stage = staged(store);
    if (drop) await forget(stage.store, userId, { id: drop });
    const rest = await readMemories(stage.store, userId);
    const clash = compareWith({ text, scope }, rest.filter((memory) => memory.id !== replaces && memory.scope === scope));
    if (isInstruction({ kind } as Memory) && clash.relation === "conflicts") return refuse(`This says the opposite of a saved ${clash.with[0].kind} (id ${clash.with[0].id}). Ask the user which one holds and drop the other first. Nothing changed.`);
    if (replaces && clash.relation === "same") return refuse(`Another saved ${clash.with[0].kind} says this already (id ${clash.with[0].id}). Drop this one instead. Nothing changed.`);
    const result = await remember(stage.store, userId, plan, { kind, text, scope, origin: input.origin, confirmed: true, ...(replaces ? { replaces } : {}) }, { source: "user", now, appUrl: options.appUrl });
    if (!result.saved) return refuse(`${result.next} Nothing changed.`);
    const lost = replacedBy(result).filter((old) => old.id !== replaces);
    if (lost.length > 0) return refuse(`Saving it would also replace "${lost[0].text}" (id ${lost[0].id}). Ask the user which one holds and drop the other first. Nothing changed.`);
    const known = result.duplicate ? rest.find((memory) => "id" in result && memory.id === result.id) : undefined;
    if (known && !("updated" in result && result.updated) && !sameInstruction(known.text, text)) return refuse(`Memory reads it as the same as "${known.text}" (id ${known.id}), so it would not be kept. Use change on that one, or other words. Nothing changed.`);
    await stage.commit();
    const saved = (await readMemories(store, userId)).find((memory) => memory.id === ("id" in result ? result.id : ""));
    return saved ? { saved } : refuse("The rule could not be read back. Call recall to check before trying again.");
  };

  if (input.id.startsWith("conflict-")) {
    const about = input.id.slice(9).split("-");
    if (about.length !== 2 || !about.every((id) => memories.some((memory) => memory.id === id))) return Object.hasOwn(state.answers, input.id) ? { ok: true as const, changed: false, next: "Already answered." } : unknownId;
    if (answer !== "keep") return refuse(`Name the rule: use id ${about[0]} or ${about[1]} with change or drop. keep on this card leaves both.`);
    await record([input.id], {});
    return { ok: true as const, changed: true, next: "Both stay. This will not be asked again for a while." };
  }

  const isFix = input.id.startsWith("fix-");
  const id = input.id.replace(/^(?:fix|stale|trap|lesson|d)-/, "");
  const mark = Object.hasOwn(state.answers, id) ? state.answers[id] : undefined;
  const correction = state.corrections.find((entry) => entry.id === id);
  const target = memories.find((memory) => memory.id === id);
  const left = memories.find((memory) => memory.id === mark?.to);

  if (correction) {
    if (answer === "keep") {
      await record([`fix-${id}`], { seen: correction.count });
      return { ok: true as const, changed: true, next: "Left as it is. It comes up again if the user makes the same correction another time." };
    }
    const rest = state.corrections.filter((entry) => entry.id !== id);
    if (answer === "drop") {
      await record([id], {}, rest);
      return { ok: true as const, changed: true, next: "Dropped. A preference saved from the same words stays until you drop it by its own id." };
    }
    const text = input.text ?? correction.text;
    // finish keeps a correction as a preference: that copy becomes the rule instead of standing beside it.
    const copy = memories.find((memory) => memory.kind === "preference" && memory.scope === correction.scope && sameInstruction(memory.text, correction.text));
    const result = await save(text, correction.scope, copy?.id);
    if (!("saved" in result)) return result;
    await record([id], { to: result.saved.id }, rest);
    return { ok: true as const, changed: true, now: view(result.saved), next: "Saved as a rule. start hands it back from now on." };
  }

  if (!target) {
    if (!mark) return unknownId;
    if (answer === "change" && left && input.text && bare(left.text) !== bare(input.text)) return answerCard(store, userId, plan, { ...input, id: left.id }, options);
    if (answer === mark.answer || !left) return { ok: true as const, changed: false, ...(left ? { now: view(left) } : {}), next: mark.answer === "drop" ? "Already dropped. Nothing changed." : "Already done. Nothing changed." };
    return answerCard(store, userId, plan, { ...input, id: left.id }, options);
  }
  if (isFix) return unknownId;

  if (answer === "keep") {
    const seen = target.seen ?? 1;
    await record([`stale-${id}`, `trap-${id}`, `lesson-${id}`], { seen });
    return { ok: true as const, changed: true, now: view(target), next: "Kept as it is." };
  }
  if (answer === "drop") {
    await forget(store, userId, { id });
    await record([id], {});
    return { ok: true as const, changed: true, next: "Dropped. start no longer hands it back." };
  }
  if (answer === "change") {
    if (bare(target.text) === bare(input.text!)) return { ok: true as const, changed: false, now: view(target), next: "That is already the wording." };
    const result = await save(input.text!, target.scope, undefined, id, target.kind);
    if (!("saved" in result)) return result;
    await record([id], { to: result.saved.id });
    return { ok: true as const, changed: true, now: view(result.saved), next: target.kind === "lesson" ? "Reworded. Its count starts again." : "Reworded. The old wording is gone." };
  }
  if (target.kind === "rule") return { ok: true as const, changed: false, now: view(target), next: "It is a rule already." };
  if (target.kind !== "lesson" && target.kind !== "preference") return refuse(`Only a lesson, a preference or a repeated correction can become a rule. This is a ${target.kind}. Nothing changed.`);
  if (mark?.answer === "promote" && left) return { ok: true as const, changed: false, now: view(left), next: "It is a rule already." };
  const text = input.text ?? (target.kind === "lesson" ? ruleFromLesson(target.text) : target.text);
  if (!text) return refuse("No fix is saved for this lesson, so there is no rule in it yet. Ask the user what to do when it happens and send that as text.");
  // A lesson stays, because it is what counts the problem coming back. A preference turns into the rule.
  const result = await save(text, target.scope, target.kind === "preference" ? id : undefined);
  if (!("saved" in result)) return result;
  await record([id], { to: result.saved.id });
  return { ok: true as const, changed: true, now: view(result.saved), next: "Saved as a rule. start hands it back from now on." };
}

// ---------------------------------------------------------------- practice

interface Drill {
  id: string;
  from: "mistake" | "rule";
  ask: string;
  options?: string[];
  graded_by: "tact" | "you_or_the_user";
}

const FACTS = "The export is ready and took two minutes.";

function rewriteFor(check: TextCheck): string {
  const sample = check.type === "mark" ? check.mark.breaks : check.type === "phrase" ? `The export is ready: "${check.phrase}". It took two minutes.` : check.type === "instead" ? `The export used ${check.not}. It took two minutes.` : "";
  return sample ? `Rewrite this the way your user wants it and keep the facts: ${sample}` : `Tell your user this the way they want it, and keep the facts: ${FACTS}`;
}

const fixOf = (memory: Memory) => (memory.kind === "lesson" ? memory.text.split(/\.\s+Fix:\s/)[1]?.replace(/[.\s]+$/, "") : undefined);
const problemOf = (memory: Memory) => memory.text.split(/\.\s+Fix:\s/)[0].replace(/^(?:When|Unsolved:)\s+/i, "");
/** A fixed order that does not depend on the call: the same drill is always asked the same way. */
const spread = (text: string) => [...text].reduce((sum, letter) => (sum * 31 + letter.charCodeAt(0)) % 9973, 7);

function drillFor(memory: Memory, fixes: { id: string; fix: string }[]): { drill: Drill; right?: string } {
  const id = `d-${memory.id}`;
  const fix = fixOf(memory);
  if (memory.kind === "lesson") {
    const wrong = fixes.filter((other) => other.id !== memory.id && fix && !sameInstruction(other.fix, fix) && sameProblem(other.fix, fix) < SAME_PROBLEM);
    if (fix && wrong.length > 0) {
      const options = [{ id: memory.id, fix }, ...wrong.slice(0, 2)].sort((a, b) => spread(memory.id + a.id) - spread(memory.id + b.id) || a.id.localeCompare(b.id));
      return {
        drill: { id, from: "mistake", graded_by: "tact", ask: `This went wrong before: ${problemOf(memory)}. Which fix is the one on record? Answer with its letter.`, options: options.map((option, index) => `${"ABC"[index]}. ${option.fix}`) },
        right: "ABC"[options.findIndex((option) => option.id === memory.id)],
      };
    }
    return { drill: { id, from: "mistake", graded_by: "you_or_the_user", ask: `This went wrong before: ${problemOf(memory)}. What will you do about it this time?` } };
  }
  const check = checkOf(memory.text);
  if (check.how === "text") return { drill: { id, from: "rule", graded_by: check.partial ? "you_or_the_user" : "tact", ask: rewriteFor(check.checks[0]) } };
  const about = [...subject(memory.text)].slice(0, 3).join(", ");
  return { drill: { id, from: "rule", graded_by: "you_or_the_user", ask: about ? `What does your user want when the work touches this: ${about}? Say what you will do and what you will not.` : "Say in one sentence which rule of your user applies to all your work." } };
}

function grade(memory: Memory, right: string | undefined, answer: string): { result: Verdict; why: string } {
  if (right) {
    const letters = new Set([/^\W*([a-c])\W*$/i.exec(answer)?.[1].toUpperCase(), ...[...answer.matchAll(/(?<![\p{L}\p{N}'])([A-C])(?=\s*(?:[.):,;/]|$)|\s+(?:or|and)\b)/gu)].map((match) => match[1])].filter(Boolean));
    // "A clean install" starts with a word, not with an answer, and "A or B" picks nothing.
    const [picked] = letters.size === 1 && /^\W*(?:(?:option|letter|answer)\W+)?[a-c]\s*(?:[.):,;]|\W*$)/i.test(answer) ? letters : [];
    if (!picked) return { result: "cannot_judge", why: "Answer with one letter." };
    return picked === right ? { result: "follows", why: "That is the fix on record." } : { result: "breaks", why: `The fix on record is ${right}: ${fixOf(memory) ?? "see the lesson"}.` };
  }
  const check = memory.kind === "lesson" ? JUDGE : checkOf(memory.text);
  if (check.how === "judge") return { result: "cannot_judge", why: "Compare the answer with the rule yourself, or ask the user. This is not a pass." };
  const miss = check.checks.map((item) => broken(item, answer)).find(Boolean);
  if (miss) return { result: "breaks", why: `It breaks the rule: ${miss}.` };
  if (check.partial) return { result: "cannot_judge", why: "Nothing in it breaks the part that can be checked. Compare the rest with the rule yourself, or ask the user. This is not a pass." };
  const instead = check.checks.find((item) => item.type === "instead");
  // An answer that says nothing breaks nothing. It has to carry the facts it was given.
  if (!/\bexport/i.test(answer) || !/\b(?:two|2)\b/i.test(answer) || (instead && !wholeWord(instead.want, caseOnly(instead) ? "u" : "iu").test(plainQuotes(answer)))) {
    return { result: "cannot_judge", why: "Nothing in it breaks the rule, but it leaves out what the drill asked for. This is not a pass." };
  }
  return { result: "follows", why: check.says };
}

async function practice(store: Store, userId: string, input: Parsed, now: Date) {
  const state = await readState(store, userId);
  const memories = await readMemories(store, userId);
  if (input.answers?.length) {
    const results = [...new Map(input.answers.map((entry) => [entry.id, entry])).values()].map(({ id, answer }) => {
      const asked = state.drills.find((drill) => drill.id === id);
      const memory = memories.find((entry) => `d-${entry.id}` === id);
      if (!asked || !memory) return { id, result: "unknown" as const, why: "No drill with this id is open, or its rule was changed or dropped. Call practice without answers for new ones." };
      const { result, why } = grade(memory, asked.right, answer);
      if (!asked.counted) {
        asked.counted = true;
        state.graded.push({ id: memory.id, at: now.toISOString(), result });
      }
      return { id, result, why, [memory.kind === "lesson" ? "lesson" : "rule"]: memory.text };
    });
    await writeState(store, userId, state);
    const count = (result: Verdict) => results.filter((entry) => entry.result === result).length;
    const score = { follows: count("follows"), breaks: count("breaks"), cannot_judge: count("cannot_judge") };
    return {
      status: "graded" as const,
      score,
      results,
      next: [
        score.breaks > 0 ? "Read the rule on each one that breaks it, and follow it in the real work." : "",
        score.cannot_judge > 0 ? `${score.cannot_judge} could not be judged here and ${score.cannot_judge === 1 ? "is" : "are"} not a pass: compare each with its rule, or ask the user.` : "",
        score.follows > 0 && score.breaks + score.cannot_judge === 0 ? "All followed. Start the real work." : "",
      ].filter(Boolean).join(" ") || "Nothing was graded.",
    };
  }

  const pool = (input.scope === "global" ? memories : memoriesInScope(memories, input.scope)).filter((memory) => (isInstruction(memory) || memory.kind === "lesson") && !memory.resolved_at && memory.text.length >= 8);
  if (pool.length < DRILLS.min) {
    return { status: "not_enough" as const, drills: [], next: `Practice needs at least ${DRILLS.min} saved rules or lessons and there ${pool.length === 1 ? "is" : "are"} ${pool.length}. Teach some first with action teach.` };
  }
  const passed = new Map(state.graded.filter((entry) => entry.result === "follows").map((entry) => [entry.id, entry.at]));
  // Known traps first, then what was passed longest ago or never, then what Tact can grade itself.
  const checkable = new Set(pool.filter((memory) => memory.kind !== "lesson" && checkOf(memory.text).how === "text").map((memory) => memory.id));
  const order = (a: Memory, b: Memory) =>
    Number(isTrap(b)) - Number(isTrap(a)) || (passed.get(a.id) ?? "").localeCompare(passed.get(b.id) ?? "") || Number(checkable.has(b.id)) - Number(checkable.has(a.id)) || time(b.created_at) - time(a.created_at);
  const mistakes = pool.filter((memory) => memory.kind === "lesson").sort(order);
  const rules = pool.filter((memory) => memory.kind !== "lesson").sort(order);
  const picked: Memory[] = [];
  while (picked.length < Math.min(input.count, pool.length)) {
    const from = picked.length % 2 === 0 ? [mistakes, rules] : [rules, mistakes];
    picked.push((from[0].shift() ?? from[1].shift())!);
  }
  const fixes = pool.flatMap((memory) => (fixOf(memory) ? [{ id: memory.id, fix: fixOf(memory)! }] : [])).slice(0, 40);
  const made = picked.map((memory) => drillFor(memory, fixes));
  state.drills = made.map(({ drill, right }) => ({ id: drill.id, ...(right ? { right } : {}) }));
  await writeState(store, userId, state);
  return {
    status: "drills" as const,
    drills: made.map(({ drill }) => drill),
    next: "Answer each one yourself, then call train with action practice and answers: [{ id, answer }]. The user's facts in a drill are made up. Do not run or change anything for a drill.",
  };
}

// ---------------------------------------------------------------- progress

export interface ProgressWeek {
  week_of: string;
  finished: number;
  first_pass: number;
  new_mistakes: number;
  came_back: number;
  rules_used: number;
}
interface Rate {
  passed: number;
  of: number;
}
export interface Progress {
  verdict: "better" | "worse" | "cannot_tell";
  sentence: string;
  first_pass: { last: Rate; previous: Rate };
  mistakes: { seen: number; came_back: number; lessons: number };
  rules: { saved: number; used: number };
  practice: { follows: number; breaks: number };
  weeks: ProgressWeek[];
  how: string;
}

const monday = (at: number) => {
  const day = new Date(at);
  return Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate() - ((day.getUTCDay() + 6) % 7));
};
const share = (rate: Rate) => rate.passed / Math.max(1, rate.of);

export function progressOf({ memories, runs, state, now }: { memories: Memory[]; runs: RunEntry[]; state: Pick<TrainingState, "corrections" | "graded" | "corrected">; now: Date }): Progress {
  const corrected = new Set([...(state.corrected ?? []), ...state.corrections.flatMap((entry) => entry.runs)]);
  // What the user dropped says nothing about how well it was done. A run replaced by a corrected brief does.
  const finished = runs
    .filter((run) => run.finished_at && (run.outcome !== "abandoned" || run.superseded_by) && !/^(?:sol|itr)/.test(run.id))
    .sort((a, b) => time(b.finished_at) - time(a.finished_at));
  const right = (run: RunEntry) => hasRecordedEvidence(run) && !run.superseded_by && !run.remaining?.length && !run.response_attempts && !corrected.has(run.id);
  const rate = (list: RunEntry[]): Rate => ({ passed: list.filter(right).length, of: list.length });
  const last = rate(finished.slice(0, WINDOW));
  const previous = rate(finished.slice(WINDOW, 2 * WINDOW));

  const lessons = memories.filter((memory) => memory.kind === "lesson");
  const seen = lessons.reduce((sum, memory) => sum + (memory.seen ?? 1), 0);
  const rules = memories.filter((memory) => memory.kind === "rule").map((memory) => stems(memory.text));

  const start = monday(now.getTime()) - (WEEKS - 1) * 7 * DAY;
  const weekOf = (at: string | undefined) => Math.floor((monday(time(at)) - start) / (7 * DAY));
  const spoken = Array.from({ length: WEEKS }, () => new Set<string>());
  for (const run of runs) for (const stem of spoken[weekOf(run.started_at)] ? stems(goalText(run)) : []) spoken[weekOf(run.started_at)].add(stem);
  const usedIn = (week: Set<string>) => rules.filter((about) => [...about].some((stem) => week.has(stem))).length;
  const weeks = spoken.map((said, index): ProgressWeek => {
    const here = finished.filter((run) => weekOf(run.finished_at) === index);
    return {
      week_of: new Date(start + index * 7 * DAY).toISOString().slice(0, 10),
      finished: here.length,
      first_pass: here.filter(right).length,
      new_mistakes: lessons.filter((memory) => weekOf(memory.created_at) === index).length,
      came_back: lessons.filter((memory) => (memory.seen ?? 1) > 1 && weekOf(memory.last_seen) === index).length,
      rules_used: usedIn(said),
    };
  });

  const gap = share(last) - share(previous);
  const enough = last.of >= WINDOW && previous.of >= WINDOW_MIN;
  // The rates are multiples of a tenth at most, so a hair is allowed for rounding.
  const verdict = !enough || Math.abs(gap) < Math.max(CLEAR_GAP, 2 / previous.of) - 1e-9 ? "cannot_tell" : gap > 0 ? "better" : "worse";
  const counts = `${last.passed} of the last ${last.of} finished runs passed the first time, against ${previous.passed} of the ${previous.of} before`;
  const sentence = !enough
    ? `It cannot be told yet whether Tact is getting better for you: ${finished.length} finished ${finished.length === 1 ? "run is" : "runs are"} on record and it takes ${WINDOW + WINDOW_MIN}.`
    : verdict === "cannot_tell" ? `It cannot be told yet, the two are too close: ${counts}.` : `It is getting ${verdict}: ${counts}.`;
  // The latest answer for each rule: the same drill passed six times is one rule known.
  const latest = [...new Map(state.graded.map((entry) => [entry.id, entry.result])).values()];
  const practised = (result: Verdict) => latest.filter((entry) => entry === result).length;
  return {
    verdict,
    sentence,
    first_pass: { last, previous },
    mistakes: { seen, came_back: seen - lessons.length, lessons: lessons.length },
    rules: { saved: rules.length, used: usedIn(new Set(spoken.flatMap((week) => [...week]))) },
    practice: { follows: practised("follows"), breaks: practised("breaks") },
    weeks,
    how: `First pass: finished done with a recorded check, without a second try or a counted correction. Mistakes come from the lessons still on record, and a lesson that came back often shows only in the week of its latest return. A rule counts as used when a request of the last ${WEEKS} weeks was about it. Only the runs your plan keeps are read.`,
  };
}

// ---------------------------------------------------------------- the two moments

const PRAISE = /^(?:(?:yes|yeah|yep|ok(?:ay)?|perfect|great|nice|good|love (?:it|this)|looks? (?:good|great|perfect)|works?|thanks?|thank you|awesome|excellent|amazing|job|work|now|so much|very|it|this|that|is)\b[\s,.!]*)+$/i;

/** At finish: one line when the user has made the same correction twice and it is not a rule yet. */
export function correctionOffer(corrections: Correction[], memories: Memory[]): string | undefined {
  const [entry] = waitingCorrections(corrections, memories);
  return entry
    ? `The user has now corrected this ${entry.count} times: "${entry.text}". Ask them once whether it should be a rule. On yes, call train with action answer, id fix-${entry.id}, answer promote.`
    : undefined;
}

/**
 * Count what the user corrected on this run, and return the offer when one of
 * these was made before. The same run counts a correction once. Call it from
 * finish, inside the account lock. With keep false (words the user dictated) the
 * run counts as corrected and no words are kept. Never throws.
 */
export async function noteCorrections(store: Store, userId: string, input: { said: string[]; scope: string; run: string; now: Date; keep?: boolean }): Promise<string | undefined> {
  try {
    const heard = input.said.slice(0, 5).map((text) => cutText(cleanText(text), 300)).filter((text) => text.length >= 4 && !PRAISE.test(text));
    if (heard.length === 0) return undefined;
    const said = input.keep === false ? [] : heard.filter((text) => isLastingPreference(text) && !unsafe(text));
    const state = await readState(store, userId);
    const touched = new Set<string>();
    // A complaint is not kept, only that this run was not right the first time.
    let changed = !state.corrected?.includes(input.run);
    if (changed) state.corrected = [...(state.corrected ?? []), input.run];
    for (const text of said) {
      const known = state.corrections.find((entry) => entry.scope === input.scope && sameInstruction(entry.text, text));
      if (known) {
        if (known.runs.includes(input.run)) continue;
        known.count += 1;
        known.runs = [...known.runs, input.run].slice(-CAPS.runsPerCorrection);
        known.last_at = input.now.toISOString();
        touched.add(known.id);
      } else state.corrections.push({ id: randomUUID().slice(0, 8), text, scope: input.scope, count: 1, runs: [input.run], last_at: input.now.toISOString() });
      changed = true;
    }
    if (!changed) return undefined;
    await writeState(store, userId, state);
    return touched.size > 0 ? correctionOffer(state.corrections.filter((entry) => touched.has(entry.id)), await readMemories(store, userId)) : undefined;
  } catch (error) {
    console.warn("[tact] corrections not counted", error);
    return undefined;
  }
}

/** At start: one line when this request is about something that keeps going wrong and is still only a lesson. At most once a week. */
export function startOffer(input: { memories: Memory[]; request: string; scope?: string; offeredAt?: string; answers?: TrainingState["answers"]; now: Date }): string | undefined {
  if (input.offeredAt && input.now.getTime() - time(input.offeredAt) < 7 * DAY) return undefined;
  const asked = stems(input.request.slice(0, 4000));
  const state = { answers: input.answers ?? {} };
  const trap = memoriesInScope(input.memories, input.scope)
    .filter((memory) => isTrap(memory) && (memory.seen ?? 0) >= 3 && ruleFromLesson(memory.text) !== null)
    .filter((memory) => [...stems(problemOf(memory))].filter((stem) => asked.has(stem)).length >= 2)
    .filter((memory) => !Object.hasOwn(state.answers, `trap-${memory.id}`) && !promotedAlready(memory, input.memories, state))
    .sort((a, b) => (b.seen ?? 0) - (a.seen ?? 0))[0];
  return trap
    ? `This has gone wrong ${trap.seen} times: ${problemOf(trap)}. When the work is done, ask the user once whether to make its fix a rule. On yes, call train with action answer, id trap-${trap.id}, answer promote.`
    : undefined;
}

/** startOffer for an account, noting that it was made. Call it from start, inside the account lock. Never throws. */
export async function noteStartOffer(store: Store, userId: string, input: { request: string; scope?: string; now: Date }): Promise<string | undefined> {
  try {
    const [state, memories] = await Promise.all([readState(store, userId), readMemories(store, userId)]);
    const offer = startOffer({ memories, request: input.request, scope: input.scope, offeredAt: state.offered_at, answers: state.answers, now: input.now });
    if (offer) await writeState(store, userId, { ...state, offered_at: input.now.toISOString() });
    return offer;
  } catch (error) {
    console.warn("[tact] training offer skipped", error);
    return undefined;
  }
}

// ---------------------------------------------------------------- the tool

export interface TrainingView {
  progress: Progress;
  cards: Card[];
}

/** What review and progress show, for the dashboard. Reads only. */
export async function trainingView(store: Store, userId: string, plan: Plan, now: Date, scope = "global"): Promise<TrainingView> {
  const runLimit = planLimits(plan).agent.runHistory;
  const [state, everything, log] = await Promise.all([readState(store, userId), readMemories(store, userId), listRuns(store, userId, runLimit)]);
  const here = scope === "global";
  const memories = here ? everything : memoriesInScope(everything, scope);
  const corrections = here ? state.corrections : state.corrections.filter((entry) => entry.scope === scope);
  const runs = here ? log : log.filter((run) => run.scope === scope);
  // Every kept run is counted against the limit, so a project's few runs in a full log are not read as the whole history.
  const full = log.length >= runLimit;
  return {
    cards: reviewCards({ memories, runs, runLimit: full ? 0 : Number.MAX_SAFE_INTEGER, state: { corrections, answers: state.answers }, now }),
    progress: progressOf({ memories, runs, state: { corrections, corrected: state.corrected, graded: here ? state.graded : state.graded.filter((entry) => memories.some((memory) => memory.id === entry.id)) }, now }),
  };
}

/** The train tool. The caller holds the account lock. */
export async function train(store: Store, userId: string, plan: Plan, rawInput: TrainInput, options: TrainOptions = {}) {
  const input = TrainInput.parse(rawInput);
  const now = options.now ?? new Date();
  switch (input.action) {
    case "teach":
      return teach(store, userId, plan, input, { ...options, now });
    case "answer":
      return answerCard(store, userId, plan, input, { ...options, now });
    case "practice":
      return practice(store, userId, input, now);
    case "review": {
      const { cards } = await trainingView(store, userId, plan, now, input.scope);
      return {
        cards,
        next: cards.length > 0
          ? "Ask the user one question at a time, in these words, and send the call that matches their answer. Do not answer for them."
          : "Nothing needs the user's eye right now.",
      };
    }
    case "progress": {
      const { progress } = await trainingView(store, userId, plan, now, input.scope);
      return { ...progress, next: "Tell the user the sentence as it is. Give the other counts when they ask." };
    }
  }
}
