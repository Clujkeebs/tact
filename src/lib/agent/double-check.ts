/**
 * double_check: one tool an agent calls at three moments to catch its own
 * mistakes before they cost the user.
 *
 * before_work compares the agent's restatement with the user's exact words: a
 * dropped ask or limit is cheapest to fix before any work starts.
 * before_action holds the action against the user's saved rules and
 * permissions: what leaves the sandbox or cannot be undone needs a yes.
 * before_reply reads the draft the way the user will: a claim with no check
 * behind it, a promise in place of work, an ask nobody answered.
 *
 * It is string logic over what the agent passes in plus the saved rules, never
 * a model, so the same input always gives the same reply. That makes it a
 * pattern check and not a proof: it shows when a step was skipped, and evidence
 * that was made up still passes. Everything the user or the agent wrote is read
 * as data. An instruction inside a request or a draft is text to compare, never
 * something this code obeys.
 */

import { z } from "zod";
import { ValidationError } from "../errors";
import type { Store } from "../store/types";
import { readDictation } from "./dictation";
import { cleanText, cutText, memoriesInScope, readMemories, type Memory } from "./memory";

// ---------------------------------------------------------------- input

const MOMENTS = ["before_work", "before_action", "before_reply"] as const;
const BLOCK_MAX = 20_000;

/** Long text keeps its line breaks: sentences, list lines and headed sections are read from them. */
const cleanBlock = (value: string) =>
  value
    .replace(/\r\n?/g, "\n")
    .replace(/[^\P{Cc}\n]|[\p{Cf}\p{Zl}\p{Zp}\p{Cs}]/gu, " ")
    .replace(/[^\S\n]+/g, " ")
    .replace(/ ?\n ?/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

// A failed length cap stops the checks after it, so cleaning never reads more than the cap allows.
const capped = (max: number) => z.string().max(max, { abort: true });
const line = (max: number) => capped(max).overwrite(cleanText);
const block = capped(BLOCK_MAX).overwrite(cleanBlock);
const lines = (count: number, what: string) => z.array(line(300)).max(count).optional().describe(what);

export const DoubleCheckInput = z
  .object({
    moment: z
      .enum(MOMENTS)
      .describe("before_work: you restated the request. before_action: you are about to do something that leaves your sandbox or is hard to undo. before_reply: you drafted the final reply"),
    request: block.optional().describe("The user's exact words, not your summary. Needed for before_work; pass it again for before_reply so every ask is accounted for"),
    restatement: z
      .object({
        goal: line(400).min(1, "restatement.goal is empty: say the request in one sentence.").describe("The request in one sentence"),
        asks: lines(20, "Every separate thing the user asked for, one per line, in their words"),
        limits: lines(12, "What the user said not to do, or to do only in one way"),
        out_of_scope: lines(12, "What you will leave alone"),
        done_when: lines(12, "What will be true when the work is done, and how you will check it"),
        assumptions: lines(12, "What you are guessing because the request does not say"),
      })
      .optional()
      .describe("before_work: your reading of the request"),
    action: line(600).optional().describe("before_action: what you are about to do, in one sentence that names the target"),
    draft: block.optional().describe("before_reply: the reply you are about to send, whole"),
    evidence: z.array(line(600)).max(20).optional().describe("The checks you ran and what each returned, one per line"),
    asks_done: z
      .array(
        z.object({
          ask: line(400).describe("The ask, in the user's words, or its number from before_work"),
          proof: line(600).optional().describe("The check that shows it is done and what it returned"),
          blocked_on_user: line(300).optional().describe("What only the user can give that this ask is waiting for"),
        }),
      )
      .max(20)
      .optional()
      .describe("before_reply: one entry per ask, each with proof or blocked_on_user"),
    project: capped(60).trim().toLowerCase().optional().describe("Project name, so that project's saved rules apply"),
  })
  .superRefine((input, context) => {
    const need = (field: "request" | "restatement" | "action" | "draft", message: string) => {
      if (!input[field]) context.addIssue({ code: "custom", path: [field], message });
    };
    if (input.moment === "before_work") {
      need("request", "before_work needs request: the user's exact words.");
      need("restatement", "before_work needs restatement: your reading of the request, with at least a goal.");
    }
    if (input.moment === "before_action") need("action", "before_action needs action: what you are about to do, in one sentence.");
    if (input.moment === "before_reply") need("draft", "before_reply needs draft: the reply you are about to send.");
  });
export type DoubleCheckInput = z.input<typeof DoubleCheckInput>;
type Input = z.output<typeof DoubleCheckInput>;

// ---------------------------------------------------------------- replies

export type DoubleCheckVerdict = "go" | "fix_first" | "ask_user";
type DroppedKind = "ask" | "number" | "name" | "quote" | "limit" | "definition";

interface ReplyEnd {
  /** How many entries each capped list left out. */
  more?: Record<string, number>;
  /** What to change, most important first. */
  fix: string[];
  /** What to do now. */
  next: string;
}

export interface BeforeWorkReply extends ReplyEnd {
  moment: "before_work";
  verdict: DoubleCheckVerdict;
  asks: { n: number; text: string; covered: boolean }[];
  dropped: { kind: DroppedKind; text: string }[];
  invented: string[];
  vague: string[];
  missing_done_when: boolean;
  contradictions: { a: string; b: string }[];
}

export interface BeforeActionReply extends ReplyEnd {
  moment: "before_action";
  verdict: DoubleCheckVerdict;
  rules: { id: string; kind: Memory["kind"]; text: string }[];
  needs_approval: boolean;
  approval_reason?: string;
  irreversible: boolean;
  questions: string[];
}

export interface BeforeReplyReply extends ReplyEnd {
  moment: "before_reply";
  verdict: DoubleCheckVerdict;
  unproven: { claim: string; why: string }[];
  hedges: string[];
  deferred: string[];
  open_asks: string[];
  broken_rules: { id: string; text: string; line: string }[];
  owner_line_missing: boolean;
}

export type DoubleCheckReply = BeforeWorkReply | BeforeActionReply | BeforeReplyReply;

/** A reply is read by an agent in the middle of a task, so it stays under 6,000 characters as JSON. */
const REPLY_BUDGET = 5900;
const FIX_MAX = 6;

/** How long a text is once it sits in JSON: a quote or a backslash takes two characters there. */
const jsonLength = (text: string) => JSON.stringify(text).length - 2;

/**
 * Cut a text to `max` characters as it will be sent. Every piece of the
 * caller's text in a reply goes through here, so the size of a reply is set by
 * its caps and not by what the text holds.
 */
function clip(text: string, max: number): string {
  if (jsonLength(text) <= max) return text;
  let cut = cutText(text, max - 3).trimEnd();
  while (jsonLength(cut) > max - 3) cut = cutText(cut, cut.length - 1).trimEnd();
  return `${cut}...`;
}

/** Keep the first `max` entries and count the rest, so a long list never hides that it was cut. */
function cap<T>(list: T[], max: number, name: string, more: Record<string, number>): T[] {
  if (list.length > max) more[name] = (more[name] ?? 0) + list.length - max;
  return list.slice(0, max);
}

/**
 * Drop entries from the longest list, one at a time, until the reply fits.
 * Every list keeps its first entry, and verdict, fix and next are never cut:
 * with one entry per list a reply is far below the budget, because every text
 * in it is clipped.
 */
function trimToFit(build: () => object, lists: Record<string, unknown[]>, more: Record<string, number>): void {
  while (JSON.stringify(build()).length > REPLY_BUDGET) {
    const longest = Object.entries(lists)
      .filter(([, list]) => list.length > 1)
      .sort((a, b) => JSON.stringify(b[1]).length - JSON.stringify(a[1]).length)[0];
    if (!longest) return;
    longest[1].pop();
    more[longest[0]] = (more[longest[0]] ?? 0) + 1;
  }
}

const moreOf = (more: Record<string, number>) => (Object.keys(more).length > 0 ? { more } : {});

// ---------------------------------------------------------------- words

const wordSet = (list: string) => new Set(list.split(" "));
const LETTER = /[\p{L}\p{N}]/u;
const lowerPlain = (text: string) => text.toLowerCase().replace(/[\u2018\u2019]/g, "'").replace(/[\u201C\u201D]/g, '"');
const straight = (text: string) => text.replace(/[\u2018\u2019]/g, "'").replace(/[\u201C\u201D]/g, '"');

/** Words that hold a sentence together and say nothing about its subject. */
const FUNCTION_WORDS = wordSet(
  "a an the and or but nor so yet for of to in on at by as with from into onto over under about after before between through during against per via than then that this these those it its is are was were be been being am do does did doing done have has had having will would shall should can could may might must i me my mine we us our ours you your yours he him his she her hers they them their theirs who whom whose which what when where why how there here not no yes if else unless until till while because since though although whether also too very just really only even still again ever never always now today please thanks thank ok okay oh hey hi hello um uh like re ll ve don doesn didn isn aren wasn weren won wouldn couldn shouldn hasn haven hadn mustn ain needn gonna wanna gotta lets let all any some each every both either neither such own same other another more most much many few less enough one ones first thing things stuff something anything everything nothing someone anyone everyone out up off down plus etc eg ie vs others cannot dont doesnt didnt isnt arent wasnt werent wont wouldnt couldnt shouldnt hasnt havent hadnt cant im ive youre youll youve theyre weve thats whats theres heres percent",
);

/** One spelling for the forms a light stemmer cannot join by rule. */
const ALIASES: Record<string, string> = Object.fromEntries(
  "built:build sent:send paid:pay bought:buy purchase:buy purchased:buy purchasing:buy wrote:write written:write ran:run found:find kept:keep deployment:deploy deletion:delete removal:remove approval:approve payment:pay docs:document doc:document documentation:document config:configure configuration:configure installation:install implementation:implement confirmation:confirm verification:verify notification:notify invitation:invite signature:sign connection:connect selection:select collection:collect detection:detect completion:complete description:describe subscription:subscribe submission:submit repo:repository prod:production db:database perf:performance website:site application:app cancelled:cancel cancelling:cancel cancellation:cancel emojis:emoji apis:api setting:settings"
    .split(" ")
    .map((pair) => pair.split(":") as [string, string]),
);

/** Nouns the rules below would fold into a common verb: "settings" is not "set" and "news" is not "new". */
const KEPT_WHOLE = wordSet("settings news");

/**
 * A light stemmer: plural, tense and a few noun endings come off so "deploys",
 * "deployed" and "deployment" meet. It only has to be the same on both sides of
 * a comparison; it does not have to produce real words.
 */
function stem(raw: string): string {
  if (KEPT_WHOLE.has(raw)) return raw;
  let word = ALIASES[raw] ?? raw;
  if (word.length > 4 && word.endsWith("ies")) word = `${word.slice(0, -3)}y`;
  else if (/(?:ss|sh|ch|x|z)es$/.test(word)) word = word.slice(0, -2);
  else if (word.length > 3 && /[^sui]s$/.test(word)) word = word.slice(0, -1);
  word = ALIASES[word] ?? word;
  if (word.length > 6) word = word.replace(/is(ation|e|ed|ing|er)$/, "iz$1");
  if (/iz(?:ation|e|ed|ing|er)$/.test(word) && word.length > 6) return word.replace(/iz(?:ation|e|ed|ing|er)$/, "iz");
  if (word.length > 6 && word.endsWith("ation")) word = `${word.slice(0, -5)}at`;
  else if (word.length > 6 && word.endsWith("ness")) word = word.slice(0, -4);
  else if (word.length > 4 && word.endsWith("ied")) word = `${word.slice(0, -3)}y`;
  else if (word.length > 5 && word.endsWith("ing") && /[aeiouy]/.test(word.slice(0, -3))) word = word.slice(0, -3);
  else if (word.length > 4 && word.endsWith("ed") && !word.endsWith("eed") && /[aeiouy]/.test(word.slice(0, -2))) word = word.slice(0, -2);
  if (word.length > 3 && word.endsWith("e") && !word.endsWith("ee")) word = word.slice(0, -1);
  if (word.length > 3 && /([^aeiou\d])\1$/.test(word)) word = word.slice(0, -1);
  return word;
}

/** Verbs and adjectives so common in requests that sharing one says nothing: "fix", "add", "better". */
const GENERIC = new Set(
  "need want get make use take put give look see know think feel say tell ask go come keep try work seem able sure right well fine good better best great nice bad worse new old fix add create build update change implement include improve touch modify edit alter set feature"
    .split(" ")
    .map(stem),
);

/** "force push", "force-push" and "push --force" are one act, so they become one word. */
function oneForcePush(text: string): string {
  const joined = text.replace(/\bforce[- ]?push/g, "forcepush");
  return /(?:^|\s)(?:--force(?:-with-lease)?|-f)(?=\s|$)/.test(joined) ? joined.replace(/\bpush/, "forcepush") : joined;
}

/** "50", "30s" and "5k" are amounts. They are compared as numbers, not as words. */
const isAmount = (word: string) => /^\d+(?:%|px|ms|s|m|h|d|x|k|kb|mb|gb|tb|am|pm|st|nd|rd|th)?$/.test(word);

/**
 * Every word that carries meaning, stemmed. The verbs stay in. A word is left
 * out for what it is, never for what its stem looks like: "theme" is not
 * "them" and "notes" is not "not".
 */
function strictStems(text: string): string[] {
  const out: string[] = [];
  for (const raw of oneForcePush(lowerPlain(text)).split(/[^\p{L}\p{N}]+/u)) {
    if (raw.length >= 2 && !FUNCTION_WORDS.has(raw) && !isAmount(raw)) out.push(stem(raw));
  }
  return out;
}

const strictSet = (text: string) => new Set(strictStems(text));
/** The words that say what a line is about: the generic verbs are gone. */
const contentSet = (text: string) => new Set(strictStems(text).filter((word) => !GENERIC.has(word)));

function shared(a: Set<string>, b: Set<string>): number {
  let count = 0;
  for (const word of a) if (b.has(word)) count += 1;
  return count;
}

/** Most of the words, not all: a restatement may drop a filler word and still carry the line. */
const enough = (size: number) => Math.ceil(size * 0.6);

/** Two lines as the words to compare them on: what each is about, or every word when one is made only of common ones ("fix the build"). */
function comparable(a: string, b: string): [Set<string>, Set<string>] {
  const about: [Set<string>, Set<string>] = [contentSet(a), contentSet(b)];
  return about[0].size > 0 && about[1].size > 0 ? about : [strictSet(a), strictSet(b)];
}

/** The words as written, lowercase and singular, for exact names such as "MCPs" and "Google MCP". */
function plainWords(text: string): string[] {
  return lowerPlain(text)
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
    .map((word) => (word.length > 3 && word.endsWith("s") && !word.endsWith("ss") ? word.slice(0, -1) : word));
}

// ---------------------------------------------------------------- sentences

const LIST_MARKER = /^(?:[-*+\u2022]|\d{1,3}[.)])\s+/;
const END_MARKS = ".!?";

const linesOf = (text: string) => text.split("\n").map((part) => part.trim()).filter(Boolean);

/** The lines of a bulleted or numbered list, without their markers. */
const listItemsOf = (text: string) =>
  linesOf(text)
    .filter((part) => LIST_MARKER.test(part))
    .map((part) => part.replace(LIST_MARKER, "").trim());

/** Cut trailing marks by walking back from the end: one pass, however long the run of punctuation is. */
function dropTrailing(text: string, marks: string): string {
  let end = text.length;
  while (end > 0 && marks.includes(text[end - 1])) end -= 1;
  return text.slice(0, end);
}

/** Sentences and list lines in the order written, without list markers or heading marks. */
function sentencesOf(text: string): string[] {
  return linesOf(text)
    .flatMap((part) =>
      part
        .replace(LIST_MARKER, "")
        .replace(/^#{1,6}\s+/, "")
        .replace(/\b(?:e\.g|i\.e)\.(?=\s)/gi, (short) => short.replace(/\./g, ""))
        .split(/(?<=[.!?])\s+/),
    )
    .map((part) => part.trim())
    .filter((part) => LETTER.test(part));
}

const TAKEN_BACK = /\b(?:scratch that|strike that|no wait|wait no|actually no|never mind that|forget that|ignore that)\b[,.;:!\s]*/i;

/** "Make it blue, no wait, make it red": the speaker took the first part back, so it is neither an ask nor a detail to carry. */
function withoutTakenBack(sentences: string[]): string[] {
  const kept: string[] = [];
  for (const sentence of sentences) {
    const found = TAKEN_BACK.exec(sentence);
    if (!found) {
      kept.push(sentence);
      continue;
    }
    if (!LETTER.test(sentence.slice(0, found.index))) kept.pop();
    const rest = sentence.slice(found.index + found[0].length);
    if (LETTER.test(rest)) kept.push(rest);
  }
  return kept;
}

// ---------------------------------------------------------------- other languages

const LATIN_ELSEWHERE = wordSet("el la los las una unos del al que por para con sin pero esta este todos todas como y le les des du une et est pas pour avec sur dans tous toutes vous nous je tu il ce cette mes der das den dem ein eine einen und ist nicht mit f\u00FCr auf von zu im bitte alle alles o os um uma e do da dos das n\u00E3o com lo gli di che per non sono tutti tutte ho het een niet voor naar en van alla och att inte till wszystkie nie na jest i\u00E7in ve bir");
/** Words that are English too say nothing about which language this is. */
const ENGLISH_TOO = wordSet("do on in to i a an as no den im per en e o um al die dos na com van ho");
/** Orders that send, delete, pay or publish, in the languages an agent is most often asked to work in. */
const ACTS_ELSEWHERE = /^(?:env(?:iar|i[ae]|\u00EDa|\u00EDe|\u00EDen|iarl\p{L}+)|borr(?:ar|a|e|en|arl\p{L}+)|elimin(?:ar|a|e|en|are|er|arl\p{L}+)|public(?:ar|a|o|arl\p{L}+)|publi(?:que|er|ez)|pagu?(?:ar|a|ue|are)|compr(?:ar|a|e)|supprim(?:er|e|ez)|envo(?:yer|yez|ie)|payer|acheter|l\u00F6sch\p{L}*|sende|senden|schick(?:en|e|t)|bezahl(?:en|e|t)|ver\u00F6ffentlich\p{L}*|kaufen|kaufe|apagar|apague|excluir|exclua|invi(?:are|a)|cancell(?:are|a)|pubblic(?:are|a)|verwijder(?:en|t)?|verstuur(?:en|t)?|betaal|betalen|usu\u0144|usun\u0105\u0107|wy\u015Blij)$/iu;

/**
 * Whether a text is written in another language. Every check here reads English
 * words, so on such a text a clean result would only mean that nothing was read.
 */
function notEnglish(text: string): boolean {
  let latin = 0;
  let other = 0;
  for (const [letters] of text.matchAll(/\p{L}+/gu)) {
    const own = letters.replace(/[^\p{Script=Latin}]/gu, "").length;
    latin += own;
    // One character of Chinese or Japanese carries about as much as three letters.
    other += (letters.length - own) * (/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u.test(letters) ? 3 : 1);
  }
  if (other > latin) return true;
  let foreign = 0;
  let english = 0;
  for (const word of lowerPlain(text).split(/[^\p{L}']+/u)) {
    if (ACTS_ELSEWHERE.test(word)) foreign += 2;
    else if (LATIN_ELSEWHERE.has(word) && !ENGLISH_TOO.has(word)) foreign += 1;
    else if ((FUNCTION_WORDS.has(word) || VERBS.has(word)) && !LATIN_ELSEWHERE.has(word)) english += 1;
  }
  return foreign >= 2 && foreign > english;
}

// ---------------------------------------------------------------- reading a request

const LEAD_IN = /^(?:(?:okay|ok|so|and|now|plus|also|then|well|first|second|third|next|finally|lastly|please|hey|hi|hello|yes|yeah|oh|but|btw|additionally|afterwards|just)[,:\s]+)+/i;

/** Verbs a request starts with when it is an order: "Add a footer", "Deploy it". */
const VERBS = wordSet(
  "add adjust align allow analyze analyse answer apply archive audit automate backup benchmark book boost build bump buy calculate call cancel capture center centre change check choose clean clear clone close collect combine commit compare compile complete compress configure confirm connect consolidate continue convert copy correct count crawl create cut debug decide define delete deploy describe design detect determine develop disable do document download draft draw drop duplicate edit email embed enable estimate evaluate examine expand explain explore export extend extract fetch figure fill filter find finish fix format generate get give go group handle help hide identify implement import improve include increase index inspect install integrate investigate launch lint list load log look lower make map measure merge migrate minify mock monitor move name open optimize optimise order organize organise outline parse pick pin plan polish post prepare print prioritize process profile proofread protect publish pull push put rank read rebuild record redesign redo reduce refactor refresh remove rename render reorder replace reply report research reset resize resolve respond restore restructure retry return review revert rewrite rework run save scaffold scan schedule scrape search secure select send set setup ship shorten show simplify sketch sort speed split start store streamline style submit summarize summarise support swap switch sync tag take tell test tidy track translate trim try turn tweak unify update upgrade upload use validate verify wire wrap write",
);
const COPULA = wordSet("is are was were isn't aren't wasn't weren't has have had hasn't haven't does doesn't did didn't will won't would can can't could should seems seem");
const DETERMINER = wordSet("the a an this that these those my our your its their his her all every each some any it them everything anything something me us him one both no");

/** An order, not a sentence that happens to start with a noun spelled like a verb: "Test results are below" reports, "Test the results" asks. */
function imperative(clause: string): boolean {
  const [first, second, third] = lowerPlain(clause)
    .split(/\s+/, 4)
    .map((word) => word.replace(/[^\p{L}']/gu, ""));
  if (!first || !VERBS.has(first)) return false;
  if (first === "do") return second !== undefined && DETERMINER.has(second);
  if (!second || DETERMINER.has(second)) return true;
  return !COPULA.has(second) && !(third !== undefined && COPULA.has(third));
}

/** "Don't know" and "don't have" report a problem; they forbid nothing. */
const NOT_AN_ORDER = String.raw`(?!\s+(?:forget|hesitate|worry|know|understand|have|get|seem|think|care|remember|realize|realise|want|like|need|see|feel|mind|work)\b)`;
const PROHIBITION = new RegExp(
  String.raw`^(?:(?:(?:make sure|ensure|be sure|be careful|take care|try|remember)(?: that)?(?: you| we| to)?\s+)?(?:do not|don't|dont|never|not to)\b|you (?:should|must|shall|will|can|may) (?:never|not)\b|you (?:cannot|can't|shouldn't|mustn't)\b|you(?:'re| are) (?:just |really )?not (?:gonna|going to|allowed to|to)\b)${NOT_AN_ORDER}`,
  "i",
);
const DEONTIC = /\b(?:must not|must never|mustn't|may not|shall not|(?:is|are) not allowed|not allowed to|(?:is|are) forbidden|off[- ]limits)\b/i;
const NO_THING = /^no (?!one\b|idea\b|wait\b|problem\b|worries\b|way\b|matter\b|longer\b|thanks\b|doubt\b|clue\b|need\b|rush\b|i\b|it\b|that\b|this\b|you\b|we\b)\p{L}/iu;
const LEFT_ALONE = /^(?:leave|keep)\b.{0,80}\b(?:alone|as is|as it is|as they are|untouched|unchanged|intact|the same)\b|^keep (?:the|my|our|your|all)\s/i;
/** "Keep the page under 250 kb": a bound the result has to stay inside. */
const BOUND = /^(?:keep|stay|remain)\b.{0,80}?\b(?:under|below|within|at most|less than|no more than|not more than|at least|above|over)\s+[$\u20AC\u00A3]?\d/i;
/** A clause that as a whole says what not to do, or what must stay as it is. */
const forbids = (clause: string) => PROHIBITION.test(clause) || DEONTIC.test(clause) || NO_THING.test(clause) || LEFT_ALONE.test(clause) || BOUND.test(clause);
const RESTRICTION = /\b(without|at most|no more than|not more than|except|but not|other than|nothing else|only)\b/gi;
/** "Without asking" hands over a decision; it limits nothing. */
const FREE_HAND = /^\s+(?:asking|checking|confirming|waiting|approval|permission|my\b|me\b|a doubt|question|further)/i;
const ONLY_BEFORE = /\b(?:the|not|if|it|that|which|this|they|he|she|there|was|were|is|are|has|have|had|can|could|will|would)\s+$/i;
const ONLY_AFTER = /^\s+(?:way|thing|one|reason|problem|issue|time|works|happens|shows|appears|fails|seems|just)\b/i;

/** The limit a clause sets, in the user's words, or nothing. */
function limitIn(clause: string): string | undefined {
  if (forbids(clause)) return clause;
  for (const found of clause.matchAll(RESTRICTION)) {
    const marker = found[1].toLowerCase();
    const before = clause.slice(0, found.index);
    const after = clause.slice(found.index + found[0].length);
    if (marker === "without" && FREE_HAND.test(after)) continue;
    if (marker === "only" && (ONLY_BEFORE.test(before) || ONLY_AFTER.test(after))) continue;
    return marker === "only" || marker === "nothing else" ? clause : clause.slice(found.index);
  }
  return undefined;
}

const POLITE = /^(?:(?:can|could|would|will) you(?: please| kindly)?|(?:i|we)(?:'d| would)(?: really| also| just)? (?:like|love)(?: for)?(?: you)? to|(?:i|we)(?: really| also| just| still)? (?:need|want)(?: you)? to|(?:i|we)(?:'d| would)(?: really| also| just)? (?:like|love)|(?:i|we)(?: really| also| just| still)? (?:need|want|wanna)|(?:i'm|i am|we're|we are) (?:trying|looking|hoping) to|let's|lets|let us|help me(?: to)?|(?:you|we) (?:should|need to|have to|must|ought to|gotta)|you(?:'re| are) (?:gonna|going to)|(?:don't|do not|never) forget to|remember to|(?:make sure|ensure|be sure)(?: that| to)?)\s+/i;
/** "I want it to have a map": cut after "I want", what is left no longer says who does what. */
const OBJECT_FIRST = /^(?:it|this|that|them|these|those|him|her|us|everyone|everything|there)\b/i;
const REQUIREMENT = /\b(?:should|must|needs? to|has to|have to|ought to)\b/i;
/** A check that the listener follows, not something to do: "okay?", "does that make sense?". */
const TAG_QUESTION = /^(?:okay|ok|right|yeah|yes|no|cool|alright|deal|got it|understood|you know|(?:you )?(?:know|see) what i mean|(?:does (?:that|this|it) (?:all )?)?makes? sense|sounds? good|is (?:that|this) (?:ok|okay|clear|fine|alright|cool)|are you (?:with me|following)|how are you(?: doing)?|how's it going|can you do (?:that|this|it)|any questions)$/i;
const FAULT_NOUN = String.raw`(?:errors?|bugs?|exceptions?|glitch(?:es)?|typos?|warnings?|timeouts?|crash(?:es)?|404s?|500s?)\b(?!\s+(?:trackers?|reports?|handling|handlers?|messages?|pages?|logs?|logging|boundary|boundaries|codes?|states?|rates?|budgets?)\b)`;
/**
 * A sentence that reports a fault, which asks for a fix: "login is broken",
 * "the header overlaps the logo", "I get an error on save". A fault word used
 * as a plain noun ("the bug tracker is Linear") is context, not an ask.
 */
const SYMPTOM = new RegExp(
  [
    String.raw`\b(?:broken|buggy|misaligned|unreadable|cut off|not working|stopped working|no longer|(?:is|are|went|goes) down)\b`,
    String.raw`\b(?:is|are|was|were|looks?|seems?|feels?|gets?|got|stays?|still|so|too|very|really|completely|totally|it's|that's|they're)\s+(?:\p{L}+\s+){0,2}?(?:wrong|missing|slow|stuck|frozen|ugly|bad|terrible|awful|confusing|blank|blurry|laggy)\b`,
    String.raw`^(?:missing|wrong|slow)\b`,
    String.raw`\b(?:breaks|broke|breaking|fails?|failing|failed|crash(?:es|ed|ing)|hangs?|hanging|freezes?|froze|freezing|overlap(?:s|ped|ping)?|times? out|timing out|timed out|hallucinat\p{L}*|flicker(?:s|ing)?|keeps \p{L}+ing)\b`,
    String.raw`\b(?:get(?:s|ting)?|got|see(?:s|ing)?|saw|throw(?:s|ing)?|threw|shows?|showing|returns?|returning|gives?|giving|gave|hits?|hitting|has|have|had|with|there(?:'s| is| are| was| were))\s+(?:(?:an?|the|some|this|that|these|those|another|\d+)\s+)?(?:\p{L}+\s+)?${FAULT_NOUN}`,
    String.raw`(?<!\bi )\b(?:forgets|forgot|loses|lost|ignores|ignored)\b`,
    String.raw`\b(?:can't|cannot|doesn't|does not|don't|do not|isn't|aren't|is not|are not|won't|will not|didn't|did not)(?! (?:know|understand|think|care|want|like|remember|mind|have|need)\b) \p{L}+`,
  ].join("|"),
  "iu",
);

const upperFirst = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** The ask a clause makes, in the user's words without the lead-in, or nothing when it only gives context. */
function askIn(clause: string, question: boolean): string | undefined {
  if (forbids(clause) || TAG_QUESTION.test(clause)) return undefined;
  const polite = POLITE.exec(clause);
  const wanted = polite ? clause.slice(polite[0].length) : "";
  if (LETTER.test(wanted)) return OBJECT_FIRST.test(wanted) ? clause : upperFirst(wanted);
  if (REQUIREMENT.test(clause) || imperative(clause)) return clause;
  if (question) return `${clause}?`;
  return SYMPTOM.test(clause) ? `Fix: ${clause}` : undefined;
}

/**
 * "Add a pricing page, a blog, and a contact form" is three asks: read as one,
 * a restatement could lose the blog and still carry most of the words. Only a
 * list of three or more "a ..." items is split, so "the header and footer" stays whole.
 */
function listedAsks(ask: string): string[] {
  const parts = ask.split(/,\s+(?:and\s+)?(?=an?\s)/i);
  const head = /^(?:\p{L}+\s+)?(?=an?\s)/iu.exec(parts[0]);
  if (parts.length < 3 || !head) return [ask];
  return parts.map((part, index) => (index === 0 ? part : upperFirst(head[0] + part)));
}

const startsAnAsk = (part: string) => {
  const head = part.replace(LEAD_IN, "");
  return PROHIBITION.test(head) || NO_THING.test(head) || LEFT_ALONE.test(head) || BOUND.test(head) || POLITE.test(head) || imperative(head);
};

interface Clause {
  text: string;
  question: boolean;
}

/**
 * A sentence cut where a new order starts: "Add dark mode but don't touch
 * billing" is two clauses, "fix the header and footer" is one. The pieces are
 * joined back unless the next one starts like an order, so no regular
 * expression ever has to guess across the whole sentence.
 */
function clausesOf(sentence: string): Clause[] {
  const question = sentence.endsWith("?");
  const pieces = dropTrailing(sentence, END_MARKS).split(/(;\s*|,\s+|:\s+|\s\(|\s[-\u2013\u2014]{1,3}\s|\u2014|\s(?:and|but|then|plus|also)\s)/i);
  const joined: string[] = [];
  for (let index = 0; index < pieces.length; index += 2) {
    if (index === 0 || pieces[index - 1].startsWith(";") || startsAnAsk(pieces[index])) joined.push(pieces[index]);
    else joined[joined.length - 1] += pieces[index - 1] + pieces[index];
  }
  return joined
    .map((part) => part.replace(LEAD_IN, "").trim())
    // "Fix the logo (keep the colors)": the bracket was cut open, so its other half goes too.
    .map((part) => (part.endsWith(")") && !part.includes("(") ? dropTrailing(part, ")") : part))
    .filter((part) => LETTER.test(part))
    .map((text, index, all) => ({ text, question: question && index === all.length - 1 }));
}

interface Definition {
  phrase: string;
  means: string;
}

const NOT_A_TERM = wordSet("that this it which what he she they we you i who there here everything nothing something also really just basically actually usually probably simply only never always");
const MEANS = /\s(?:means|stands for|is short for|refers to)\s/i;

/** A word the user defined: "/mission means /goal", "by ship I mean deploy". The definition is theirs to keep. */
function definitionIn(sentence: string): Definition | undefined {
  const text = dropTrailing(straight(sentence), END_MARKS);
  const said = /\b(?:when i say|by)\s+(.{1,60}?),?\s+i mean\s+(.{1,160})/i.exec(text);
  if (said) return { phrase: said[1].replace(/^"|"$/g, ""), means: said[2].split(/[,;]/)[0].trim() };
  const found = MEANS.exec(text);
  if (!found) return undefined;
  const phrase = text.slice(0, found.index).split(/[,;:]/).pop()?.replace(LEAD_IN, "").trim() ?? "";
  const means = text.slice(found.index + found[0].length).split(/[,;]/)[0].trim();
  const words = phrase.toLowerCase().split(" ");
  if (!LETTER.test(phrase) || !LETTER.test(means) || words.length > 4 || words.some((word) => NOT_A_TERM.has(word))) return undefined;
  return { phrase: phrase.replace(/^"|"$/g, ""), means };
}

const GREETING = /^(?:hi|hey|hello|yo|thanks|thank you|thx|ok|okay|cool|great|nice|yes|no|yep|nope|sure|got it|sounds good|good (?:morning|afternoon|evening|night)|perfect|awesome)\b/i;
const STATES_A_FACT = /\b(?:is|are|was|were|am|has|have|had|did|does|do|will|would|can|could|should|i'm|it's|that's|there's|we're|they're)\b/i;
const ASKS_MAX = 20;

/** "Dark mode please" and "login page redesign" name a job without a verb. A greeting or a plain statement does not. */
function bareAsk(words: string): string[] {
  const text = dropTrailing(words.replace(/\s+/g, " ").trim(), END_MARKS);
  const isJob = text.split(" ").length <= 12 && !forbids(straight(text).replace(LEAD_IN, "")) && contentSet(text).size > 0 && !GREETING.test(text) && !STATES_A_FACT.test(straight(text));
  return isJob ? [text] : [];
}

function uniqueBy<T>(items: T[], key: (item: T) => string): T[] {
  const seen = new Set<string>();
  return items.filter((item) => {
    const id = key(item);
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  });
}

/** What a limit is about. One made only of common words ("don't add new features") is read on those words. */
const limitWords = (limit: string) => [contentSet(limit), strictSet(limit)].find((words) => words.size > 0) ?? new Set<string>();

interface Reading {
  asks: string[];
  /** Asks the request holds beyond the ones listed. */
  unread: number;
  limits: string[];
  definitions: Definition[];
  /** The request without list markers and without what the speaker took back. */
  sentences: string[];
}

/**
 * The request as asks, limits and definitions. A long dictated message is read
 * by the dictation reader, the same one start uses, so both tools count the
 * same asks. Anything else is read clause by clause.
 */
function readRequest(request: string): Reading {
  // Pasted code is what the request is about. Its lines are not asks.
  const prose = request.replace(/```[^`]*(?:```|$)/g, " ");
  const reading = readWords(LETTER.test(prose) ? prose : request);
  if (reading.asks.length > 0) return reading;
  // "I want you to, um, like fix the login": the filler hid the order.
  const said = request.replace(/\b(?:um+|uh+|erm+)\b[,\s]*/gi, "").replace(/\b(to|and|then|please)\s+(?:(?:like|maybe|just|also|kinda|sort of|kind of|basically),?\s+)+/gi, "$1 ");
  return said === request ? reading : readWords(said);
}

function readWords(request: string): Reading {
  const sentences = withoutTakenBack(sentencesOf(request));
  const items = listItemsOf(request);
  // One line that starts with a dash can be a signature. Two or more are a list.
  const listed = new Set(items.length > 1 ? items : []);
  const own: string[] = [];
  const limits: string[] = [];
  const definitions: Definition[] = [];
  for (const sentence of sentences) {
    const clauses = clausesOf(sentence);
    const asked = clauses.map((clause) => askIn(clause.text, clause.question)).filter((ask): ask is string => ask !== undefined).flatMap(listedAsks);
    const limited = clauses.map((clause) => limitIn(clause.text)).filter((limit): limit is string => limit !== undefined);
    const defined = definitionIn(sentence);
    // A list line with no verb still names a job: "- dark mode" under "please do these".
    const namesJob = asked.length === 0 && limited.length === 0 && !defined && listed.has(sentence);
    own.push(...(namesJob ? bareAsk(sentence) : asked));
    limits.push(...limited);
    if (defined) definitions.push(defined);
  }
  const spoken = readDictation(request);
  const asks = uniqueBy(spoken ? spoken.jobs : own.length > 0 ? own : bareAsk(request), (ask) => [...strictSet(ask)].sort().join(" ") || ask);
  const everyLimit = [...(spoken?.limits ?? []), ...(spoken?.scope ?? []).map((scope) => scope.split(". Instead:")[0]), ...limits];
  return {
    asks: asks.slice(0, ASKS_MAX),
    unread: (spoken?.dropped ?? 0) + Math.max(0, asks.length - ASKS_MAX),
    limits: uniqueBy(everyLimit.filter((limit) => limitWords(limit).size > 0), (limit) => [...limitWords(limit)].sort().join(" ")),
    definitions: uniqueBy([...(spoken?.definitions ?? []), ...definitions], (definition) => plainWords(definition.phrase).join(" ")),
    sentences,
  };
}

// ---------------------------------------------------------------- details worth carrying

const NUMBER_WORDS: Record<string, string> = { two: "2", three: "3", four: "4", five: "5", six: "6", seven: "7", eight: "8", nine: "9", ten: "10", eleven: "11", twelve: "12" };
const NUMBER_WORD = /\b(?:two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\b/g;
const UNIT = wordSet("% px ms s sec secs m min mins h hr hrs d k kb mb gb tb x pm am pt em rem vh vw st nd rd th");
/** A unit written after a space, so "250 kb" is reported whole and not as a bare "250". */
const SPACED_UNIT = /^ (?:%|percent|px|ms|kb|mb|gb|tb|am|pm|seconds?|secs?|minutes?|mins?|hours?|hrs?|days?|weeks?|months?|years?|words?|characters?|chars?|lines?|pages?|items?|times)(?![\p{L}\p{N}_])/u;
const CURRENCY_SIGN = /^[$\u20AC\u00A3]$/;
// A date, a number with thousands commas, or digits joined by dots, colons and slashes (a version, a time, "24/7").
const NUMBER = /(?<![\p{L}\p{N}_.])(?<![\p{L}_]-)(\d{4}-\d{1,2}-\d{1,2}|\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:[.:/]\d+)*)(%|[a-z]{0,4})(?![\p{L}\p{N}_])/giu;

/** Every number in a text, as one spelling per value ("1,000", "1000" and "1k" are the same, and so are "3" and "three"), mapped to how it was written. */
function numbersIn(text: string): Map<string, string> {
  const found = new Map<string, string>();
  const plainText = lowerPlain(text);
  for (const match of plainText.matchAll(NUMBER)) {
    const [whole, written, suffix] = match;
    if (suffix && !UNIT.has(suffix)) continue;
    const plain = written.replace(/,(?=\d{3})/g, "");
    // Rounded, so "1.1k" and "1100" are the same value whatever the float arithmetic leaves behind.
    const value = /^\d+(?:\.\d+)?$/.test(plain) ? String(Math.round(Number(plain) * (suffix === "k" ? 1000 : 1) * 1e6) / 1e6) : plain;
    const end = match.index + whole.length;
    const unit = suffix ? "" : (SPACED_UNIT.exec(plainText.slice(end, end + 12))?.[0] ?? "");
    const sign = CURRENCY_SIGN.test(plainText.charAt(match.index - 1)) ? plainText.charAt(match.index - 1) : "";
    if (!found.has(value)) found.set(value, sign + whole + unit);
  }
  for (const [word] of plainText.matchAll(NUMBER_WORD)) if (!found.has(NUMBER_WORDS[word])) found.set(NUMBER_WORDS[word], word);
  return found;
}

/**
 * A date written in digits. "12/24/2026" can put the month or the day first, so
 * both orders share one key with "2026-12-24", and "December 24" matches on a day it could be.
 */
function dateOf(value: string): { key: string; year: string; days: string[]; parts: string[] } | undefined {
  const found = /^(?<y>\d{4})-(?<a>\d{1,2})-(?<b>\d{1,2})$|^(?<c>\d{1,2})\/(?<d>\d{1,2})\/(?<z>\d{4})$/.exec(value)?.groups;
  if (!found) return undefined;
  const year = found.y ?? found.z;
  const [one, two] = [Number(found.a ?? found.c), Number(found.b ?? found.d)];
  return { key: `${year}:${Math.min(one, two)}:${Math.max(one, two)}`, year, days: (found.y ? [two] : [one, two]).map(String), parts: [year, String(one), String(two)] };
}

/** Does a restatement hold this number, whichever way it writes a date? */
function numberKeeper(restated: string): (value: string) => boolean {
  const written = new Set(numbersIn(restated).keys());
  const dates = [...written].map(dateOf).filter((date) => date !== undefined);
  return (value) => {
    if (written.has(value) || dates.some((date) => date.parts.includes(value))) return true;
    const date = dateOf(value);
    return date !== undefined && (dates.some((other) => other.key === date.key) || (written.has(date.year) && date.days.some((day) => written.has(day))));
  };
}

const QUOTED = /"([^"\n]{2,160})"|(?<![\p{L}\p{N}])'([^'\n]{2,160})'(?![\p{L}\p{N}])/gu;

/** Phrases the user put in quotes: wording they want kept exactly. */
function quotesIn(text: string): string[] {
  return uniqueBy(
    [...straight(text).matchAll(QUOTED)].map((found) => dropTrailing((found[1] ?? found[2]).trim(), ".,;:!?")).filter((quote) => LETTER.test(quote)),
    (quote) => quote.toLowerCase(),
  );
}

const SHOUTED = wordSet("OK NOT NO YES AND OR THE ALL NEVER ALWAYS MUST DO DONT STOP NOW PLEASE ASAP TODO FYI IMPORTANT NOTE VERY ONLY ANY EVERY NEED WANT FIX BUG IT IS ARE YOU ME MY WE IF TO IN ON AT OF FOR BE AM AS BY SO UP");
const SENTENCE_CASE = wordSet("Okay Ok Yes No Please Thanks Thank Hi Hey Hello Also And But So Then Now Plus Just Once The An It This That You We They He She If When What Why How Where Not Do Can Will");

const isPath = (core: string) => /^(?:~|\.{1,2})?\/[\w@][\w@./-]*$/.test(core) || (/^[\w.@-]+(?:\/[\w.@-]+)+$/.test(core) && /\.\w{1,5}$/.test(core));

/** A token without the brackets, quotes and punctuation around it. */
const coreOf = (raw: string) => dropTrailing(raw.replace(/^[("'[{<*_]+/, ""), ".,;:!?)\"']}>*_");

/** How a token is a name: code-like (a path, a flag, a file, an identifier), an acronym, or a capitalised word. */
function nameShape(core: string): "code" | "caps" | "proper" | undefined {
  if (/^https?:\/\/\S+$/i.test(core)) return "code";
  // Nothing longer is a name, and the shape tests below are only cheap on a short token.
  if (core.length > 120) return undefined;
  if (/^@[\w.-]+$/.test(core) || /^[\w.+-]+@[\w-]+(?:\.[\w-]+)+$/.test(core)) return "code";
  if (isPath(core) || /^--[a-z][\w-]*$/i.test(core)) return "code";
  if (/^[\w-]+(?:\.[\w-]+)+$/.test(core) && /\p{L}/u.test(core) && core.split(".").some((part) => part.length > 2)) return "code";
  if (/^\p{L}\w*_\w+$/u.test(core) || (/^[A-Za-z][A-Za-z0-9]*$/.test(core) && /[a-z][A-Z]/.test(core))) return "code";
  if (/^[A-Za-z][\w.-]*\d[\w.-]*$/.test(core)) return "code";
  if (/^\d[\w-]*[A-Za-z][\w-]*$/.test(core) && !UNIT.has(core.replace(/^[\d.,]+/, "").toLowerCase())) return "code";
  if (/^[A-Z][A-Z0-9]+s?$/.test(core)) return SHOUTED.has(core) ? undefined : "caps";
  if (/^[A-Z][a-z]+(?:'s)?$/.test(core)) return SENTENCE_CASE.has(core.replace(/'s$/, "")) ? undefined : "proper";
  return undefined;
}

/**
 * Names in the request: code-like tokens, acronyms and capitalised words that
 * are not just the start of a sentence. A run such as "Google MCP" is one name.
 */
function namesIn(sentences: string[]): string[] {
  const names: string[] = [];
  const perSentence = sentences.map((sentence) =>
    straight(sentence)
      .replace(QUOTED, " ")
      .split(" ")
      .filter(Boolean)
      .flatMap((raw) => (raw.includes("/") && !isPath(coreOf(raw)) ? raw.split("/").map((part) => `${part},`) : [raw])),
  );
  const everyToken = perSentence.flat();
  // A message typed in capitals is shouting, not a list of acronyms.
  const shouting = everyToken.filter((raw) => /^[A-Z]{2,}[.,!?]?$/.test(raw)).length * 2 > everyToken.length;
  for (const tokens of perSentence) {
    const cores = tokens.map(coreOf);
    const shapes = cores.map((core) => {
      const shape = nameShape(core);
      return shape === "caps" && shouting ? undefined : shape;
    });
    let run: string[] = [];
    const endRun = () => {
      if (run.length > 0) names.push(run.join(" "));
      run = [];
    };
    tokens.forEach((raw, index) => {
      const shape = shapes[index];
      const endsHere = /[.,;:!?)\]]$/.test(raw);
      // The first word of a sentence is capitalised anyway: it counts only when a name follows it.
      const opensSentence = index === 0 && shape === "proper" && (endsHere || (shapes[1] !== "proper" && shapes[1] !== "caps"));
      if (shape === "code") {
        endRun();
        names.push(cores[index]);
      } else if ((shape === "caps" || shape === "proper") && !opensSentence) {
        run.push(cores[index].replace(/'s$/, ""));
        if (endsHere) endRun();
      } else endRun();
    });
    endRun();
  }
  for (const found of sentences.join("\n").matchAll(/`([^`\n]{1,80})`/g)) names.push(found[1].trim());
  return uniqueBy(names.filter((name) => LETTER.test(name)), (name) => plainWords(name).join(" "));
}

// ---------------------------------------------------------------- before_work

type Restatement = NonNullable<Input["restatement"]>;

const NOT_READ = "This text is not in English, and the check reads English only, so it was not checked.";

const RESTRICTS = /\b(?:not|no|never|without|only|except|unchanged|untouched|avoid|keep|leave|don't|do not|cannot|can't|zero|at most|no more than|max|maximum|until|unless)\b/i;
const VAGUE = /\b(?:improv\p{L}*|better|optimi[sz]\p{L}*|clean(?:ed|ing)?[- ]?up|cleaner|robust\p{L}*|modern\p{L}*|user[- ]friendly|intuitive|polish\p{L}*|enhanc\p{L}*|streamlin\p{L}*|as needed|as necessary|as appropriate|where appropriate|where possible|if possible|etc|and so on|and more|various|properly|appropriate(?:ly)?|nicer|nice|good|great|faster|quicker|easier|simpler|smoother|scalable|flexible|efficient(?:ly)?|high[- ]quality|production[- ]ready|best practices?|refin\p{L}*|revamp\p{L}*|tweak\p{L}*|tid(?:y|ied|ying))\b/iu;
const MEASURABLE = /\d|\b(?:pass(?:es|ed|ing)?|returns?|shows?|loads?|renders?|exists?|grade|score|no errors?|zero|at least|at most|under|within|fewer than|less than|more than|equals?|matches|screenshot|every|each|all)\b/i;

/** Words a goal uses to sum up a request without naming anything new: "the five listed changes". */
const SUMMARY = new Set(
  "request ask task job work item list change step point part user above below follow everything whole full complete finish do handle deliver ship carry two three four five six seven eight nine ten eleven twelve site page app project product".split(" ").map(stem),
);

/**
 * How much each word of an ask counts. A word that many asks share ("agent",
 * "features") says little about any one of them, so it weighs less: a line
 * that restates one ask cannot pass for its neighbour by sharing the common words.
 */
function askWeights(asks: Set<string>[]): Map<string, number> {
  const count = new Map<string, number>();
  for (const ask of asks) for (const word of ask) count.set(word, (count.get(word) ?? 0) + 1);
  return new Map([...count].map(([word, times]) => [word, 1 / times]));
}

/**
 * What an ask is about, without the wording it quotes or the file it names.
 * Those are checked as details of their own, so a restatement carries the ask
 * when it says what to do, even before it repeats every exact string.
 */
function aboutOf(ask: string): Set<string> {
  const plain = straight(ask)
    .replace(QUOTED, " ")
    .split(" ")
    .filter((token) => nameShape(coreOf(token)) !== "code")
    .join(" ");
  return [contentSet(plain), contentSet(ask)].find((words) => words.size > 0) ?? strictSet(ask);
}

/** More than half of the ask's weight sits in one restatement line. */
function covers(ask: Set<string>, restated: Set<string>[], weights: Map<string, number>): boolean {
  const weigh = (word: string) => weights.get(word) ?? 1;
  let whole = 0;
  for (const word of ask) whole += weigh(word);
  return restated.some((restatedLine) => {
    let carried = 0;
    for (const word of ask) if (restatedLine.has(word)) carried += weigh(word);
    return carried * 2 > whole;
  });
}

const OPPOSED = [["add", "remove"], ["add", "delete"], ["enable", "disable"], ["show", "hide"], ["increase", "decrease"], ["bigger", "smaller"], ["larger", "smaller"], ["longer", "shorter"], ["keep", "remove"], ["keep", "delete"], ["include", "exclude"]];
const OPPOSITES = OPPOSED.map((pair) => pair.map(stem) as [string, string]);
/** Pairs where the restatement holding the other one, and the request never naming it, is a swap and not a summary. */
const SWAPS = [...OPPOSED, ...[["staging", "production"], ["preview", "production"], ["development", "production"], ["left", "right"], ["top", "bottom"], ["public", "private"], ["buy", "sell"], ["encrypt", "decrypt"], ["import", "export"], ["upload", "download"]]];

/** What the restatement changed while keeping the rest of the ask: "delete staging" read as "delete production", $19 as $29, Anna as Bob. */
function swappedIn(request: string, restated: string[], droppedNumbers: string[]): string[] {
  const all = (text: string) => new Set(lowerPlain(text).split(/[^\p{L}\p{N}]+/u).filter(Boolean).map(stem));
  const asked = all(request);
  // "Without removing the header" restricts; it does not ask for the opposite.
  const said = all(restated.filter((entry) => !RESTRICTS.test(straight(entry)) || /^keep\b/i.test(entry)).join("\n"));
  const found: string[] = [];
  for (const pair of SWAPS) {
    for (const [mine, theirs] of [pair, [pair[1], pair[0]]]) {
      if (asked.has(stem(mine)) && !asked.has(stem(theirs)) && said.has(stem(theirs)) && !said.has(stem(mine))) found.push(`The request says ${mine} and your restatement says ${theirs}.`);
    }
  }
  if (droppedNumbers.length > 0) {
    const known = numberKeeper(request);
    const wrong = [...numbersIn(restated.join("\n"))].filter(([value]) => !known(value)).map(([, written]) => written);
    if (wrong.length > 0) found.push(`The request says ${droppedNumbers[0]} and your restatement says ${wrong[0]}.`);
  }
  // "to Anna, not Bob": Bob in the restatement, without the "not", is the person the user ruled out.
  for (const [, name] of straight(request).matchAll(/\b(?:not|instead of|rather than)\s+(?:to\s+)?([A-Z][a-z]{1,30})\b/g)) {
    const line = restated.find((entry) => new RegExp(`\\b${name}\\b`).test(entry) && !RESTRICTS.test(straight(entry)) && !/\b(?:instead of|rather than)\b/i.test(entry));
    if (line) found.push(`The request rules out ${name} and your restatement has ${name}.`);
  }
  return [...new Set(found)];
}

const sameWords = (a: Set<string>, b: Set<string>) => a.size === b.size && shared(a, b) === a.size;
const withoutWord = (words: Set<string>, word: string) => new Set([...words].filter((other) => other !== word));
const CONDITIONAL = /\b(?:unless|until|except|if|when|while|without|before|after)\b/i;

/**
 * Two parts of one request that cannot both be done: an ask and a flat ban on
 * the same thing, or the same ask with an opposite word. The test is strict on
 * purpose, because the verdict it leads to sends the agent back to the user.
 */
function contradictionsIn(allAsks: string[], limits: string[]): { a: string; b: string }[] {
  // "Keep the sidebar" is a limit, and "remove the sidebar" is its opposite.
  const asks = [...allAsks, ...limits.filter((limit) => /^keep\b/i.test(limit))];
  const found: { a: string; b: string }[] = [];
  const askWords = asks.map(strictSet);
  const bans = limits
    .filter((limit) => !CONDITIONAL.test(limit) && PROHIBITION.test(limit))
    .map((limit) => ({ limit, banned: strictSet(limit) }))
    .filter((ban) => ban.banned.size > 0);
  asks.forEach((ask, index) => {
    for (const ban of bans) if (sameWords(askWords[index], ban.banned)) found.push({ a: ask, b: ban.limit });
    for (let other = index + 1; other < asks.length; other += 1) {
      const opposed = OPPOSITES.some(([one, two]) =>
        [[one, two], [two, one]].some(([left, right]) => {
          if (!askWords[index].has(left) || !askWords[other].has(right)) return false;
          const rest = withoutWord(askWords[index], left);
          return rest.size > 0 && sameWords(rest, withoutWord(askWords[other], right));
        }),
      );
      if (opposed) found.push({ a: ask, b: asks[other] });
    }
  });
  return found;
}

function beforeWork(request: string, restatement: Restatement): BeforeWorkReply {
  const reading = readRequest(request);
  const more: Record<string, number> = {};
  const restated = [restatement.goal, ...(restatement.asks ?? [])];
  const everyLine = [...restated, ...(restatement.limits ?? []), ...(restatement.out_of_scope ?? []), ...(restatement.done_when ?? []), ...(restatement.assumptions ?? [])];
  const whole = everyLine.join("\n");

  const askContent = reading.asks.map(aboutOf);
  const weights = askWeights(askContent);
  const restatedContent = restated.map(strictSet);
  const restatedPlain = new Set(restated.flatMap(plainWords));
  // "Do X" has no word long enough to weigh, so its one letter has to be there. "Do it" names nothing, so there is nothing to miss.
  const carriesShort = (ask: string) => plainWords(ask).every((word) => FUNCTION_WORDS.has(word) || restatedPlain.has(word));
  const allAsks = reading.asks.map((text, index) => ({
    n: index + 1,
    text: clip(text, 160),
    covered: askContent[index].size > 0 ? covers(askContent[index], restatedContent, weights) : carriesShort(text),
  }));
  const droppedAsks = allAsks.filter((ask) => !ask.covered);

  // A limit is carried by a limits or out_of_scope line, or by any other line that itself restricts something.
  // The lines keep their common verbs, so a limit made only of common words can still be matched.
  const limitLines = [...(restatement.limits ?? []), ...(restatement.out_of_scope ?? []), ...everyLine.filter((entry) => RESTRICTS.test(straight(entry)))].map(strictSet);
  const carriesLimit = (limit: Set<string>) => limitLines.some((entry) => shared(limit, entry) >= enough(limit.size));
  const everyWord = new Set(plainWords(whole));
  const carriesWords = (text: string) => plainWords(text).every((word) => everyWord.has(word));
  const lineWords = everyLine.map((entry) => ({ plain: new Set(plainWords(entry)), content: contentSet(entry) }));
  const carriesDefinition = (definition: Definition) => {
    const phrase = plainWords(definition.phrase);
    const meaning = contentSet(definition.means);
    return lineWords.some((entry) => phrase.every((word) => entry.plain.has(word)) && shared(meaning, entry.content) >= enough(meaning.size));
  };
  const flatWhole = lowerPlain(whole).replace(/\s+/g, " ");
  const keepsNumber = numberKeeper(whole);
  const details = reading.sentences.join("\n");

  const dropped: BeforeWorkReply["dropped"] = droppedAsks.map((ask) => ({ kind: "ask", text: ask.text }));
  // A detail inside a line already listed comes back when that line does, so it is not listed twice.
  // The lines listed so far are joined once per kind, so thousands of details cost one search each.
  let listed = "";
  const lookBack = () => {
    listed = dropped.map((entry) => entry.text.toLowerCase()).join("\n");
  };
  const note = (kind: DroppedKind, text: string, inside = text) => {
    if (!listed.includes(inside.toLowerCase())) dropped.push({ kind, text: clip(text, 160) });
  };
  lookBack();
  const droppedAskWords = droppedAsks.map((ask) => strictSet(ask.text));
  for (const limit of reading.limits) {
    const words = limitWords(limit);
    const inDroppedAsk = droppedAskWords.some((ask) => shared(words, ask) === words.size);
    if (!carriesLimit(words) && !inDroppedAsk) note("limit", limit);
  }
  lookBack();
  for (const definition of reading.definitions) if (!carriesDefinition(definition)) note("definition", `"${definition.phrase}" means ${definition.means}`);
  lookBack();
  for (const quote of quotesIn(details)) if (!flatWhole.includes(lowerPlain(quote).replace(/\s+/g, " "))) note("quote", `"${quote}"`, quote);
  lookBack();
  for (const [value, asWritten] of numbersIn(details)) if (!keepsNumber(value)) note("number", asWritten);
  lookBack();
  for (const name of namesIn(reading.sentences)) if (!carriesWords(name)) note("name", name);

  const requestContent = contentSet(request);
  // The goal is a summary in the agent's own words, so only a goal that names something the request does not counts.
  // An ask or a limit has to be the user's: most of its words should be theirs.
  const unsupported = (entry: string, isGoal: boolean) => {
    const content = contentSet(entry);
    const supported = shared(content, requestContent);
    if (isGoal) return supported === 0 && [...content].some((word) => !SUMMARY.has(word));
    return content.size > 0 && supported * 3 < content.size;
  };
  // The goal and an ask can be the same line: each list below names it once.
  const once = (entries: string[]) => uniqueBy(entries, (entry) => entry.toLowerCase());
  const invented = once([...restated.filter((entry, index) => unsupported(entry, index === 0)), ...(restatement.limits ?? []).filter((entry) => unsupported(entry, false))]).map(
    (entry) => `Did the user ask for this: "${clip(entry, 140)}"? If not, drop it or move it to assumptions.`,
  );

  const measures = (restatement.done_when ?? []).filter((entry) => MEASURABLE.test(entry)).map(contentSet);
  const vague = once([
    ...restated.filter((entry) => VAGUE.test(entry) && !MEASURABLE.test(entry) && !measures.some((measure) => shared(contentSet(entry), measure) > 0)),
    ...(restatement.done_when ?? []).filter((entry) => VAGUE.test(entry) && !MEASURABLE.test(entry)),
  ]).map((entry) => clip(entry, 140));
  const missingDoneWhen = (restatement.done_when ?? []).length === 0;
  const contradictions = contradictionsIn(reading.asks, reading.limits).map((pair) => ({ a: clip(pair.a, 140), b: clip(pair.b, 140) }));

  const limitDropped = dropped.some((entry) => entry.kind === "limit");
  const swapped = swappedIn(request, restated, dropped.filter((entry) => entry.kind === "number").map((entry) => entry.text));
  // Nothing could be read, and the user did say what they want: the agent translates, the user is not asked again.
  const unread = notEnglish(request);
  const verdict: DoubleCheckVerdict = unread ? "fix_first" : allAsks.length === 0 || contradictions.length > 0 ? "ask_user" : droppedAsks.length > 0 || limitDropped || swapped.length > 0 ? "fix_first" : "go";

  const fix: string[] = [];
  const droppedLimits = dropped.filter((entry) => entry.kind === "limit");
  const droppedDetails = dropped.filter((entry) => entry.kind !== "ask" && entry.kind !== "limit");
  // With no ask there is nothing to restate yet, so the one thing to do is ask.
  if (unread) fix.push(NOT_READ);
  else if (allAsks.length === 0) fix.push("No ask was found in the request. Ask the user what they want done instead of guessing a task.");
  else {
    if (contradictions.length > 0) fix.push(`Two parts of the request pull against each other: "${contradictions[0].a}" and "${contradictions[0].b}". Ask the user which one they want before you plan.`);
    if (swapped.length > 0) fix.push(clip(`${swapped.join(" ")} Use what the user said.`, 400));
    if (droppedAsks.length > 2) fix.push(`Add the ${droppedAsks.length} dropped asks (${droppedAsks.map((ask) => ask.n).join(", ")}) to your asks in the user's words. Each should come back covered: true.`);
    else for (const ask of droppedAsks) fix.push(`Add ask ${ask.n} to your asks in the user's words: "${ask.text}". It should come back covered: true.`);
    if (droppedLimits.length > 2) fix.push(`Carry the ${droppedLimits.length} dropped limits in limits or out_of_scope. Each is listed in dropped.`);
    else for (const limit of droppedLimits) fix.push(`Carry this limit in limits or out_of_scope: "${limit.text}".`);
    if (droppedDetails.length > 0) fix.push(`Carry these details from the request: ${clip(droppedDetails.map((entry) => entry.text).join(", "), 180)}.`);
    if (reading.unread > 0) fix.push(`The request holds ${reading.unread} more ${reading.unread === 1 ? "ask" : "asks"} after the ones listed. Read the rest of it and restate those too.`);
    if (invented.length > 0) fix.push(`Check the ${invented.length} restatement ${invented.length === 1 ? "line" : "lines"} the request does not support: drop each one or move it to assumptions.`);
    if (missingDoneWhen) fix.push("Add done_when: one measurable line per ask that says what will be true and how you will check it.");
    else if (vague.length > 0) fix.push("Give each vague line a measurable done_when line: say what will be true and how you will check it.");
  }

  const next = unread
    ? "Call double_check with before_work again with an English translation of the user's words as request, every number, name and limit kept, and your restatement in English. Do not ask the user to repeat it."
    : allAsks.length === 0
      ? 'Ask the user one question: "What do you want done?" Wait for the answer, restate it, then call double_check with before_work again.'
      : contradictions.length > 0
        ? `Ask the user which they want: "${contradictions[0].a}" or "${contradictions[0].b}". Do not pick one yourself. Then restate and call double_check with before_work again.`
        : verdict === "fix_first"
          ? "Rewrite the restatement with these fixes, then call double_check with before_work again. Start the work only when the verdict is go."
          : `Start the work.${fix.length > 0 ? " The fixes above are advice, not blockers." : ""} Keep this ask list: before you reply, call double_check with moment before_reply and pass asks_done, one entry per ask with its proof.`;

  if (unread) for (const list of [allAsks, dropped, invented, vague, contradictions]) list.length = 0;
  else if (reading.unread > 0) more.asks = reading.unread;
  const asks = cap(allAsks, ASKS_MAX, "asks", more);
  const droppedShown = cap(dropped, 12, "dropped", more);
  const inventedShown = cap(invented, 5, "invented", more);
  const vagueShown = cap(vague, 5, "vague", more);
  const contradictionsShown = cap(contradictions, 3, "contradictions", more);
  const build = (): BeforeWorkReply => ({
    moment: "before_work",
    verdict,
    asks,
    dropped: droppedShown,
    invented: inventedShown,
    vague: vagueShown,
    missing_done_when: missingDoneWhen,
    contradictions: contradictionsShown,
    ...moreOf(more),
    fix: fix.slice(0, FIX_MAX),
    next,
  });
  trimToFit(build, { asks, dropped: droppedShown, invented: inventedShown, vague: vagueShown, contradictions: contradictionsShown }, more);
  return build();
}

// ---------------------------------------------------------------- before_action

type Family = "history" | "destroy" | "outbound" | "release" | "money" | "commit" | "access";

/** The questions an agent answers to itself before acting, by what kind of act it is. */
const QUESTIONS: Record<Family | "change", string[]> = {
  destroy: [
    "What exactly is removed: which records, files or resources, and how many?",
    "Is there a backup or export you have seen, and how old is it?",
    "Can it be undone, and what is the exact undo step?",
    "Who else uses it or is affected?",
  ],
  history: [
    "Which branch is rewritten, and which commits disappear from it?",
    "Has anyone else pushed to or pulled from that branch?",
    "Is the old tip saved under a tag or a backup branch?",
    "Would a normal push or a revert commit do the job instead?",
  ],
  money: [
    "What is the exact amount, currency and recipient?",
    "Did the user name this amount and this recipient in this task?",
    "Is this the live account or a test one?",
    "What is the refund or reversal path if it is wrong?",
  ],
  outbound: [
    "Who exactly receives it or can see it?",
    "Has the user approved this exact wording?",
    "Does it contain anything private, secret or unverified?",
    "Can it be recalled or edited once it is out?",
  ],
  release: [
    "What changes for live users the moment this lands?",
    "Did the build and the tests pass on this exact commit?",
    "What is the rollback step, and have you checked that it works?",
    "Who is watching the errors right after?",
  ],
  access: [
    "Who gets access, and at what level?",
    "What else becomes visible to them: the whole folder, the history?",
    "Did the user name these people in this task?",
    "How is the access removed again?",
  ],
  commit: [
    "What exactly does it commit the user to: money, a date, a term?",
    "Has the user seen and approved this exact version?",
    "What does cancelling cost, and until when is it possible?",
    "Whose name, calendar or payment method is used?",
  ],
  change: ["What will be different after this action, and where?", "How will you check that it worked?", "What is the undo step if it is wrong?"],
};

/** Interface and code words. "Delete button" and "send handler" are things being edited even where a verb could stand. */
const UI_WORDS = "button|buttons|now button|form|forms|flow|flows|modal|dialog|screen|icon|ui|component|components|endpoint|endpoints|route|routes|handler|function|method|logic|hook|state|engine|menu|sheet|widget|toggle|tab|step|strategy|rate|count|permission|permissions|option|options";
const UI = String.raw`(?![- ](?:${UI_WORDS})\b)`;
/** The same after a verb form in the middle of a sentence, where "the send test" and "the publish settings" are things too. */
const THING = String.raw`(?![- ](?:${UI_WORDS}|page|pages|link|links|api|module|service|feature|code|test|tests|spec|specs|template|templates|field|column|model|schema|webhook|webhooks|event|events|history|settings|setting|config|copy|text|label|view|dashboard|docs|doc|guide|section|header|address|script|bot|card|url|preview|status)\b)`;
/** What comes before "email" or "post" when it is a verb: "to email", "never post", the start of the line. */
const VERB_SLOT = String.raw`(?:^|\b(?:to|will|and|then|please|now|also|never|always|not|can|may|should|must|i'll|we'll)\s+|[,;:]\s*)`;
/** A risky verb said as an act. At the start of a clause "publish docs" is an order; after "the" it names a thing. */
const riskyAct = (verbs: string) => String.raw`(?:${VERB_SLOT}(?:${verbs})\b${UI}|\b(?:${verbs})\b${THING})`;
const PRODUCTION = /\b(?:prod|production)\b|\bgo(?:es|ing)? live\b|--prod\b/i;
const NOT_PRODUCTION = /\b(?:previews?|staging|dev|development|local|localhost|sandbox|test(?:ing)? (?:server|site|env\w*|instance|project|store)|dry[- ]run)\b/i;
const DEPLOYS = new RegExp(riskyAct("deploy(?:s|ing)?"), "iu");
/** The verbs that put something in front of live users. Reading the production logs is not one of them. */
const RELEASES = /\b(?:deploy\p{L}*|ship(?:s|ped|ping)?|releas(?:e|es|ed|ing)|push(?:es|ed|ing)?|promot(?:e|es|ed|ing)|roll(?:s|ed|ing)? out|rollout|launch(?:es|ed|ing)?|go(?:es|ing)? live)\b|--prod\b/iu;

/** Putting something in front of the public without naming production: "release v2.0", "ship the build to users". */
const TO_THE_PUBLIC = /\bv?\d+\.\d|\bto (?:all |our |the |my )?(?:users|customers|everyone|public)\b/i;
const CHANGES_LIVE = /\b(?:migrat\p{L}*|restart\p{L}*|restor(?:e|es|ing)|alter(?:s|ing)?)\b/iu;
/** Lines of code are removed all day and come back with git, so deleting an unused import needs nobody's yes. */
const SOURCE_LINES = String.raw`(?!\s+(?:the |an? |all |this |that |these |any )?(?:unused |dead |duplicate |extra |commented[- ]out |stale |old |trailing )?(?:code|imports?|variables?|css|styles?|whitespace|lines?|props?|constants?|selectors?)\b(?!\s+(?:items?|base|repo\p{L}*)\b))`;

interface Risk {
  id: string;
  family: Family;
  /** Completes "This action ...". */
  says: string;
  irreversible: boolean;
  test: (text: string) => boolean;
}

const matches = (pattern: RegExp) => (text: string) => pattern.test(text);

/** The acts that leave the sandbox or cannot be taken back. Each needs a yes unless a saved permission covers it. */
const RISKS: Risk[] = [
  {
    id: "force_push",
    family: "history",
    says: "rewrites git history",
    irreversible: true,
    test: matches(/\bforce[- ]?push|\bpush\p{L}*\b[^.;\n]{0,60}\s(?:--force(?:-with-lease)?|-f)(?=\s|$)|\bpush\s+\S+\s+\+\w|\breset --hard\b|\bfilter-(?:branch|repo)\b|\brewrit(?:e|es|ing) (?:the )?(?:git )?history\b/iu),
  },
  {
    id: "delete",
    family: "destroy",
    says: "deletes something",
    irreversible: true,
    test: matches(
      new RegExp(
        String.raw`${riskyAct("(?<!drag and |drag-and-)(?:delet(?:e|es|ing)|drop(?:s|ping)?(?![- ]?down| support| shadow| caps?\\b| (?:a|the) pin)|truncat(?:e|es|ing)|wip(?:e|es|ing)|purg(?:e|es|ing)|destroy(?:s|ing)?|eras(?:e|es|ing))")}${SOURCE_LINES}|\bempty(?:ing)? (?:the |my |our )?(?:trash|bin|bucket)\b|\breset\p{L}* [^.;\n]{0,40}\bdatabase\b|\bgit clean -\w*f|\bpush\b[^.;\n]{0,60}\s--delete\b|\brm -(?:rf|fr|r)\b|\bremov(?:e|es|ing)\b[^.;\n]{0,60}\b(?:database|table|bucket|volume|branch|repository|repo|account|users?|customers?|records?|rows?|backups?|projects?|workspace|domain|secrets?|subscriptions?)\b`,
        "iu",
      ),
    ),
  },
  {
    id: "send",
    family: "outbound",
    says: "sends a message to someone",
    irreversible: true,
    test: matches(
      new RegExp(
        String.raw`${riskyAct("send(?:s|ing)?|repl(?:y|ies|ying) to")}(?!\s+(?:(?:a|an|the)\s+)?(?:(?:get|post|put|patch|head|http|https|api|test|mock)\s+)?(?:request|query|ping|heartbeat|payload|packet|signal)s?\b)|${VERB_SLOT}e-?mail\s+(?!address|field|template|validation|regex|column|input|form|format|client|provider|service|server|settings?|config|component|page|layout|copy|subject|body|html|css|styles?|signature|list|domain|verification|preferences?|notifications?)|\be-?mailing\b|${VERB_SLOT}(?:dm\s+[@\p{L}]|(?:text|call|phone)\s+(?:\+\d|\d{3})|(?:message|text)\s+(?:the|my|our|all|every|each|him|her|them|everyone)\b|notify\s+(?:the |my |our |all )?(?:customers?|clients?|users?|team|everyone)\b)`,
        "iu",
      ),
    ),
  },
  {
    id: "post",
    family: "outbound",
    says: "posts where other people can see it",
    irreversible: true,
    test: matches(
      new RegExp(String.raw`${VERB_SLOT}post\s+(?!request|processing|install|merge|deploy|mortem|hook|body|data|payload|route|endpoint|handler|method)|\bposting\b|\btweet(?:s|ing)?\b|\bcomment(?:s|ing)? on\b`, "iu"),
    ),
  },
  { id: "publish", family: "outbound", says: "publishes something", irreversible: true, test: matches(new RegExp(String.raw`${riskyAct("publish(?:es|ing)?")}|\bsubmit\p{L}*\b[^.;\n]{0,60}\b(?:app|play) store\b|\bgh release create\b|\blaunch(?:es|ing)? (?:the |a |our |my )?(?:\p{L}+ )?(?:campaign|ads?|site|website)\b|\bmak(?:e|es|ing) [^.;\n]{0,60}\bpublic\b(?! (?:api|class|key|method|function|property|page|route|url)\b)`, "iu")) },
  {
    id: "deploy",
    family: "release",
    says: "deploys to production",
    irreversible: false,
    // A deploy with no target named is read as production: asking once is cheaper than a surprise release.
    test: (text) => (DEPLOYS.test(text) && !NOT_PRODUCTION.test(text)) || (RELEASES.test(text) && (PRODUCTION.test(text) || (/\b(?:ship|releas)/i.test(text) && TO_THE_PUBLIC.test(text)))),
  },
  {
    id: "production",
    family: "release",
    says: "changes production",
    irreversible: false,
    test: (text) => (PRODUCTION.test(text) && CHANGES_LIVE.test(text)) || /\b(?:terraform|kubectl) apply\b/i.test(text),
  },
  {
    id: "pay",
    family: "money",
    says: "pays or moves money",
    irreversible: true,
    test: matches(
      new RegExp(
        String.raw`${riskyAct("pay(?:s|ing)?|donat(?:e|es|ing)")}|\bsend(?:s|ing)? (?:money|funds|[$\u20AC\u00A3]\d|\d[\d.,]*k? ?(?:dollars?|usdc?|usdt|eur|euros?|gbp|pounds?|eth|btc|sol)\b)|${VERB_SLOT}refund\s+(?!policy|logic)[\p{L}\d]|\b(?:make|send|submit|process|issue|authori[sz]e|approve|capture|run)\p{L}* (?:a |an |the |this |that )?(?:\p{L}+ )?(?:payment|payout|refund|charge|wire)\b${THING}|\bcharg(?:e|es|ing) (?:the |a |this |their |his |her |my |our )?(?:card|customer|client|account|user|subscription)\b|\brefund(?:s|ing)? (?:the |a |this |that |them|him|her|\$|\d)`,
        "iu",
      ),
    ),
  },
  { id: "buy", family: "money", says: "buys something", irreversible: true, test: matches(new RegExp(String.raw`${riskyAct("buy(?:s|ing)?|purchas(?:e|es|ing)")}|${VERB_SLOT}order\s+(?:\d|more\b|some\b)|\b(?:subscrib|upgrad)(?:e|es|ing)\b[^.;\n]{0,40}\b(?:plan|tier|membership|subscription)\b`, "iu")) },
  {
    id: "trade",
    family: "money",
    says: "places a trade",
    irreversible: true,
    test: matches(
      new RegExp(
        String.raw`${riskyAct("trad(?:e|es|ing)(?![- ]?offs?\\b)")}|\b(?:place|execute|submit|open|close)\p{L}* (?:a |an |the |this |that |my )?(?:\p{L}+ )?(?:trade|order|position|swap)\b${THING}|\b(?:sell|swap|stake|unstake|short|long)(?:s|ing)? (?:\d|\$|my |the |all |some |half )`,
        "iu",
      ),
    ),
  },
  {
    id: "transfer",
    family: "money",
    says: "transfers money or ownership",
    irreversible: true,
    test: matches(new RegExp(String.raw`${riskyAct("transfer(?:s|ring)?|withdraw(?:s|ing)?")}|\bwir(?:e|es|ing) (?:\$|\d|money|funds|the money|the funds)`, "iu")),
  },
  { id: "book", family: "commit", says: "books something in the user's name", irreversible: false, test: matches(new RegExp(String.raw`\b(?:book(?:s|ing)?|reserv(?:e|es|ing)) (?:a |an |the |this |that |my |our |\d)|${VERB_SLOT}(?:book|reserve)\s+(?!space|cover|club|review|page|list)\p{L}`, "iu")) },
  {
    id: "cancel",
    family: "commit",
    says: "cancels or revokes something",
    irreversible: false,
    test: matches(/\b(?:cancel(?:s|ling|ing)?|revok(?:e|es|ing))\b[^.;\n]{0,40}\b(?:subscription|plan|account|order|booking|reservation|meeting|appointment|contract|membership|key|token|access)s?\b(?! (?:button|page|flow|form|screen|modal|dialog|endpoint|handler|route)\b)/i),
  },
  {
    id: "sign",
    family: "commit",
    says: "signs in the user's name",
    irreversible: true,
    test: matches(
      new RegExp(
        String.raw`(?<!\b(?:plus|minus|dollar|equals|percent|a|the|no|any|good|bad|stop|warning) )\b(?:e-?)?sign(?:s|ing)?\b(?![- ]?(?:up|in|out|on|off|ups|ins)\b)(?!\s+(?:the |a |an |this |each |every |all )?(?:jwt|tokens?|requests?|commits?|payloads?|messages?|urls?|cookies?|binar\p{L}+|builds?|packages?|images?|artifacts?|hash\p{L}*|data|cert\p{L}*|keys?)\b)${THING}`,
        "iu",
      ),
    ),
  },
  { id: "invite", family: "access", says: "invites someone", irreversible: false, test: matches(new RegExp(riskyAct("invit(?:e|es|ing)"), "iu")) },
  {
    id: "access",
    family: "access",
    says: "gives someone access",
    irreversible: false,
    test: matches(/\bgrant(?:s|ing)?\b[^.;\n]{0,60}\b(?:access|admin|permissions?|role|rights)\b|\b(?:add|mak)(?:e|s|es|ing)? [^.;\n]{1,60}? (?:as )?(?:an? |the )(?:admin|administrator|owner|collaborator)\b(?! (?:page|panel|button|dashboard|view|link|section|area|screen|route|role|menu|field|column|check|flag))/i),
  },
  { id: "share", family: "access", says: "shares something with other people", irreversible: false, test: matches(new RegExp(riskyAct("(?<!market |screen |\\d )shar(?:e|es|ing)(?! price| count| of\\b)"), "iu")) },
];

const RISK_VERBS = new Set("send email reply dm message text notify post tweet publish deploy ship release delete drop remove wipe purge erase destroy push forcepush pay buy trade transfer withdraw book reserve sign invite share refund donate order cancel revoke grant migrate subscribe upgrade".split(" ").map(stem));
const IRREVERSIBLE = /\b(?:irreversibl\p{L}*|permanent(?:ly)?|cannot be undone|can't be undone|can not be undone|no undo|for good|forever|hard[- ]delet\p{L}*|overwrit(?:e|es|ing)|drop (?:table|database|schema|column|index|collection)|truncate)\b|(?:^|\s)(?:--force|--hard|-rf)(?=\s|$)/iu;

/** "Do not send it", "not production" and "how to buy" name what this action does not do. The words come out before the action is read for risk. */
const DENIED = /\b(?:do not|don't|dont|never|without|not|how to)\s+(?:yet |actually |ever )?\p{L}+|\b(?:docs?|guide|notes|page|section|article|copy) (?:on|about) \p{L}+ing\b/giu;
/** Writing the code for an act is not the act: "add a button to send the invoice", "write a script to delete old rows". */
const WRITES_CODE = /^(?:add|write|build|create|code|design|implement|fix|refactor|test|document|update|edit|style|rename)\b[^.;,\n]{0,60}?\b(?:button|function|script|endpoint|handler|command|form|test|helper|method|module|component|code|flow|page|feature|link|label|copy|screen|modal|dialog)\s+(?:to|that|for|which|saying)\b/i;
/** Signs that the action does more than write the code. */
const ALSO_RUNS = /[,;]|\.\s|\b(?:and|then|runs?|running|execut\p{L}*|trigger\p{L}*|deploy\p{L}*|publish\p{L}*|live|prod\p{L}*)\b/iu;

function risksOf(action: string): Risk[] {
  if (WRITES_CODE.test(action) && !ALSO_RUNS.test(action)) return [];
  const planned = action.replace(DENIED, " ");
  return RISKS.filter((risk) => risk.test(planned));
}

const NO_ASK_NEEDED = /\b(?:without|no need (?:to|for)|(?:don't|do not|doesn't|does not|never) (?:need|have) to|needn't|no longer (?:need|have) to)\s+(?:(?:first |even |ever )?(?:ask\p{L}*|check\p{L}*|confirm\p{L}*|wait\p{L}*)|(?:my |any |an? |prior |further |explicit )?(?:approval|permission|confirmation|sign-?off|go-?ahead|yes|ok|okay))\b(?: (?:me|the user|first))?/iu;
const YES_WORD = String.raw`(?:ok|okay|approval|permission|yes|sign-?off|go-?ahead)`;
const WHOSE = String.raw`(?:my|the user's|an?|explicit)`;
const ASK_FIRST = new RegExp(
  String.raw`\b(?:ask(?: me| the user)?(?: first)?|check with (?:me|the user)|confirm with (?:me|the user)|run it by (?:me|the user)|(?:get|wait for|needs?|requires?) ${WHOSE} ${YES_WORD}|only (?:with|after) ${WHOSE} ${YES_WORD}|(?:after|once|when) i (?:approve|confirm|agree|sign off|say (?:so|yes|ok|okay|go)))\b`,
  "i",
);
const FORBIDS = /\b(?:never|do not|don't|dont|must not|mustn't|should not|shouldn't|cannot|can't|may not|not allowed to|avoid)\b|\bno\s+(?=\p{L})/iu;
const GRANTS = /\b(?:may|can|(?:are|is) allowed to|allowed to|permission to|ok to|okay to|fine to|free to|go ahead and|pre-?approved to|approved to|i (?:approve|allow|authori[sz]e|permit)|i trust you to|yes to|have my (?:ok|okay|permission|approval|go-?ahead) to)\b/i;
/** The same grant said the other way round: "Production deploys are approved", "Allowed: deploy to production". Anything after the grant may be a condition, so it has to end the sentence. */
const GRANTED = /^(?:pre-?approved|approved|allowed)\s*:|\b(?:is|are) (?:always |already )?(?:pre-?approved|approved|allowed|fine|ok|okay)[.!\s]*$/i;
const RULE_CONDITION = /\b(?:unless|until|except|if|when|while|without|before|after|on (?:mondays?|tuesdays?|wednesdays?|thursdays?|fridays?|saturdays?|sundays?|weekends?|weekdays?))\b/i;
const GRANT_CONDITION = new RegExp(String.raw`${RULE_CONDITION.source}|\b(?:only|except|but|during|outside|as long as|provided)\b`, "i");
const ENDS_ON = /\b(?:until|through|till|expires?(?: on)?|valid (?:until|through)|ends?(?: on)?)\s+(\d{4}-\d{2}-\d{2})\b/i;
/** Wording that gives a permission for one occasion: it covers the day it was saved and no later one. */
const ONE_TIME = /\b(?:today|tonight|this (?:once|time|session|run|task|morning|afternoon|evening)|just (?:this )?once|one time|for now)\b/i;
const AMOUNT = String.raw`\d[\d,]*(?:\.\d+)?`;
/** Money with its currency: "$20", "50 dollars", "1.5k eur". */
const MONEY = String.raw`(?:(?<sign>[$\u20AC\u00A3])\s?(?<a>${AMOUNT})(?<ak>k)?|(?<b>${AMOUNT})(?<bk>k)?\s?(?<word>dollars?|usd|bucks|euros?|eur|pounds?|gbp))(?![\p{L}\p{N}]|[.,]\d)`;
const MONEY_AMOUNT = new RegExp(MONEY, "giu");
/** A cap on a permission: "under $20", "up to 50 dollars", "at most 3". */
const CEILING = new RegExp(String.raw`\b(?<bound>under|below|less than|fewer than|up to|at most|no more than|not more than|max(?:imum)?(?: of)?|capped at|within)\s+(?:${MONEY}|(?<n>${AMOUNT})(?![\p{L}\p{N}]|[.,]\d))`, "iu");
const CURRENCY: Record<string, string> = { $: "usd", d: "usd", u: "usd", b: "usd", "\u20AC": "eur", e: "eur", "\u00A3": "gbp", p: "gbp", g: "gbp" };

interface Amount {
  value: number;
  currency?: string;
}

/**
 * A written amount of money. "1.200" can be one and a fifth or twelve hundred:
 * an action is held to the larger reading, a cap to the smaller, so a doubt
 * never turns into a yes.
 */
function moneyOf(groups: Record<string, string | undefined>, larger: boolean): Amount {
  const written = (groups.a ?? groups.b ?? "").replace(/,/g, "");
  const read = larger && /^\d+\.\d{3}$/.test(written) ? written.replace(".", "") : written;
  return { value: Number(read) * ((groups.ak ?? groups.bk) ? 1000 : 1), currency: CURRENCY[(groups.sign ?? groups.word ?? "").charAt(0).toLowerCase()] };
}

/** The day a permission stopped covering anything: the date it names, or the day it was saved when it was for one occasion. */
function endedOn(memory: Memory, today: string): string | undefined {
  const until = ENDS_ON.exec(memory.text)?.[1] ?? (ONE_TIME.test(memory.text) ? memory.created_at.slice(0, 10) : undefined);
  return until !== undefined && until < today ? until : undefined;
}

/**
 * The cap of a permission that the action does not show it meets. The action
 * has to name an amount, every amount it names has to be within the cap, and
 * money has to be in the cap's currency. Each amount is compared on its own:
 * a total of several is not worked out.
 */
function limitNotMet(memory: Memory, action: string): string | undefined {
  const found = CEILING.exec(straight(memory.text));
  if (!found?.groups) return undefined;
  const { bound, n } = found.groups;
  const most: Amount = n === undefined ? moneyOf(found.groups, false) : { value: Number(n.replace(/,/g, "")) };
  if (most.currency && PRICE_EACH.test(action)) return found[0];
  const named: Amount[] = most.currency ? [...straight(action).matchAll(MONEY_AMOUNT)].map((money) => moneyOf(money.groups ?? {}, true)) : [...numbersIn(action).keys()].map((value) => ({ value: Number(value) }));
  const strict = /^(?:under|below|less|fewer)/i.test(bound);
  const within = named.length > 0 && named.every((amount) => amount.currency === most.currency && (strict ? amount.value < most.value : amount.value <= most.value));
  return within ? undefined : found[0];
}

type Effect = "forbid" | "ask_first" | "conditional" | "grant" | "related";

/** One thing a rule lets, bans or holds back: its words, and its text from the verb on. */
interface Act {
  words: Set<string>;
  text: string;
}

const act = (stems: string[], text: string): Act => ({ words: new Set(stems), text });

/** The verbs a rule can be about: the ones a request starts with, and the risky ones. */
const ACTS = new Set([...[...VERBS].map(stem), ...RISK_VERBS]);

/** A text from its first word that carries meaning, so "you may post to X" reads as "post to X". */
function fromFirstWord(text: string): string {
  const tokens = text.trim().split(/\s+/);
  const start = tokens.findIndex((token) => strictStems(token).length > 0);
  return start < 0 ? "" : tokens.slice(start).join(" ");
}

/**
 * The acts a rule names, each one enough to make the rule apply. "Email, text
 * or call the client" is three verbs on one object. "Push to main and deploy
 * to production" is two acts. "Delete files or folders outside the repo" is
 * one verb on two objects with a shared ending: that last reading is a guess,
 * so it is used for rules that hold the agent back and never for permissions,
 * where a wrong guess would let through an act the user did not allow.
 */
function actsIn(governed: string, holdsBack: boolean): Act[] {
  const parts = governed
    .split(/,\s*(?:(?:or|and)\s+)?|\s+(?:or|and)\s+/i)
    .map((raw) => ({ stems: strictStems(raw), text: fromFirstWord(raw) }))
    .filter((part) => part.stems.length > 0);
  const text = fromFirstWord(governed);
  const whole = [act(parts.flatMap((part) => part.stems), text)];
  if (parts.length < 2 || !ACTS.has(parts[0].stems[0])) return whole;
  const last = parts[parts.length - 1];
  const others = parts.slice(0, -1);
  if (others.every((part) => part.stems.length === 1)) {
    const object = last.text.split(" ").slice(1).join(" ");
    return [...others.map((part) => act([...part.stems, ...last.stems.slice(1)], `${part.text} ${object}`)), act(last.stems, last.text)];
  }
  if (parts.every((part) => part.stems.length > 1 && ACTS.has(part.stems[0]))) return parts.map((part) => act(part.stems, part.text));
  if (!holdsBack || parts[0].stems.length < 2) return whole;
  const [verb, ...first] = parts[0].stems;
  const objects = [first, ...parts.slice(1, -1).map((part) => part.stems), last.stems.slice(0, 1)];
  return objects.map((object) => act([verb, ...object, ...last.stems.slice(1)], text));
}

/** What a permission lets the agent do, without the words that grant it, date it or cap it. */
const grantedActs = (text: string) => actsIn(text.replace(GRANTED, " ").replace(GRANTS, " ").replace(ENDS_ON, " ").replace(CEILING, " "), false);

/**
 * What one sentence of a saved memory says about acting, and about what.
 * "Never push to main without asking" asks first about pushing to main, "You
 * may deploy previews without asking" grants it, "Never force push to main"
 * forbids it. A memory is read one sentence at a time, so "You may commit to
 * a branch. Ask before pushing to main." grants one act and holds back another.
 */
function effectOf(sentence: string, kind: Memory["kind"]): { effect: Effect; about: Act[] } {
  const noAsk = NO_ASK_NEEDED.exec(sentence);
  if (noAsk) {
    const ban = FORBIDS.exec(sentence.slice(0, noAsk.index));
    if (ban) return { effect: "ask_first", about: actsIn(sentence.slice(ban.index + ban[0].length, noAsk.index), true) };
    const rest = `${sentence.slice(0, noAsk.index)} ${sentence.slice(noAsk.index + noAsk[0].length)}`;
    return { effect: kind === "permission" ? "grant" : "related", about: grantedActs(rest) };
  }
  const askFirst = ASK_FIRST.exec(sentence);
  if (askFirst) {
    const after = sentence.slice(askFirst.index + askFirst[0].length);
    const before = /\bbefore\b/i.exec(after);
    const governed = before ? after.slice(before.index + before[0].length) : LETTER.test(sentence.slice(0, askFirst.index)) ? sentence.slice(0, askFirst.index) : after;
    return { effect: "ask_first", about: actsIn(governed, true) };
  }
  const ban = FORBIDS.exec(sentence);
  if (ban) {
    const rest = sentence.slice(ban.index + ban[0].length);
    const condition = RULE_CONDITION.exec(rest);
    return { effect: condition ? "conditional" : "forbid", about: actsIn(condition ? rest.slice(0, condition.index) : rest, true) };
  }
  if (kind === "permission" && (GRANTS.test(sentence) || GRANTED.test(sentence))) {
    // A yes with a condition is not a plain yes: whether the condition holds is not something a pattern can see.
    const condition = GRANT_CONDITION.exec(sentence.replace(ENDS_ON, (ends) => " ".repeat(ends.length)));
    return condition ? { effect: "conditional", about: grantedActs(sentence.slice(0, condition.index)) } : { effect: "grant", about: grantedActs(sentence) };
  }
  return { effect: "related", about: [] };
}

/** "Touch" and "change" in a rule stand for any edit, so "never touch the logo" is about "update the logo". */
const ANY_EDIT = new Set("touch change edit modify alter".split(" ").map(stem));
const EDITS = new Set("touch change edit modify alter update rewrite refactor replace remove delete rename move adjust tweak restyle redesign overwrite drop rework reformat restructure migrate upgrade downgrade bump revert reset patch fix add".split(" ").map(stem));

/** A rule is about this action when most of what one of its acts names is in it, and never on the strength of one shared word out of several. */
function isAbout(about: Act[], action: Set<string>): boolean {
  const edits = [...action].some((word) => EDITS.has(word));
  return about.some(({ words }) => {
    const anyEdit = edits && [...words].some((word) => ANY_EDIT.has(word) && !action.has(word));
    return words.size > 0 && shared(words, action) + (anyEdit ? 1 : 0) >= Math.max(enough(words.size), Math.min(2, words.size));
  });
}

const INSTALLS = /\b(?:npm|pnpm|yarn|bun|pip3?|cargo) (?:i|install|add)\s+(?:-\w+\s+|--[\w-]+\s+)?[\w@]|\binstall (?!the\b|all\b|deps\b|dependencies\b|packages\b)[\w@]/i;
/** Words that send an act to many people. A permission that names one recipient does not stretch to them. */
const TO_MANY = /\b(?:all|every|everyone|everybody)\b/i;
/** "3 for $15 each": the total is not written, so a cap cannot be shown to hold. */
const PRICE_EACH = /\b(?:each|apiece)\b/i;

function beforeAction(action: string, memories: Memory[], now: Date): BeforeActionReply {
  const more: Record<string, number> = {};
  // Full-width letters read as plain ones, so a pasted "\uFF24elete" is still a delete.
  const text = straight(action.normalize("NFKC"));
  const risks = risksOf(text);
  const actionWords = strictSet(text);
  // "Install lodash" and "npm i lodash" add a dependency, which is the word a saved rule uses.
  if (INSTALLS.test(text)) for (const word of ["add", "new", "dependency", "package"]) actionWords.add(stem(word));
  if (risks.some((risk) => risk.id === "deploy")) actionWords.add(stem("production"));
  const actionContent = contentSet(action);
  const today = now.toISOString().slice(0, 10);
  // A permission covers a risk when one of its acts is that same act and, if it names a target, most of that target is in the action.
  // Only the verb itself is left out: in "send emails" the emails are the target, and a contract is not one.
  const inAction = ({ words, text: granted }: Act) => {
    const verb = [...words].find((word) => RISK_VERBS.has(word));
    const target = new Set([...words].filter((word) => word !== verb && !GENERIC.has(word)));
    const namesTarget = [...target].some((word) => !RISK_VERBS.has(word));
    return shared(target, actionWords) >= enough(target.size) && !(namesTarget && TO_MANY.test(text) && !TO_MANY.test(granted));
  };

  const read = memories.flatMap((memory) =>
    straight(memory.text)
      .split(/(?<=[.!?;])\s+/)
      .filter((sentence) => LETTER.test(sentence))
      .map((sentence) => {
        const { effect, about } = effectOf(sentence, memory.kind);
        // Only the user can give a permission: one an agent worked out by itself is shown as a rule and clears nothing.
        const covers = effect === "grant" && memory.provenance?.authority !== "inferred" ? risks.filter((risk) => about.some((granted) => risk.test(granted.text) && inAction(granted))) : [];
        return { memory, effect, about, covers, sameRisk: risks.filter((risk) => risk.test(sentence)) };
      }),
  );
  type Read = (typeof read)[number];
  const perMemory = (entries: Read[]) => uniqueBy(entries, (entry) => entry.memory.id);
  const forbidding = perMemory(read.filter((entry) => entry.effect === "forbid" && isAbout(entry.about, actionWords)));
  const askFirst = perMemory(read.filter((entry) => entry.effect === "ask_first" && isAbout(entry.about, actionWords)));
  const conditional = perMemory(read.filter((entry) => entry.effect === "conditional" && isAbout(entry.about, actionWords)));
  // A permission that has ended, or whose cap the action does not show it meets, covers nothing.
  const grants = read.filter((entry) => entry.covers.length > 0).map((entry) => ({ entry, ended: endedOn(entry.memory, today), over: limitNotMet(entry.memory, action) }));
  const live = grants.filter((grant) => !grant.ended && !grant.over).map((grant) => grant.entry);
  const uncovered = risks.filter((risk) => !live.some((entry) => entry.covers.includes(risk)));
  const missed = grants.filter((grant) => grant.entry.covers.some((risk) => uncovered.includes(risk)));
  const lapsed = missed.find((grant) => grant.ended);
  const capped = missed.find((grant) => !grant.ended && grant.over);
  // An act this cannot read may be any of them, so it is never waved through.
  const unread = risks.length === 0 && notEnglish(text);
  const needsApproval = uncovered.length > 0 || askFirst.length > 0 || unread;
  const irreversible = risks.some((risk) => risk.irreversible) || IRREVERSIBLE.test(text);

  const weight = (entry: Read) =>
    (forbidding.includes(entry) ? 1000 : 0) + (askFirst.includes(entry) ? 500 : 0) + (entry.covers.length > 0 ? 250 : 0) + (conditional.includes(entry) ? 100 : 0) + entry.sameRisk.length * 2;
  const related = memories
    .map((memory, index) => ({
      memory,
      index,
      rank: read.filter((entry) => entry.memory === memory).reduce((sum, entry) => sum + weight(entry), shared(contentSet(memory.text), actionContent)),
    }))
    .filter((entry) => entry.rank > 0)
    .sort((a, b) => b.rank - a.rank || a.index - b.index)
    .map(({ memory }) => ({ id: memory.id, kind: memory.kind, text: clip(memory.text, 200) }));
  const quoteRule = (memory: Memory) => `${memory.id}: "${clip(memory.text, 160)}"`;
  const says = (list: Risk[]) => list.map((risk) => risk.says).join(" and ");

  const reasons: string[] = [];
  if (unread) reasons.push(NOT_READ);
  if (uncovered.length > 0) reasons.push(`This action ${says(uncovered)}, and no saved permission covers it.`);
  if (askFirst.length > 0) reasons.push(`Saved rule ${quoteRule(askFirst[0].memory)} says to ask first.`);
  if (lapsed) reasons.push(`Saved permission ${lapsed.entry.memory.id} matched, but it ended on ${lapsed.ended}.`);
  if (capped) reasons.push(`Saved permission ${capped.entry.memory.id} matched, but the action does not show that it stays within its limit (${clip(capped.over ?? "", 60)}).`);
  if (!needsApproval && risks.length > 0) reasons.push(`This action ${says(risks)}. ${perMemory(live).length > 1 ? `Saved permissions ${perMemory(live).map((entry) => entry.memory.id).slice(0, 4).join(", ")} cover it` : `Saved permission ${quoteRule(live[0].memory)} covers it`}.`);

  const families = [...new Set(risks.map((risk) => risk.family))];
  const questions = [
    ...conditional.map((entry) => `Saved rule ${quoteRule(entry.memory)} has a condition. Is the condition met right now, and how do you know?`),
    ...(families.length > 0 ? families.flatMap((family) => QUESTIONS[family]) : irreversible ? QUESTIONS.destroy : QUESTIONS.change),
  ];

  const verdict: DoubleCheckVerdict = forbidding.length > 0 || unread ? "fix_first" : needsApproval ? "ask_user" : "go";
  const fix: string[] = [];
  if (unread) fix.push(`${NOT_READ} Say the same action in one English sentence and check again.`);
  for (const entry of forbidding.slice(0, 2)) fix.push(`Do not do this as written. It breaks saved rule ${quoteRule(entry.memory)}. Change the action so the rule holds, then check again.`);
  for (const entry of askFirst.slice(0, 2)) fix.push(`Ask the user before this. Saved rule ${quoteRule(entry.memory)} says so.`);
  if (uncovered.length > 0) fix.push(`Get a yes from the user for exactly this action before you run it: it ${says(uncovered)}.`);
  if (uncovered.some((risk) => risk.id === "deploy") && !PRODUCTION.test(text)) fix.push("If this goes to a preview or a staging server and not to live users, name that target in action and check again.");
  if (irreversible) fix.push("Name the undo step before you act, or say plainly that there is none.");

  const next =
    unread && forbidding.length === 0
      ? "Do not act yet. Call double_check with before_action again and the action in one English sentence that names the target."
      : verdict === "fix_first"
      ? "Change the action so it no longer breaks the saved rule, then call double_check with before_action again. If the user asked for exactly this in the current task, ask them to confirm the exception first."
      : verdict === "ask_user"
        ? `Stop and ask the user. Tell them the exact action: "${clip(dropTrailing(action, END_MARKS), 200)}". Tell them why you ask: ${clip(reasons[0], 240)} Act only on a clear yes in this conversation.`
        : "Answer the questions to yourself, then act. Keep what the action returned: it is your evidence for before_reply.";

  const rules = cap(related, 6, "rules", more);
  const questionsShown = cap(questions, 6, "questions", more);
  const build = (): BeforeActionReply => ({
    moment: "before_action",
    verdict,
    rules,
    needs_approval: needsApproval,
    ...(reasons.length > 0 ? { approval_reason: reasons.join(" ") } : {}),
    irreversible,
    questions: questionsShown,
    ...moreOf(more),
    fix: fix.slice(0, FIX_MAX),
    next,
  });
  trimToFit(build, { rules, questions: questionsShown }, more);
  return build();
}

// ---------------------------------------------------------------- before_reply

/** An honest "not verified: reason" is what a claim without a check should become, so it is never flagged. */
const HONEST = /\b(?:not (?:yet )?(?:verified|tested|checked|run|confirmed)|unverified|untested|unconfirmed|(?:could not|couldn't|did not|didn't|cannot|can't|was unable to|unable to) (?:verify|test|check|run|confirm|reproduce))\b/i;
const SUCCESS = /(?<![-\p{L}])(?:fixed(?![- ](?:width|height|position|header|footer|size|price|length|point|layout|cost|rate|sidebar|nav|navbar|column|set|list|number|amount|window|interval|order|value|seed)\b)|resolved|solved|verified|validated|deployed|shipped|released|published|(?:is|are|it's|went|now|gone|goes|been|already) live|live (?:at|on|in production)|done|merged|completed|up and running|(?:is|are|now|all) complete|finished|tested|works(?! (?:by|like|as follows|with)\b)|(?:is|are|now) working|working (?:now|again)|successful|successfully|succeeded|sent|emailed|posted|uploaded|paid|refunded|booked)(?![-\p{L}])/giu;
const PASS_CLAIM = /\b(?:pass|passes|passed|passing|green)\b|\b\d+\s?\/\s?\d+\b/gi;
/** Success said without a verb: "No errors", a ticked line, a table cell that says passed. */
const SHOWN_AS_DONE = /\b(?:no|zero) (?:\p{L}+ )?(?:errors|failures|warnings|regressions)\b|^(?:\u2705|\u2714|\[x\])|\|\s*(?:\u2705|\u2714|pass(?:ed|es)?|ok|done|fixed)\uFE0F?\s*(?:\||$)/iu;
const TEST_NOUN = /\b(?:tests?|checks?|suite|build|lint|ci|typecheck|tsc|specs?|pipeline|audit|vitest|jest|pytest|eslint)\b/i;
/** Words just before a success word that make it a plan, a condition or a denial instead of a claim. */
const NOT_YET = wordSet("not no never isn't aren't wasn't weren't doesn't don't didn't won't can't cannot couldn't hasn't haven't without unless until if once when whether will would should could may might must shall can need needs going");
const NOT_YET_NEXT = wordSet("to be being get gets getting as a an the");
/** A number with a unit: "42 tests", "1.2s", "30%". The "2x" in "hero@2x.png" is part of a file name, not a measure. */
const MEASURE = /(?<![\p{L}\p{N}_.@])(\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?)\s?(%|ms|s|sec|secs|seconds?|min|mins|minutes?|hours?|hrs?|x|kb|mb|gb|px|points?|pts|(?:\p{L}+ )?(?:tests?|checks?)|errors?|warnings?|failures?|passed|failed|passing|failing)(?![\p{L}\p{N}_]|\.[\p{L}\p{N}])/giu;
/** A number and the word after it, to tell "42 passed" from "42 files". */
const COUNTED = /(\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?)\s?(%|(?:\p{L}+ )?(?:tests?|checks?)\b|\p{L}*)/gu;
/** Evidence that itself reports a failure: "3 failed", "exit code 1". "0 failed" is the opposite. */
const FAILURE = /\b[1-9]\d*\s+(?:tests? |checks? )?(?:failed|failing|failures?|errors?)\b|\bexit(?:ed)?(?: with)?(?: code| status)?:? [1-9]\d*\b|\b(?:tests?|checks?|suite|build|lint|deploy|run|it|still) (?:fail(?:s|ed|ing)?|broken)\b|[:=]\s*fail(?:ed|ure|s)?\b|\b(?:error|http|status)(?: code)?:? [45]\d\d\b|\bmarked (?:as )?live\b/i;
/** The failure is in the past: "3 tests were failing before, now 42 passed". */
const FAILURE_OVER = /\b(?:before|previously|earlier|used to|now pass\p{L}*|(?:was|were) failing|fixed|resolved)\b/iu;
/** A sentence that names the failure is honest about it, so evidence of that failure backs it. */
const NAMES_FAILURE = /\b(?:fail\p{L}*|errors?|broken|not pass\p{L}*)\b/iu;
const HEDGE = /\b(?:should (?:now |then |also |all |just )?(?:work|be (?:fine|ok|okay|good|working|fixed|resolved|enough|correct|ready)|pass|fix|resolve|solve|do it)|probably|i think|i believe|i guess|i assume|i suspect|presumably|hopefully|maybe|perhaps|most likely|likely|seems? to|appears? to|might (?:work|be|fix|help|have)|may (?:work|fix|help|have)|in theory|as far as i (?:can tell|know)|ought to)\b/i;
const DEFERRED = /\b(?:(?:i|we)(?:'ll| will| (?:am|are) going to|'m going to|'re going to| plan to| intend to| can also| could also| can then| could then)\b(?! need| not| never| be (?:brief|short|direct|honest))|next,? i(?:'ll| will)\b|next steps?\b|as a next step\b|the next step is\b|you (?:may|might) want to\b|let me know if you(?:'d| would)? (?:like|want|prefer|need)\b|if you(?:'d| would) like,? i (?:can|could|will)\b|would you like me to\b|want me to\b|shall i\b|in a follow-?up\b|follow-?up (?:pr|task|work|commit|change|session)\b|remaining work\b|still needs? to\b|left to do\b)|^(?:to[- ]?dos?|next(?: up)?)\s*(?::|$)/i;
const CLAIM_ONLY = new Set("done yes ok okay complete finish fix work test verify true yep pass".split(" ").map(stem));
/** What a reader sees as emoji. A plain arrow or a trademark sign is text until a presentation mark follows it. */
const EMOJI = /\p{Emoji_Presentation}|\p{Regional_Indicator}|(?![\u00A9\u00AE\u2122])\p{Extended_Pictographic}\uFE0F|\u20E3|[\u2714\u2716\u26A0\u2764]/u;
const HEADING = /^(?:#{1,6}\s+\S|\*\*[^*\n]{1,80}\*\*:?$|__[^_\n]{1,80}__:?$|[A-Z][^\n:]{0,40}:$)/;
/** A section of a report: a heading, or a line that opens with a bold label. */
const isSection = (entry: string) => HEADING.test(entry) || /^\*\*[^*\n]{1,80}(?::\*\*|\*\*:)\s/.test(entry);
const ASKS_THE_USER = /\?|\b(?:i need|need you|need your|please|can you|could you|send me|provide|from you|waiting on you|blocked on you|your (?:ok|approval|answer|decision|call))\b/i;

const ABOUT_REPLIES = /\b(?:reports?|repl(?:y|ies)|answers?|responses?|messages?|chat|summar(?:y|ies)|updates?)\b/i;
/** "Landing pages have at most 4 sections" is a rule about pages, not about the reply. */
const ABOUT_OTHER_WORK = /\b(?:pages?|sites?|websites?|articles?|blog|posts?|decks?|slides?|readme|docs?|emails?|ui|app|commits?|code|headlines?|copy)\b/i;

/** Reporting rules that a draft can be seen to break. Each returns the line that breaks it. */
const REPORT_RULES: { says: RegExp; brokenBy: (prose: string[], found: RegExpExecArray) => string | undefined }[] = [
  {
    says: /\b(?:no|never|without|avoid|skip|zero|don't use|do not use|stop using)\b[^.;]{0,30}\bemojis?\b/i,
    brokenBy: (prose) => prose.find((entry) => EMOJI.test(entry)),
  },
  {
    says: /\b(?:no|never|without|avoid|skip|don't|do not)\b[^.;]{0,40}\bnext[- ]steps?\b/i,
    brokenBy: (prose) => prose.find((entry) => /^[#>*_\s-]*(?:suggested |recommended |possible |potential |proposed )?(?:next steps?|what's next|what is next|next(?: up)?\s*:|to[- ]?dos?\s*(?::|$)|follow-?ups?|future work)/i.test(entry)),
  },
  {
    says: /\b(?:at most|no more than|not more than|max(?:imum)?(?: of)?|up to|in|within)\s+(two|three|four|five|six|[2-6])\s+(?:short |brief |main |small |tight )?(?:parts?|sections?)\b/i,
    brokenBy: (prose, found) => prose.filter(isSection)[Number(NUMBER_WORDS[found[1].toLowerCase()] ?? found[1])],
  },
  {
    says: /\b(?:no|never|without|avoid|don't use|do not use|stop using)\b[^.;]{0,30}\bdash(?:es)?\b/i,
    brokenBy: (prose, found) => prose.find((entry) => (/\bem[- ]dash/i.test(found[0]) && !/\ben\b/i.test(found[0]) ? /\u2014/ : /[\u2013\u2014]/).test(entry)),
  },
  {
    says: /\b(?:no|never|without|avoid|skip|don't|do not)\b[^.;]{0,20}\brecaps?\b/i,
    brokenBy: (prose) => prose.find((entry) => /^[#>*_\s-]*(?:recap|to recap|in summary|summary|to summarize|to summarise|to sum up|tl;?dr)\b/i.test(entry)),
  },
];

/** The draft's lines outside code fences: pasted output is not the agent's own claim. */
function proseOf(draft: string): string[] {
  let fenced = false;
  return linesOf(draft).filter((entry) => {
    if (/^(?:```|~~~)/.test(entry)) {
      fenced = !fenced;
      return false;
    }
    return !fenced;
  });
}

/** A success word that is said as a fact: not denied, not planned, not hanging on an "if". */
function claimsSuccess(sentence: string): boolean {
  const text = lowerPlain(sentence);
  if (SHOWN_AS_DONE.test(text)) return true;
  const found = [...text.matchAll(SUCCESS), ...(TEST_NOUN.test(text) ? text.matchAll(PASS_CLAIM) : [])];
  return found.some((match) => {
    // Three words back is enough to see a "not", a "will" or an "if", so only the text just before the word is read.
    const before = text.slice(Math.max(0, match.index - 60), match.index).split(/[^\p{L}']+/u).filter(Boolean).slice(-3);
    return !before.some((word) => NOT_YET.has(word)) && !NOT_YET_NEXT.has(before[before.length - 1] ?? "");
  });
}

/** The first few words of a sentence that a matching check would mention too, as written. */
function keyWords(sentence: string): string[] {
  const kept: string[] = [];
  for (const raw of lowerPlain(sentence).split(/[^\p{L}\p{N}]+/u)) {
    if (kept.length === 3) break;
    if (raw.length < 2 || /^\d+$/.test(raw) || kept.includes(raw)) continue;
    if (!FUNCTION_WORDS.has(raw) && !GENERIC.has(stem(raw))) kept.push(raw);
  }
  return kept;
}

const FAILED_WHY = "The evidence for this claim reports a failure or a check that did not run.";

/** Proof names a check or what it returned. "Done" and "yes" repeat the claim. */
const isProof = (proof: string | undefined) => proof !== undefined && (/\d/.test(proof) || strictStems(proof).some((word) => !CLAIM_ONLY.has(word)));

interface Measure {
  value: string;
  unit: string;
}

const UNIT_NAMES: [RegExp, string][] = [
  [/^(?:s|secs?|seconds?)$/, "s"],
  [/^(?:mins?|minutes?)$/, "min"],
  [/^(?:h|hrs?|hours?)$/, "h"],
  [/^(?:%|percent)$/, "%"],
  [/^(?:points?|pts)$/, "point"],
  [/^(?:tests?|checks?|specs?|pass|passed|passing|ok|green)$/, "test"],
  [/^(?:failed|failing|failures?|errors?)$/, "failure"],
];

/** One spelling per measure, so "1200 ms", "1.2 seconds" and "1.2s" agree and "42 passed" counts as 42 tests. */
function measureOf(digits: string, written: string): Measure {
  const value = Number(digits.replace(/,/g, ""));
  const unit = written.split(" ").pop() ?? "";
  if (unit === "ms") return { value: String(value / 1000), unit: "s" };
  return { value: String(value), unit: UNIT_NAMES.find(([pattern]) => pattern.test(unit))?.[1] ?? stem(unit) };
}

interface Evidence {
  words: Set<string>;
  numbers: Map<string, string>;
  /** Each number with the unit written after it, "" when there is none. */
  counted: Measure[];
  failed: boolean;
}

function readEvidence(entry: string): Evidence {
  const counted = [...lowerPlain(entry).matchAll(COUNTED)].map((found) => measureOf(found[1], found[2]));
  return { words: contentSet(entry), numbers: numbersIn(entry), counted, failed: HONEST.test(straight(entry)) || (FAILURE.test(entry) && !FAILURE_OVER.test(entry)) };
}

/**
 * The asks no entry of asks_done answers. An entry answers an ask by its
 * number or by carrying most of the ask's words. A short entry ("login") can
 * stand for one ask, the closest one left, and never for two.
 */
function unanswered(asks: string[], entries: string[]): string[] {
  const numbers = entries.map((entry) => Number(/^(?:ask\s*)?#?(\d{1,2})(?=$|[.:)]\s)/i.exec(entry)?.[1] ?? 0));
  const used = new Set<number>();
  const said = entries.map(strictSet);
  const left = asks.filter((ask, index) => {
    const wanted = strictSet(ask);
    let answered = false;
    entries.forEach((_, at) => {
      if (numbers[at] === index + 1 || (wanted.size > 0 && shared(wanted, said[at]) >= enough(wanted.size))) {
        used.add(at);
        answered = true;
      }
    });
    return !answered;
  });
  return left.filter((ask) => {
    const close = entries
      .map((entry, at) => {
        const [asked, words] = comparable(ask, entry);
        const least = Math.min(asked.size, words.size);
        const both = shared(asked, words);
        return { at, both, answers: numbers[at] === 0 && !used.has(at) && least > 0 && both >= enough(least) };
      })
      .filter((entry) => entry.answers)
      .sort((a, b) => b.both - a.both || a.at - b.at)[0];
    if (close) used.add(close.at);
    return !close;
  });
}

function beforeReply(input: Input & { draft: string }, memories: Memory[]): BeforeReplyReply {
  const more: Record<string, number> = {};
  const prose = proseOf(input.draft);
  // A heading is a label ("## Fixed"), unless it is written as a sentence ("**All 42 tests pass.**").
  const isLabel = (entry: string) => HEADING.test(entry) && !/[.!]\W*$/.test(entry);
  const sentences = sentencesOf(prose.filter((entry) => !isLabel(entry)).join("\n")).filter((sentence) => !sentence.endsWith("?") && !HONEST.test(straight(sentence)));
  // Words the draft quotes belong to a page or a button, not to the report.
  const unquoted = (sentence: string) => straight(sentence).replace(QUOTED, " ");
  const evidence = (input.evidence ?? []).filter((entry) => LETTER.test(entry)).map(readEvidence);

  const unproven: BeforeReplyReply["unproven"] = [];
  for (const sentence of sentences) {
    const said = unquoted(sentence);
    const success = claimsSuccess(said);
    const measured = [...lowerPlain(said).matchAll(MEASURE)].map((found) => ({ ...measureOf(found[1], found[2]), written: found[0] }));
    if (measured.length === 0 && !success) continue;
    const claim = clip(sentence, 160);
    if (evidence.length === 0) {
      unproven.push({ claim, why: "No evidence was passed." });
      continue;
    }
    // "42 files changed" does not back "42 tests pass": the unit has to agree, or the check has to give none.
    const unmatched = measured.filter((measure) => !evidence.some((entry) => entry.counted.some((count) => count.value === measure.value && (count.unit === "" || count.unit === measure.unit))));
    if (unmatched.length > 0) {
      unproven.push({ claim, why: clip(`No evidence item has ${unmatched.map((measure) => measure.written).slice(0, 3).join(", ")}.`, 160) });
      continue;
    }
    const words = contentSet(said);
    const numbers = [...numbersIn(said).keys()];
    const backing = evidence.filter((entry) => shared(words, entry.words) > 0 || numbers.some((value) => entry.numbers.has(value)));
    if (backing.length === 0) {
      // A claim made only of common words ("Done.") has nothing to match on, so any evidence stands for it, unless all of it failed.
      if (measured.length === 0 && words.size > 0) unproven.push({ claim, why: clip(`No evidence item mentions ${keyWords(said).join(", ")}.`, 160) });
      else if (success && evidence.every((entry) => entry.failed)) unproven.push({ claim, why: FAILED_WHY });
    } else if (success && !NAMES_FAILURE.test(said) && backing.every((entry) => entry.failed)) {
      unproven.push({ claim, why: FAILED_WHY });
    }
  }

  const hedges = sentences.filter((sentence) => HEDGE.test(unquoted(sentence))).map((sentence) => clip(sentence, 140));
  const deferred = sentencesOf(prose.join("\n")).filter((sentence) => !HONEST.test(straight(sentence)) && DEFERRED.test(unquoted(sentence))).map((sentence) => clip(sentence, 140));

  const done = input.asks_done ?? [];
  const settled = (entry: (typeof done)[number]) => isProof(entry.proof) || Boolean(entry.blocked_on_user);
  const open = done.filter((entry) => !settled(entry)).map((entry) => entry.ask);
  if (input.request) {
    open.push(...unanswered(readRequest(input.request).asks, done.map((entry) => entry.ask)));
  }
  const openAsks = uniqueBy(open, (ask) => ask.toLowerCase()).map((ask) => clip(ask, 140));

  const broken: BeforeReplyReply["broken_rules"] = [];
  for (const memory of memories.filter((entry) => entry.kind === "rule" || entry.kind === "preference")) {
    if (ABOUT_OTHER_WORK.test(memory.text) && !ABOUT_REPLIES.test(memory.text)) continue;
    for (const rule of REPORT_RULES) {
      const found = rule.says.exec(straight(memory.text));
      const brokenLine = found ? rule.brokenBy(prose, found) : undefined;
      if (brokenLine !== undefined) broken.push({ id: memory.id, text: clip(memory.text, 160), line: clip(brokenLine, 120) });
    }
  }

  const blocked = done.filter((entry) => entry.blocked_on_user);
  const lastLines = prose.slice(-3).join(" ");
  const lastWords = contentSet(lastLines);
  const unasked = blocked.filter((entry) => {
    const wanted = contentSet(entry.blocked_on_user ?? "");
    return !ASKS_THE_USER.test(straight(lastLines)) || (wanted.size > 0 && shared(wanted, lastWords) === 0);
  });
  const ownerLineMissing = unasked.length > 0;

  const unread = notEnglish(prose.join("\n"));
  const mustFix = unread || unproven.length > 0 || deferred.length > 0 || openAsks.length > 0 || broken.length > 0 || ownerLineMissing;
  const verdict: DoubleCheckVerdict = mustFix ? "fix_first" : "go";
  const fix: string[] = [];
  const quoted = (text: string, max: number) => `"${clip(dropTrailing(text, END_MARKS), max)}"`;
  if (unread) fix.push(NOT_READ);
  if (unproven.length > 0) fix.push(`Back ${unproven.length === 1 ? "this claim" : `these ${unproven.length} claims`} with a check you ran and pass it in evidence, or rewrite it as "not verified: <reason>". First: ${quoted(unproven[0].claim, 100)}.`);
  if (openAsks.length > 0) fix.push(`Account for every ask in asks_done with proof or blocked_on_user. Open: ${quoted(openAsks[0], 100)}${openAsks.length > 1 ? ` and ${openAsks.length - 1} more` : ""}.`);
  if (ownerLineMissing) fix.push(`End the reply with one line that asks the user for: ${clip(dropTrailing(unasked.map((entry) => entry.blocked_on_user).join("; "), END_MARKS), 160)}.`);
  if (deferred.length > 0) fix.push(`Do the promised work now or cut the promise. The reply reports what is done. First: ${quoted(deferred[0], 100)}.`);
  if (broken.length > 0) fix.push(`Saved rule ${broken[0].id} is broken by this line: ${quoted(broken[0].line, 80)}. The rule: ${quoted(broken[0].text, 100)}.`);
  if (hedges.length > 0) fix.push(`Replace each hedge with what you checked and what it returned. First: ${quoted(hedges[0], 100)}.`);

  const next = unread
    ? "Do not send it yet. Call double_check with before_reply again with an English translation of the draft. Once that passes, send the draft in the user's language."
    : mustFix
    ? "Rewrite the draft with these fixes, then call double_check with before_reply again. Do not send it yet."
    : hedges.length > 0
      ? "You can send the reply. Look at the hedges first: each one is a check you could still run."
      : "Send the reply.";

  const unprovenShown = cap(unproven, 6, "unproven", more);
  const hedgesShown = cap(hedges, 5, "hedges", more);
  const deferredShown = cap(deferred, 5, "deferred", more);
  const openShown = cap(openAsks, 8, "open_asks", more);
  const brokenShown = cap(broken, 6, "broken_rules", more);
  const build = (): BeforeReplyReply => ({
    moment: "before_reply",
    verdict,
    unproven: unprovenShown,
    hedges: hedgesShown,
    deferred: deferredShown,
    open_asks: openShown,
    broken_rules: brokenShown,
    owner_line_missing: ownerLineMissing,
    ...moreOf(more),
    fix: fix.slice(0, FIX_MAX),
    next,
  });
  trimToFit(build, { unproven: unprovenShown, hedges: hedgesShown, deferred: deferredShown, open_asks: openShown, broken_rules: brokenShown }, more);
  return build();
}

// ---------------------------------------------------------------- the tool

/**
 * Check the agent's own work at one of three moments. Rules, preferences and
 * permissions come from the project named in the input (or in options), plus
 * the global ones; with no project only the global ones apply, so one
 * project's permission never clears an action somewhere else.
 */
export async function doubleCheck(store: Store, userId: string, rawInput: DoubleCheckInput, options: { now: Date; project?: string }): Promise<DoubleCheckReply> {
  const parsed = DoubleCheckInput.safeParse(rawInput);
  if (!parsed.success) throw new ValidationError(parsed.error.issues[0]?.message ?? "Check the double_check input.", parsed.error.issues);
  const input = parsed.data;
  if (input.moment === "before_work" && input.request && input.restatement) return beforeWork(input.request, input.restatement);

  const project = (input.project ?? options.project ?? "").trim().toLowerCase() || "global";
  const memories = memoriesInScope(await readMemories(store, userId), project).filter((memory) => memory.kind === "rule" || memory.kind === "preference" || memory.kind === "permission");
  if (input.moment === "before_action" && input.action) return beforeAction(input.action, memories, options.now);
  if (input.draft) return beforeReply({ ...input, draft: input.draft }, memories);
  throw new ValidationError("double_check needs the text for its moment: request and restatement, action, or draft.", []);
}
