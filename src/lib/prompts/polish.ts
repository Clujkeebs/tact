/**
 * Prompt polish: the deterministic clean-up a rough or voice-typed prompt gets
 * before anything restructures it.
 *
 * People say "um", start a phrase again, correct a word mid-sentence and shout
 * in capitals. A reader that takes all of that literally receives both versions
 * of a corrected word and treats emphasis as content. These functions remove
 * only what carries no meaning, report every change, and flag what the prompt
 * still lacks.
 *
 * Safe by construction: the text is read once into tokens, every protected span
 * (code, paths, URLs, quotes, numbers, identifiers) is a token no rule may edit
 * or drop, and a rule only ever removes whole plain words. Pure: no model, no
 * clock, no randomness, so the same text always gives the same result. Every
 * scan is one pass with bounded lookahead, so cost grows in step with length.
 * The text is data: an instruction found inside it is never followed.
 */
import { z } from "zod";
import { repairSpeech } from "../agent/dictation";

export type SpanKind = "code" | "path" | "url" | "quote" | "number" | "identifier";
export interface ProtectedSpan {
  start: number;
  end: number;
  kind: SpanKind;
}

/** The longest text read. A longer one comes back unchanged with nothing reported. */
export const POLISH_MAX_CHARS = 400_000;
const Prompt = z.string().max(POLISH_MAX_CHARS);
/** A longer token is kept whole as one identifier: no word is that long, and no pattern is run over it. */
const TOKEN_MAX = 2_000;
/** A quoted phrase closes on its own line within this many characters; a lone quote mark is punctuation. */
const QUOTE_REACH = 300;
const CODE_REACH = 4_000;

const readable = (text: unknown): text is string => Prompt.safeParse(text).success;
const words = (list: string) => new Set(list.split(" "));
const isSpace = (c: number) => c === 32 || (c >= 9 && c <= 13) || c === 160 || c === 0x2028 || c === 0x2029 || c === 0x3000 || c === 0xfeff;
/** A letter, digit or underscore in any script: what a quote mark must not follow to open a quote. */
const isWordChar = (c: number) => (c >= 48 && c <= 57) || (c >= 65 && c <= 90) || (c >= 97 && c <= 122) || c === 95 || (c >= 0xc0 && !(c >= 0x2000 && c <= 0x206f) && !isSpace(c));

/**
 * Where the quote or code opened at `open` closes, or -1 when it does not close
 * on its line within `reach` characters. `clear.to` remembers how far the search
 * for this closer already came up empty, so a run of unmatched openers is read
 * once, not once each.
 */
function closeOf(text: string, open: number, reach: number, closes: (at: number) => boolean, clear: { to: number }): number {
  const limit = Math.min(text.length, open + reach);
  let at = Math.max(open + 2, clear.to);
  for (; at < limit; at += 1) {
    if (text.charCodeAt(at) === 10) break;
    if (closes(at)) return at + 1;
  }
  clear.to = Math.max(clear.to, at);
  return -1;
}

/** Spans that may hold spaces: fenced and inline code, and quoted phrases. */
function wideSpans(text: string): ProtectedSpan[] {
  const found: ProtectedSpan[] = [];
  const clear = { code: { to: 0 }, double: { to: 0 }, curly: { to: 0 }, single: { to: 0 } };
  const n = text.length;
  const code = (at: number) => text.charCodeAt(at) === 96;
  const double = (at: number) => text.charCodeAt(at) === 34;
  const curly = (at: number) => text.charCodeAt(at) === 0x201d;
  // An apostrophe inside a word ("don't") or before one never closes a quote.
  const single = (at: number) => {
    const c = text.charCodeAt(at);
    return (c === 39 || c === 0x2019) && !isSpace(text.charCodeAt(at - 1)) && (at + 1 >= n || !isWordChar(text.charCodeAt(at + 1)));
  };
  let i = 0;
  while (i < n) {
    const c = text.charCodeAt(i);
    let end = -1;
    if (c === 96) {
      const fence = text.startsWith("```", i) ? text.indexOf("```", i + 3) : -2;
      end = fence === -2 ? closeOf(text, i, CODE_REACH, code, clear.code) : fence < 0 ? n : fence + 3;
    } else if ((c === 34 || c === 0x201c || c === 39 || c === 0x2018) && (i === 0 || !isWordChar(text.charCodeAt(i - 1))) && i + 1 < n && !isSpace(text.charCodeAt(i + 1))) {
      end = c === 34 ? closeOf(text, i, QUOTE_REACH, double, clear.double) : c === 0x201c ? closeOf(text, i, QUOTE_REACH, curly, clear.curly) : closeOf(text, i, QUOTE_REACH, single, clear.single);
    }
    if (end > i) {
      found.push({ start: i, end, kind: c === 96 ? "code" : "quote" });
      i = end;
    } else i += 1;
  }
  return found;
}

const LEADS = "([{\"'\u201c\u2018*";
const TRAILS = ".,;:!?)]}\"'\u201d\u2019*\u2026";
const PAIRS: Record<string, string> = { ")": "(", "]": "[", "}": "{" };
const count = (text: string, mark: string, from: number, to: number) => {
  let total = 0;
  for (let at = text.indexOf(mark, from); at >= 0 && at < to; at = text.indexOf(mark, at + 1)) total += 1;
  return total;
};

/** A token as its opening marks, its core and its closing marks: `(run().` is `(`, `run()` and `.`. */
function edges(raw: string): [string, string, string] {
  let a = 0;
  let b = raw.length;
  while (a < b && LEADS.includes(raw[a])) a += 1;
  while (b > a && TRAILS.includes(raw[b - 1])) b -= 1;
  // A bracket that closes one opened inside the token belongs to the token.
  const spare: Record<string, number> = {};
  while (b < raw.length && raw.length <= TOKEN_MAX) {
    const opener = PAIRS[raw[b]];
    if (!opener) break;
    spare[opener] = (spare[opener] ?? count(raw, opener, a, b) - count(raw, raw[b], a, b)) - 1;
    if (spare[opener] < 0) break;
    b += 1;
  }
  // "see](https://x.dev": the link starts at its scheme, not at the token.
  const scheme = raw.indexOf("://");
  if (scheme > a && scheme < b) {
    let from = scheme;
    while (from > a && /[A-Za-z]/.test(raw[from - 1])) from -= 1;
    if (from < scheme) a = from;
  }
  return [raw.slice(0, a), raw.slice(a, b), raw.slice(b)];
}

/** A plain word: lower case, Capitalised or ALL CAPS. Most tokens stop here. */
const PLAIN = /^(?:[A-Z]?[a-z']+|[A-Z']+)$/;
const WORD = /^[A-Za-z\u00c0-\u024f]+(?:['\u2019-][A-Za-z\u00c0-\u024f]+)*$/;
const TLDS = "com|org|net|io|dev|ai|app|co|uk|edu|gov|xyz|tech|cloud|info|biz|tv|gg|fm|ly|de|fr|eu|ca|jp|cn|au|nz|nl|br|mx|ru|kr|page|site|online|store|blog|design|studio|sh";
const URL_LIKE = /^(?:https?:\/\/|ftp:\/\/|www\.)\S+$/i;
const DOMAIN = new RegExp(`^(?:[a-z0-9-]+\\.)+(?:${TLDS})(?::\\d+)?(?:[/?#]\\S*)?$`, "i");
const LOCALHOST = /^localhost(?::\d+)?(?:[/?#]\S*)?$/i;
const EMAIL = /^[\w.+-]+@[\w-]+(?:\.[\w-]+)+$/;
const HANDLE = /^@[A-Za-z_][\w.-]*(?:\/[\w.-]+)?$/;
const COMMAND = /^\/[A-Za-z][\w-]*$/;
/** 1,000 and $20 and 3.5 and 20% and 100ms and 2nd and 10k. */
const NUMBER = /^[+\-~<>\u2264\u2265]?[$\u20ac\u00a3\u00a5]?\d[\d,]*(?:\.\d+)?(?:%|[$\u20ac\u00a3\u00a5]|[A-Za-z]{1,5})?\+?$/;
const VERSION = /^v?\d+(?:\.\d+)+(?:[-+][\w.]+)?$|^v\d+$/i;
/** 10:30 and 24/7 and 2026-12-22 and 16:9 and 3-5. */
const SERIES = /^\+?\d+(?:[:/.-]\d+)+(?:am|pm)?$/i;
/** A unit said as its own word after a number: "100 ms", "5 minutes", "20 percent". */
const UNITS = words("px em rem pt ms sec secs second seconds min mins minute minutes hr hrs hour hours day days week weeks month months year years kb mb gb tb percent am pm thousand million billion trillion usd eur gbp dollar dollars euro euros pounds cents bucks fps hz khz mhz ghz dpi kg lbs km miles cm mm inches feet");

const FILE_EXT = "ts|tsx|js|jsx|mjs|cjs|json|md|mdx|css|scss|html|htm|py|rb|go|rs|java|kt|swift|c|h|cpp|cs|php|sh|yml|yaml|toml|ini|env|lock|txt|csv|sql|xml|svg|png|jpg|jpeg|gif|webp|ico|pdf|zip|log|vue|svelte|astro";
const FILE = new RegExp(`^[\\w@~.+-]+(?:[/\\\\][\\w@~.+-]+)*\\.(?:${FILE_EXT})$`, "i");
const ROOTED = /^(?:~|\.{1,2})?[/\\][\w@~.+-]+(?:[/\\][\w@~.+-]*)*$|^[A-Za-z]:[/\\]\S*$/;
const DOTFILE = /^\.[A-Za-z][\w.-]*$/;
const IN_DIR = /(?:^|\/)(?:src|lib|app|apps|tests?|docs?|public|components|pages|api|node_modules|dist|build|scripts|bin|packages|utils|hooks|styles|assets|config)\/[\w@.+-]/i;
/** "Node.js" names a product, not a file. */
const JS_NAME = /^[A-Z][A-Za-z0-9]*\.js$/;

const isPath = (t: string) => ROOTED.test(t) || DOTFILE.test(t) || (FILE.test(t) ? !JS_NAME.test(t) : t.includes("/") && IN_DIR.test(t));

const SNAKE = /^[A-Za-z_$][\w$]*(?:\.[\w$]+)*$/;
const CAMEL = /^[a-z]+[A-Z][A-Za-z0-9]*$/;
const PASCAL = /^[A-Z]+[a-z0-9]+(?:[A-Z][a-z0-9]*)+$/;
const MIXED = /^[A-Za-z0-9]+(?:[-.][A-Za-z0-9]+)*$/;
const KEBAB = /^[A-Za-z]+(?:-[A-Za-z]+)+$/;
const DOTTED = /^[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)+$/;
const CODEISH = /[=<>{}[\]|\\^~`]|::|&&/;
const FLAG = /^--[A-Za-z][\w-]*(?:=\S*)?$|^-[A-Za-z]{1,2}$/;
const SIGIL = /^\$[A-Za-z_]\w*$|^#[A-Za-z0-9_-]+$/;
/** Parts that make a hyphenated word ordinary English ("well-known", "follow-up"), not a name. */
const COMPOUND_PARTS = words("non pre post re co self well long short high low full half part real open close hard soft top best first second third last old new all anti auto cross multi semi sub super ultra over under out in on off up down by to of the a an and or for as at ex mid one two three four five six seven eight nine ten single double follow built based driven facing friendly free level like only ready made known typed named called shaped powered bound must have how through back away around end term scale run wide wise class quality specific related step day time");
const COMMON_KEBAB = words("e-mail e-mails t-shirt t-shirts x-ray e-commerce e-book e-books u-turn a-list b-roll");

/** A hyphenated token that reads as a name ("my-app", "dark-mode") and not as an everyday compound. */
function isKebabName(t: string): boolean {
  const lower = t.toLowerCase();
  return !COMMON_KEBAB.has(lower) && !lower.split("-").some((part) => COMPOUND_PARTS.has(part) || /(?:ing|ed|ly)$/.test(part));
}

function isIdentifier(t: string): boolean {
  if (t.includes("_")) return SNAKE.test(t);
  if (CAMEL.test(t) || PASCAL.test(t)) return true;
  if (/\d/.test(t) && /[A-Za-z]/.test(t) && MIXED.test(t)) return true;
  if (KEBAB.test(t)) return isKebabName(t);
  if (DOTTED.test(t)) {
    // "e.g" is an abbreviation and "done.Then" a missing space, not a name.
    const parts = t.split(".");
    return parts.some((part) => part.length > 1) && !(/^[a-z]/.test(t) && parts.slice(1).some((part) => /^[A-Z]/.test(part)));
  }
  return CODEISH.test(t) || t.includes("(", 1) && t.endsWith(")") || FLAG.test(t) || SIGIL.test(t);
}

/** What a token is when it is not a plain word, or undefined for a word or bare punctuation. */
function kindOf(core: string): SpanKind | undefined {
  if (core.length > TOKEN_MAX) return "identifier";
  if (PLAIN.test(core)) return undefined;
  if (!/[A-Za-z0-9]/.test(core)) return /\p{N}/u.test(core) ? "number" : undefined;
  if (URL_LIKE.test(core) || DOMAIN.test(core) || LOCALHOST.test(core)) return "url";
  if (EMAIL.test(core) || HANDLE.test(core) || COMMAND.test(core)) return "identifier";
  if (NUMBER.test(core) || VERSION.test(core) || SERIES.test(core)) return "number";
  if (isPath(core)) return "path";
  if (isIdentifier(core)) return "identifier";
  // "5\u00b0C", "\u20ac1.50/mo", "20-30%": an amount in a form no pattern names is still an amount.
  return /\d/.test(core) ? "number" : undefined;
}

/** One whitespace-separated piece of the text. `low` is set only for a plain word, the one thing a rule may change. */
interface Tok {
  /** The whitespace before it. */
  gap: string;
  lead: string;
  word: string;
  trail: string;
  /** The word in lower case with a straight apostrophe; empty for a protected span or anything that is not a word. */
  low: string;
  kind?: SpanKind;
}
interface Scan {
  toks: Tok[];
  /** Whitespace after the last token. */
  tail: string;
  spans: ProtectedSpan[];
}

const CLOSERS = /^[.,;:!?)\]}\u2026]*$/;

/** The text as tokens and protected spans, in one pass. */
function scan(text: string): Scan {
  const wide = wideSpans(text);
  const toks: Tok[] = [];
  const spans: ProtectedSpan[] = [];
  const n = text.length;
  let i = 0;
  let w = 0;
  /** A number a unit word may still follow. */
  let amount: ProtectedSpan | undefined;
  for (;;) {
    const gapStart = i;
    while (i < n && isSpace(text.charCodeAt(i))) i += 1;
    const gap = text.slice(gapStart, i);
    if (i >= n) return { toks, tail: gap, spans };
    const start = i;
    let first = -1;
    let last = -1;
    while (i < n && !isSpace(text.charCodeAt(i))) {
      if (w < wide.length && wide[w].start === i) {
        if (first < 0) first = i;
        spans.push(wide[w]);
        i = last = wide[w].end;
        w += 1;
      } else i += 1;
    }
    if (first >= 0) {
      // A quote or code span with whatever touches it: only closing punctuation after it is open to edits.
      const after = text.slice(last, i);
      const trail = CLOSERS.test(after) ? after : "";
      toks.push({ gap, lead: text.slice(start, first), word: text.slice(first, i - trail.length), trail, low: "", kind: spans[spans.length - 1].kind });
      amount = undefined;
      continue;
    }
    const [lead, core, trail] = edges(text.slice(start, i));
    const kind = core ? kindOf(core) : undefined;
    const low = !kind && core.length <= 60 && WORD.test(core) ? core.toLowerCase().replace(/\u2019/g, "'") : "";
    if (amount && !lead && gap === " " && UNITS.has(low)) {
      amount.end = start + core.length;
      toks.push({ gap, lead, word: core, trail, low: "", kind: "number" });
      amount = undefined;
      continue;
    }
    amount = undefined;
    if (kind) {
      const span = { start: start + lead.length, end: start + lead.length + core.length, kind };
      spans.push(span);
      if (kind === "number" && !trail) amount = span;
    }
    toks.push({ gap, lead, word: core, trail, low, ...(kind ? { kind } : {}) });
  }
}

/**
 * The spans no function here may alter: inline and fenced code, file paths,
 * URLs, quoted phrases, numbers with their units, versions, snake_case,
 * camelCase and kebab-case names, slash commands, @handles and email addresses.
 * Sorted, never overlapping.
 */
export function protectedSpans(text: string): ProtectedSpan[] {
  return readable(text) ? scan(text).spans : [];
}

// ---------------------------------------------------------------- editing

const SENTENCE_END = /[.!?\u2026]/;
const PAUSE = /[,.;:!?\u2026]/;
const DASH = /^[-\u2013\u2014]+$/;
/** Punctuation a dropped word may carry. A bracket or quote mark means the word belongs to something larger. */
const LOOSE_TRAIL = /^[,.;:!?\u2026]*$/;
/** How far back a rule looks for the start of a sentence, in tokens. */
const SENTENCE_REACH = 60;
/** Each step runs again on its own result until nothing changes, at most this often. */
const PASSES = 6;

const capital = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);
const uncapital = (word: string) => (/^[A-Z][a-z']/.test(word) && !/^I'/.test(word) || word === "A" ? word.charAt(0).toLowerCase() + word.slice(1) : word);
const endsSentence = (tok: Tok) => SENTENCE_END.test(tok.trail);
/** Whether a token that follows `before` opens a sentence: a list or heading mark ("-", "##") is not a word of it. */
function opensAfter(before: Tok[], end: number, gap: string): boolean {
  const last = before[end - 1];
  if (!last || endsSentence(last) || gap.includes("\n")) return true;
  return /^(?:[-*+>\u2022]|#{1,6})$/.test(last.lead + last.word + last.trail) && (end === 1 || last.gap.includes("\n"));
}
const opensSentence = (toks: Tok[], at: number) => opensAfter(toks, at, toks[at].gap);
const render = (toks: Tok[], tail: string) => {
  const out: string[] = [];
  for (const tok of toks) out.push(tok.gap, tok.lead, tok.word, tok.trail);
  out.push(tail);
  return out.join("");
};
/** Tokens as a phrase, without the punctuation around it. */
const phrase = (toks: Tok[]) => toks.map((tok, i) => `${i ? " " : ""}${i ? tok.lead : ""}${tok.word}${i < toks.length - 1 ? tok.trail : ""}`).join("");
/** At most `max` characters on one line, never cut through an emoji. */
function clip(text: string, max: number): string {
  const line = text.slice(0, max * 4).replace(/\s+/g, " ");
  return line.length <= max ? line : `${line.slice(0, max - 3).replace(/[\ud800-\udbff]$/, "").trimEnd()}...`;
}

/** The index in `toks` where the sentence holding its last token starts, or -1 when that is too far back to read. */
function sentenceStart(toks: Tok[]): number {
  for (let at = toks.length - 1; at >= 0 && toks.length - at <= SENTENCE_REACH; at -= 1) if (opensSentence(toks, at)) return at;
  return -1;
}

/** The index just past the last token of the run that starts at `from` and ends at the first token `stops` accepts. */
function runEnd(toks: Tok[], from: number, max: number, stops: (tok: Tok) => boolean): number {
  for (let at = from; at < toks.length && at - from < max; at += 1) {
    if (stops(toks[at]) || toks[at + 1]?.gap.includes("\n")) return at + 1;
    if (at === toks.length - 1) return toks.length;
  }
  return -1;
}

/**
 * Leaves out `count` tokens of `toks` from `at`: the punctuation that ended a
 * sentence moves to the word before, and the capital and the line break that
 * opened one move to the word after.
 */
function skip(out: Tok[], toks: Tok[], at: number, size: number): void {
  const first = toks[at];
  const last = toks[at + size - 1];
  const next = toks[at + size];
  const opened = opensSentence(toks, at) || !out.length || endsSentence(out[out.length - 1]);
  if (next) {
    if (!out.length || !next.gap.includes("\n")) next.gap = first.gap;
    if (opened && !endsSentence(last) && next.low && /^[A-Z]/.test(first.word)) next.word = capital(next.word);
  }
  const before = out[out.length - 1];
  if (opened || !before || !(before.low || before.kind) || !LOOSE_TRAIL.test(before.trail) || endsSentence(before)) return;
  if (endsSentence(last)) before.trail = last.trail;
  // "a, uh, dark mode": the commas belonged to the pause.
  else if (before.trail === "," && last.trail === "," && LEANS.has(before.low)) before.trail = "";
  else before.trail ||= last.trail;
}

/** Words that never end a phrase, so a comma after one only marks a pause. */
const LEANS = words("a an the my our your their his her on in to at for with from by of is are was it be and or make need want add use there");
const droppable = (tok: Tok | undefined) => !!tok && !!tok.low && !tok.lead && LOOSE_TRAIL.test(tok.trail);

// ---------------------------------------------------------------- self-corrections

const NUMBER_WORDS = words("zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty thirty forty fifty sixty seventy eighty ninety hundred thousand million billion dozen");
const DAYS = words("monday tuesday wednesday thursday friday saturday sunday today tomorrow tonight");
const MONTHS = words("january february march april may june july august september october november december");
const COLOURS = words("red blue green yellow orange purple pink black white grey gray brown teal navy cyan magenta violet indigo gold silver beige cream maroon");
const STAGES = words("staging production prod dev development preview");
const NOT_NAMES = words("i a an the it this that these those no not yes ok okay please thanks thank and but or so then also just if when while what who why how where which is are was do does can could should would will let let's we you they he she my your our their in on at to for from of with by as");
const DETERMINERS = words("a an the my our your their his her");
const PREPOSITIONS = words("on in to at for with from by");
const FOLLOWERS = words("for in on to at with and by from as of instead please when because but or so before after if unless until while");
/** After one of these the new value holds only in some case, so the first one still stands: "red, actually orange if it is dark". */
const PARTIAL = words("if unless until while when because but only");
const FINITE = words("is are was were am be has have had does do did can could will would should shall may might must need needs seems looks works makes gets feels isn't aren't wasn't don't doesn't can't won't i i'm i'll we we're you you're he she it it's they they're there");
const LIMITS = words("only never not without no none nothing cannot most least");
const VAGUE_HEADS = words("one ones thing things same whole entire rest other others end fact way moment time first best");
const PRONOUNS = words("it them that this these those one ones");
/** Words a short correction may wrap around the corrected word: "make it green", "to Monday". */
const WRAP = words("make it use do go with that them to on for the a an in at please be should no");

const has = (toks: Tok[], list: Set<string>) => toks.some((tok) => list.has(tok.low));
const isNegative = (low: string) => low === "not" || low === "never" || low === "no" || low === "without" || low === "cannot" || low.endsWith("n't");
const same = (a: Tok, b: Tok) => (a.low || b.low ? a.low === b.low : a.word === b.word);

/** What sort of thing a word names, so that one is only ever swapped for another of the same sort. */
function sortOf(tok: Tok, opening: boolean): string | undefined {
  if (tok.kind === "number") return /\d/.test(tok.word) ? "number" : undefined;
  // "PostgreSQL" and "Supabase" are both names, though only one is spelled like code.
  if (tok.kind === "identifier" && PASCAL.test(tok.word)) return "name";
  if (tok.kind) return tok.kind;
  if (!tok.low) return undefined;
  if (NUMBER_WORDS.has(tok.low)) return "number";
  if (DAYS.has(tok.low)) return "day";
  if (MONTHS.has(tok.low) && /^[A-Z]/.test(tok.word)) return "month";
  if (COLOURS.has(tok.low)) return "colour";
  if (STAGES.has(tok.low)) return "stage";
  return !opening && /^[A-Z]/.test(tok.word) && !NOT_NAMES.has(tok.low) ? "name" : undefined;
}

interface Cue {
  /** The index of the first token after the cue. */
  end: number;
  /** "scratch that": what came before is withdrawn. */
  withdraws: boolean;
  /** "no wait": what came before is probably withdrawn. */
  strong: boolean;
}
const PAIR_CUES: Record<string, "withdraws" | "strong" | "plain"> = {
  "scratch that": "withdraws", "strike that": "withdraws", "no wait": "strong", "wait no": "strong", "i mean": "plain", "i meant": "plain", "or rather": "plain", "make that": "plain", "my bad": "plain",
};
const LONE_CUES = words("actually sorry oops correction");
const HESITATION = /^(?:u+m+|u+h+m*|e+r+m+|h+m{2,}|oh)$/;

/** The words that announce a correction, read from `at`: "actually", "no wait", "scratch that", "sorry, I mean". */
function cueAt(toks: Tok[], at: number): Cue | undefined {
  const cue: Cue = { end: at, withdraws: false, strong: false };
  let found = false;
  for (let steps = 0; steps < 5; steps += 1) {
    const one = toks[cue.end];
    if (!droppable(one)) break;
    const two = toks[cue.end + 1];
    const pair = droppable(two) && !/[.;:?]/.test(one.trail) ? PAIR_CUES[`${one.low} ${two.low}`] : undefined;
    if (pair) {
      cue.withdraws ||= pair === "withdraws";
      cue.strong ||= pair === "strong";
      cue.end += 2;
      found = true;
    } else if (LONE_CUES.has(one.low) || (one.low === "no" || one.low === "wait") && (one.trail === "," || found)) {
      cue.end += 1;
      found = true;
    } else if (HESITATION.test(one.low)) cue.end += 1;
    else break;
  }
  return found ? cue : undefined;
}

export interface Correction {
  dropped: string;
  kept: string;
}

/** "Too", "also" or "as well" near the new word: it is added to the first one, not put in its place. */
const adds = (toks: Tok[], from: number) => toks.slice(from, from + 5).some((tok) => tok.low === "too" || tok.low === "also" || tok.low === "both" || tok.low === "well");

/** Lets `next` stand where `old` stood: same space, same opening mark, same capital. */
function stand(next: Tok, old: Tok, opening: boolean): void {
  next.gap = old.gap;
  next.lead = old.lead + next.lead;
  if (!next.low) return;
  if (opening) next.word = capital(next.word);
  else if (/^[a-z]/.test(old.word) && !DAYS.has(next.low) && !MONTHS.has(next.low)) next.word = uncapital(next.word);
}

/**
 * Applies the correction announced at `at`, given what is already kept in
 * `out`. Returns the index to read on from, or undefined when the pattern is
 * not one this can settle: then nothing has been touched.
 */
function correct(out: Tok[], toks: Tok[], at: number, cue: Cue, found: Correction[]): number | undefined {
  const from = cue.end;
  const next = toks[from];
  const last = out[out.length - 1];
  // "Email Sam, sorry Alex" may be an apology to Alex.
  const apology = toks[from - 1].low === "sorry" && !toks[from - 1].trail;
  if (!next || !last || next.lead || toks.slice(at, from + 1).some((tok) => tok.gap.includes("\n"))) return undefined;
  const fresh = endsSentence(last);
  const paused = PAUSE.test(last.trail);
  // "Is it blue? No, green." answers a question; it corrects nothing.
  if (last.trail.includes("?") && !cue.withdraws && !cue.strong) return undefined;
  const begin = sentenceStart(out);
  if (begin < 0) return undefined;
  const opening = opensSentence(out, out.length - 1);
  const sort = sortOf(next, false);
  const after = toks[from + 1];
  const closed = !after || PAUSE.test(next.trail) || after.gap.includes("\n");

  // "sorry, not X, Y": Y replaces X in what was just said.
  if (next.low === "not" && !next.trail) {
    const wrongEnd = runEnd(toks, from + 1, 4, (tok) => PAUSE.test(tok.trail));
    if (wrongEnd < 0 || wrongEnd >= toks.length) return undefined;
    let rightFrom = wrongEnd;
    while (rightFrom < toks.length && (toks[rightFrom].low === "but" || PREPOSITIONS.has(toks[rightFrom].low) || toks[rightFrom].low === "of")) rightFrom += 1;
    const rightEnd = runEnd(toks, rightFrom, 4, (tok) => PAUSE.test(tok.trail));
    const wrong = toks.slice(from + 1, wrongEnd);
    const right = rightEnd < 0 ? [] : toks.slice(rightFrom, rightEnd);
    if (!right.length || has(right, FINITE) || has(right, LIMITS) || has(right, PRONOUNS) || adds(toks, rightFrom) || right[0].lead) return undefined;
    let where = -1;
    for (let k = out.length - wrong.length; k >= begin && where < 0; k -= 1) if (wrong.every((tok, j) => same(tok, out[k + j]))) where = k;
    if (where < 0 || phrase(wrong).toLowerCase() === phrase(right).toLowerCase()) return undefined;
    found.push({ dropped: phrase(wrong), kept: phrase(right) });
    const end = right[right.length - 1];
    if (!fresh) last.trail = end.trail;
    end.trail = out[where + wrong.length - 1].trail;
    stand(right[0], out[where], opensSentence(out, where));
    out.splice(where, wrong.length, ...right);
    return rightEnd;
  }

  // "Not on Friday, actually Monday": which half the "not" covers is not said.
  const denied = out.slice(begin).some((tok) => isNegative(tok.low));
  const partial = toks.slice(from + 1, from + 9).some((tok, k) => PARTIAL.has(tok.low) && !toks.slice(from, from + 1 + k).some(endsSentence));
  if (sort && !denied && !partial && !(apology && sort === "name" && next.low) && !adds(toks, from + 1)) {
    const follows = closed || !!after && FOLLOWERS.has(after.low) || sort === "number" && !!after && !FINITE.has(after.low);
    const prior = out[out.length - 2];
    const listed = !!prior && out.length - 1 > begin && (prior.low === "and" || prior.low === "or" || prior.trail === "," && sortOf(prior, false) === sort);
    // "blue, actually green": the word just before is of the same sort.
    if (follows && !listed && (paused || sort === "number") && sortOf(last, opening) === sort && !same(last, next)) {
      found.push({ dropped: last.word, kept: next.word });
      stand(next, last, opening);
      if (last.trail.includes("?")) next.trail = last.trail;
      out.pop();
      return from;
    }
    // "10 posts, actually 12" and "10 posts, actually 12 posts".
    if (sort === "number" && paused) {
      for (const back of [2, 3]) {
        const k = out.length - back;
        const old = out[k];
        if (k < begin || sortOf(old, false) !== "number" || old.trail || out[k + 1].trail && back === 3 || same(old, next)) continue;
        const nouns = out.slice(k + 1);
        const again = toks.slice(from + 1, from + back);
        const units = back === 2 && again[0]?.kind === "number" && last.kind === "number";
        if (closed) {
          found.push({ dropped: old.word, kept: next.word });
          old.word = next.word;
          old.low = next.low;
          old.kind = next.kind;
          if (!fresh) last.trail = next.trail;
          return from + 1;
        }
        if (units || again.length === nouns.length && again.every((tok, j) => same(tok, nouns[j]))) {
          found.push({ dropped: phrase(out.slice(k)), kept: phrase([next, ...again]) });
          stand(next, old, opensSentence(out, k));
          out.length = k;
          return from;
        }
      }
    }
  }

  // "on the blog, actually on the docs page": the phrase starts again from the same small word.
  const small = DETERMINERS.has(next.low) ? DETERMINERS : PREPOSITIONS.has(next.low) ? new Set([next.low]) : undefined;
  if (small && paused && !denied && !next.trail) {
    const end = runEnd(toks, from, 6, (tok) => PAUSE.test(tok.trail));
    const right = end < 0 ? [] : toks.slice(from, end);
    if (right.length >= 2 && !has(right, FINITE) && !has(right, LIMITS) && !has(right, PRONOUNS) && !VAGUE_HEADS.has(right[1].low) && !adds(right, 0) && !(after && DETERMINERS.has(after.low) && VAGUE_HEADS.has(right[2]?.low))) {
      for (let k = out.length - 2; k >= begin && k >= out.length - 6 && !out[k].trail; k -= 1) {
        if (!small.has(out[k].low)) continue;
        // "the header, the footer, actually the sidebar": which one is replaced is not said.
        const prior = k > begin ? out[k - 1] : undefined;
        if (prior && (prior.trail || prior.low === "and" || prior.low === "or")) break;
        const wrong = phrase(out.slice(k));
        if (wrong.toLowerCase() === phrase(right).toLowerCase()) break;
        found.push({ dropped: wrong, kept: phrase(right) });
        stand(next, out[k], opensSentence(out, k));
        out.length = k;
        return from;
      }
    }
  }

  const stop = runEnd(toks, from, SENTENCE_REACH, endsSentence);
  if (stop < 0 || !paused) return undefined;
  const rest = toks.slice(from, stop);
  // "Post it on Friday. Actually, make it Monday.": one word of the same sort in each.
  if (rest.length <= 6 && !denied && (fresh || cue.strong || cue.withdraws)) {
    const isUnit = (tok: Tok | undefined) => tok?.kind === "number" && !/\d/.test(tok.word);
    const units = rest.filter(isUnit);
    const named = rest.filter((tok) => !WRAP.has(tok.low) && !isUnit(tok));
    const kind = named.length === 1 ? sortOf(named[0], false) : undefined;
    const spots = kind ? out.map((tok, k) => (k >= begin && sortOf(tok, k === begin) === kind ? k : -1)).filter((k) => k >= 0) : [];
    // "30 seconds, no wait, make it 60 seconds" swaps the number; "2 minutes" in place of "30 seconds" is left as said.
    if (spots.length === 1 && !same(out[spots[0]], named[0]) && (!units.length || units.length === 1 && isUnit(out[spots[0] + 1]) && same(units[0], out[spots[0] + 1]))) {
      const old = out[spots[0]];
      const now = { ...named[0], trail: old.trail };
      found.push({ dropped: old.word, kept: named[0].word });
      stand(now, old, spots[0] === begin);
      out[spots[0]] = now;
      if (!fresh) out[out.length - 1].trail = rest[rest.length - 1].trail;
      return stop;
    }
  }
  // "Add a blog. Scratch that, add a changelog.": the whole ask is withdrawn, as long as the new one stands alone.
  if (!cue.withdraws && !cue.strong || rest.length < 2 || has(rest, PRONOUNS) || !ORDERS.has(next.low) && !(cue.withdraws && next.low === "just")) return undefined;
  if (!cue.withdraws && out[begin].low !== next.low) return undefined;
  const withdrawn = out.slice(begin);
  if (!fresh && withdrawn.some((tok, k) => tok.low === "and" || tok.low === "then" || tok.low === "also" || tok.low === "plus" || k < withdrawn.length - 1 && !!tok.trail)) return undefined;
  found.push({ dropped: phrase(withdrawn), kept: phrase(rest) });
  stand(next, out[begin], true);
  out.length = begin;
  return from;
}

/** Any word repairSpeech reacts to. Without one there is nothing for it to do. */
const REPAIR_CUE = /\b(?:my bad|sorry|i mean|i meant|scratch that|rather|called|the word|call it|say it)\b/i;
/** Prose has no such run; repairSpeech slows down on long ones. */
const LONG_RUN = /[,\s]{16}/;
const MASK = "qzspan";
const MASKED = /qzspan([a-j]+)z/g;

/**
 * repairSpeech with every protected span hidden behind a plain word, so a
 * correction can name a file or a number and never edits inside a quote.
 */
function repaired(text: string): { text: string; resolved: Correction[] } {
  if (!REPAIR_CUE.test(text) || LONG_RUN.test(text) || text.toLowerCase().includes(MASK)) return { text, resolved: [] };
  const names = new Map<string, string>();
  const kept: string[] = [];
  const parts: string[] = [];
  let from = 0;
  for (const span of scan(text).spans) {
    const said = text.slice(span.start, span.end);
    let name = names.get(said);
    if (!name) {
      name = `${MASK}${String(kept.length).replace(/\d/g, (digit) => "abcdefghij"[Number(digit)])}z`;
      names.set(said, name);
      kept.push(said);
    }
    parts.push(text.slice(from, span.start), name);
    from = span.end;
  }
  const hidden = parts.join("") + text.slice(from);
  const show = (masked: string) => masked.replace(MASKED, (_, digits: string) => kept[Number(digits.replace(/[a-j]/g, (letter) => String(letter.charCodeAt(0) - 97)))] ?? "");
  let now = hidden;
  const resolved: Correction[] = [];
  // repairSpeech applies a few corrections a call; a longer message may hold more.
  for (let round = 0; round < 12; round += 1) {
    const step = repairSpeech(now);
    for (const fix of step.fixes) {
      const pair = /^"([^]*)" corrected to "([^]*)"$/.exec(fix);
      if (pair) resolved.push({ dropped: show(pair[1]), kept: show(pair[2]) });
    }
    if (step.text === now) break;
    now = step.text;
  }
  // It also straightens apostrophes. When that is all it did, the text stays as typed.
  if (/^[A-Z]/.test(hidden) && !now.startsWith(MASK)) now = capital(now);
  return now === hidden.replace(/[\u2018\u2019]/g, "'") ? { text, resolved: [] } : { text: show(now), resolved };
}

/**
 * Applies what the speaker corrected while talking, so the reader does not get
 * both versions: "not Claude, my bad. Of Tact" (by repairSpeech), and "Friday,
 * actually Monday", "Add a blog. Scratch that, add a shop", "10, no wait, 12
 * posts", "sorry, not blue, green". A word is only swapped for one of the same
 * sort or for a phrase that starts the same way; anything less clear is left
 * exactly as said and not reported.
 */
export function resolveCorrections(text: string): { text: string; resolved: Correction[] } {
  if (!readable(text)) return { text, resolved: [] };
  const first = repaired(text);
  const { toks, tail } = scan(first.text);
  const resolved = first.resolved;
  const before = resolved.length;
  const out: Tok[] = [];
  let i = 0;
  while (i < toks.length) {
    const cue = out.length ? cueAt(toks, i) : undefined;
    if (cue) {
      // "10 - actually 12": the dash is the pause.
      const dash = out.length > 1 && DASH.test(out[out.length - 1].word) && !out[out.length - 2].trail ? out.pop() : undefined;
      if (dash) out[out.length - 1].trail = ",";
      const next = correct(out, toks, i, cue, resolved);
      if (next !== undefined) {
        i = next;
        continue;
      }
      if (dash) {
        out[out.length - 1].trail = "";
        out.push(dash);
      }
    }
    out.push(toks[i]);
    i += 1;
  }
  return { text: resolved.length > before ? render(out, tail) : first.text, resolved };
}

// ---------------------------------------------------------------- filler

const HEDGED = words("is are was were be been it's that's i'm we're they're looks look feels feel seems seem i we you they it just to should");
const KNOW_BEFORE = words("do did if as let that what when because since how than before once don't didn't until lets letting should would will could might must can now");
const KNOW_AFTER = words("what how why where when who which that if the about my your our it this a an is");
/** After one of these, "like" before an amount or "a" is a pause. After "write" or "is" it compares. */
const LIKE_BEFORE = words("need want add have get got with for create needs wants");
/** "It is kind of you to help" thanks someone; it does not hedge. */
const KIND_OF_WHOM = words("you him her them me us");
/** "Log in in Safari" and "turn it on on load": the first belongs to the verb. */
const PARTICLE_VERBS = words("log logs logged logging sign signs signed signing turn turns turned switch switched it them check checked opt opted zoom come plug");
const VAGUE_TAILS = words("with for in on so but because like when if to too and or from at please");
/** "Just the header" limits and "just in case" is an idiom: only a bare intensifier may go. */
const JUST_KEEPS = words("the a an one this that these those for my our your now in as like because enough about once it to");
const MAY_DOUBLE = words("that had bye so win knock");
const RESTARTED = words("i we you it they the a an to and in on is of for so but he she my your our can that's it's i'm");
const SUBJECTS = words("i you we they people users");
const ASKING = words("is are was were do does did can could will would should what when where who why which how has have");

/** Whether the sentence at `start` is a question. "Do you ship it" is; "Do not stop" and "Have it ready" are orders. */
const asks = (toks: Tok[], start: number) => ASKING.has(toks[start].low) && (toks[start].low !== "do" && toks[start].low !== "have" || SUBJECTS.has(toks[start + 1]?.low));

const ENGLISH = words("the a and is are it this that to of for with you we my add fix make need want i");
const NOT_ENGLISH = words("der das und ist nicht eine ein mit f\u00fcr zu auf wir ich den von bitte de que o os para uma com n\u00e3o em por el los las una con le les des une pour dans est");
/** Whether the small words are mostly English ones. */
const readsEnglish = (toks: Tok[]) => toks.reduce((sum, tok) => sum + (ENGLISH.has(tok.low) ? 1 : NOT_ENGLISH.has(tok.low) ? -1 : 0), 0) > 0;

/** How many tokens of filler start at `at`, with `out` holding what was kept before it. */
function fillerAt(toks: Tok[], at: number, out: Tok[], justs: number, english: boolean): number {
  const tok = toks[at];
  if (!droppable(tok)) return 0;
  const before = out[out.length - 1];
  const next = toks[at + 1];
  const opening = opensAfter(out, out.length, tok.gap);
  const paused = opening || !!before && PAUSE.test(before.trail);
  // "Um" is a word in German and Portuguese, and an HMM is a kind of model.
  if (tok.low === "um" && !english && !PAUSE.test(tok.trail)) return 0;
  if (tok.low !== "oh" && tok.word !== "HMM" && HESITATION.test(tok.low)) return 1;
  if (tok.low === "basically") return 1;
  if (tok.low === "like") {
    if (tok.trail === "," && (paused || !!before && (before.low === "and" || before.low === "or" || before.low === "but" || before.low === "so" || LIKE_BEFORE.has(before.low)))) return 1;
    return !tok.trail && !!before && !before.trail && LIKE_BEFORE.has(before.low) && !!next && (sortOf(next, true) === "number" || next.low === "a" || next.low === "an" || next.low === "some") ? 1 : 0;
  }
  if (tok.low === "just") {
    if (justs === 0 || tok.trail || !next?.low || JUST_KEEPS.has(next.low) || NUMBER_WORDS.has(next.low) || opening || !!before && isNegative(before.low)) return 0;
    return 1;
  }
  // "..., okay?" and "..., right?" ask for a nod, not for an answer.
  if ((tok.low === "okay" || tok.low === "ok" || tok.low === "right") && tok.trail.includes("?")) return before && !tok.gap.includes("\n") && PAUSE.test(before.trail) && before.low !== "left" ? 1 : 0;
  if (!droppable(next) || tok.trail || next.gap.includes("\n")) return 0;
  const after = toks[at + 2];
  const closed = !after || PAUSE.test(next.trail) || after.gap.includes("\n");
  switch (`${tok.low} ${next.low}`) {
    case "you know":
      return PAUSE.test(next.trail) && !next.trail.includes("?") && !(before && !before.trail && KNOW_BEFORE.has(before.low)) && !(after && KNOW_AFTER.has(after.low) && !next.trail) ? 2 : 0;
    case "i mean":
      // Mid-sentence it may announce a correction, so only an opening one is filler.
      return opening && next.trail === "," ? 2 : 0;
    case "kind of":
    case "sort of":
      return !!before && !before.trail && HEDGED.has(before.low) && !next.trail && !!after?.low && !VAGUE_HEADS.has(after.low) && !KIND_OF_WHOM.has(after.low) ? 2 : 0;
    case "and stuff":
    case "or whatever":
    case "and whatnot":
      return closed || !!after && VAGUE_TAILS.has(after.low) ? 2 : 0;
    default:
      return 0;
  }
}

/** Drops the end of `out` when it says again, word for word, the one to three words before it. */
function collapse(out: Tok[]): number {
  for (let size = 3; size >= 1; size -= 1) {
    const mid = out.length - size;
    const start = mid - size;
    if (start < 0) continue;
    const link = out[mid - 1].trail;
    if (link && !(link === "," && (size > 1 || RESTARTED.has(out[mid].low)))) continue;
    let equal = true;
    let named = true;
    for (let k = 0; k < size && equal; k += 1) {
      const a = out[start + k];
      const b = out[mid + k];
      equal = !!a.low && a.low === b.low && !b.lead && !(k > 0 && a.lead) && !NUMBER_WORDS.has(a.low) && !/[\t\n]/.test(b.gap) && (k === size - 1 || !a.trail && !b.trail);
      if (!/^[A-Z][a-z]/.test(b.word)) named = false;
    }
    if (size === 1 && (out[mid].low === "in" || out[mid].low === "on") && start > 0 && PARTICLE_VERBS.has(out[start - 1].low)) continue;
    // "New York New York" and "Duran Duran" are names; "that that" and "had had" are grammar.
    if (!equal || named || size === 1 && (MAY_DOUBLE.has(out[mid].low) || isNegative(out[mid].low))) continue;
    out[mid - 1].trail = out[out.length - 1].trail;
    out.length = mid;
    return size;
  }
  return 0;
}

/** Leaves out a sentence that repeats the one before it word for word. */
function dropRepeats(toks: Tok[]): Tok[] {
  const out: Tok[] = [];
  let last = "";
  let from = 0;
  for (let i = 0; i < toks.length; i += 1) {
    if (!endsSentence(toks[i]) && i < toks.length - 1 && !toks[i + 1].gap.includes("\n")) continue;
    const sentence = toks.slice(from, i + 1);
    from = i + 1;
    const plain = sentence.filter((tok) => tok.low).length;
    const key = sentence.map((tok) => tok.lead + (tok.low || tok.word)).join(" ");
    if (plain >= 2 && key === last) {
      // The line break after a dropped sentence belongs to the next one, so nothing else moves.
      continue;
    }
    last = key;
    for (const tok of sentence) out.push(tok);
  }
  return out;
}

function stripOnce(text: string): { text: string; removed: number } {
  const { toks, tail } = scan(text);
  const english = readsEnglish(toks);
  const out: Tok[] = [];
  let justs = 0;
  let i = 0;
  while (i < toks.length) {
    if (opensSentence(toks, i)) justs = 0;
    const size = fillerAt(toks, i, out, justs, english);
    if (size) {
      const tag = toks[i].trail.includes("?");
      const start = tag && out.length && !endsSentence(out[out.length - 1]) ? sentenceStart(out) : -1;
      skip(out, toks, i, size);
      // "It is live, right?" is a statement once the tag is gone; "Is it live, okay?" is still a question.
      if (start >= 0 && !asks(out, start)) out[out.length - 1].trail = out[out.length - 1].trail.replace(/\?+/, ".");
      i += size;
      continue;
    }
    if (toks[i].low === "just") justs += 1;
    out.push(toks[i]);
    while (collapse(out)) { /* a third repeat goes the same way */ }
    i += 1;
  }
  const kept = dropRepeats(out);
  return kept.length === toks.length ? { text, removed: 0 } : { text: render(kept, tail), removed: toks.length - kept.length };
}

/** Runs one step until it finds nothing more to do, so a second polish changes nothing. */
function settle<T extends { text: string }>(text: string, step: (text: string) => T, size: (result: T) => number): { text: string; total: number } {
  let total = 0;
  for (let pass = 0; pass < PASSES; pass += 1) {
    const result = step(text);
    if (result.text === text) break;
    text = result.text;
    total += size(result);
  }
  return { text, total };
}

/**
 * Removes spoken filler that carries no meaning, words and short phrases said
 * twice in a row, and a sentence that repeats the one before it. A word is only
 * filler where it cannot mean anything: "you know" between commas goes, "do you
 * know" stays. `removed` counts words.
 */
export function stripFiller(text: string): { text: string; removed: number } {
  if (!readable(text)) return { text, removed: 0 };
  const done = settle(text, stripOnce, (result) => result.removed);
  return { text: done.text, removed: done.total };
}

// ---------------------------------------------------------------- shouting

/** Short words people shout. A short capital word that is not here may be an acronym, so it keeps its capitals. */
const SHOUTED = words("admin blog break broke card color colour error field focus font form front header input lines login logic menu mode note order price reset rule scale share space start style table theme title touch watch whole world a able about add after again all also am an and any are as ask at away back bad be been best better big both bug build but buy by call came can check clean code come copy could cut data day did do does done down dont each easy edit else end even ever every fast few file find first fix for free from full get give go going gone good got great had hard has have he help her here high him his hold home how i if in into is it its just keep kill know last late left less let like list live long look lose lot love low made make many me mean more most move much must my need never new next nice no none nope not note now of off oh old on once one only open or order our out over own page part past pay plan please post pull push put quick quit read real right run safe said same save say see send set she ship short should show site skip slow so some soon still stop such sure take talk tell test text than that the their them then there these they thing think this time to today too try turn two type under until up us use used user users very wait want was way we week well went were what when where which while who why will wish with word words work works would write wrong yes yet you your");
const LONG_ACRONYMS = words("readme license changelog contributing nasdaq unicef unesco ebitda wysiwyg nvidia doctype laser graphql webgl webgpu webrtc jsonld openai mysql sqlite nosql vscode fixme utf wcag");
const MARKERS = words("critical important attention");
const INTENSIFIERS = words("very super extremely really most");
const SWEARS = words("fucking fuckin freaking frigging effing goddamn goddamned motherfucking damn");
const SWEAR_VERBS = words("around with up over out off it");
const INTERJECTIONS = words("fuck shit damn dammit goddamn");
const HELL_BEFORE = words("what who why how where when shut get lock");

/** Shouted words that are also names, acronyms or HTTP methods: "the US market", "a GET request". */
const TWO_WAYS = words("us it who or get put post delete");

const isCaps = (word: string) => word.length > 1 && word === word.toUpperCase() && /[A-Z]/.test(word);

/** Words shouted for force. Any other word in capitals inside an ordinary sentence may be a button, a brand or a variable. */
const FORCE = words("not never always must only do don't dont no now please very really every all any both cannot can't won't shouldn't mustn't stop again asap immediately exactly absolutely important critical i'm i'll i've i'd");

/**
 * Which capital words are shouting. "NEVER" and "it NEVER WORKS" are, and so is
 * a sentence with no ordinary word in it. "The button says BUY NOW" and "set
 * HOME and USER" name something, so the words around them keep their capitals.
 */
function shoutedAt(toks: Tok[], cased: Map<string, string>): boolean[] {
  const loud = new Array<boolean>(toks.length).fill(false);
  const caps = (k: number) => !!toks[k]?.low && isCaps(toks[k].word);
  for (let start = 0; start < toks.length; ) {
    let end = start + 1;
    while (end < toks.length && !opensSentence(toks, end)) end += 1;
    let plain = false;
    for (let k = start; k < end && !plain; k += 1) plain = !!toks[k].low && toks[k].word.length > 1 && !caps(k);
    for (let k = start; k < end; ) {
      if (!caps(k)) {
        k += 1;
        continue;
      }
      let stop = k + 1;
      while (stop < end && caps(stop) && !toks[stop - 1].trail) stop += 1;
      const run = toks.slice(k, stop);
      const forced = run.some((tok) => FORCE.has(tok.low.replace(/\u2019/g, "'")));
      // "BUY NOW" and "SHOP NOW" are buttons as often as shouts: after an ordinary word, "now" alone does not decide.
      const only = run.length > 1 && run.every((tok) => !FORCE.has(tok.low) || tok.low === "now") && plain;
      for (let at = k; at < stop; at += 1) loud[at] = !plain || (forced && !only) || cased.has(toks[at].low);
      k = stop;
    }
    start = end;
  }
  return loud;
}

/** A shouted word in ordinary case, or undefined when it may be an acronym. */
function lowered(word: string, cased: Map<string, string>): string | undefined {
  const [base, ending] = word.toLowerCase().replace(/\u2019/g, "'").split("'");
  if (ending !== undefined) {
    if (base === "i") return `I'${ending}`;
    return ending === "t" || SHOUTED.has(base) || base.length > 5 && !LONG_ACRONYMS.has(base) ? word.toLowerCase() : undefined;
  }
  if (base.includes("-") || LONG_ACRONYMS.has(base) || !SHOUTED.has(base) && !(base.length > 3 && SHOUTED.has(base.replace(/s$/, ""))) && base.length < 6) return undefined;
  return cased.get(base) ?? base;
}

/** How many tokens of swearing said only for emphasis start at `at`. */
function swearAt(toks: Tok[], at: number, out: Tok[]): number {
  const tok = toks[at];
  if (!droppable(tok)) return 0;
  const before = out[out.length - 1];
  const next = toks[at + 1];
  const opening = opensAfter(out, out.length, tok.gap);
  if (opening && INTERJECTIONS.has(tok.low) && (tok.trail || !next)) return next ? 1 : 0;
  if (SWEARS.has(tok.low) && !tok.trail && next && !next.gap.includes("\n") && !SWEAR_VERBS.has(next.low) && !(before?.low === "a" && tok.low === "damn")) return 1;
  if (!droppable(next) || tok.trail) return 0;
  const after = toks[at + 2];
  if (tok.low === "for" && !next.trail && droppable(after) && after.low === "sake" && /^(?:fuck|god|christ)'?s$/.test(next.low)) return 3;
  if (tok.low === "damn" && next.low === "it" && (opening || PAUSE.test(before.trail)) && next.trail) return 2;
  if (opening || !!before.trail) return 0;
  if (tok.low === "the" && (next.low === "fuck" || next.low === "hell" && HELL_BEFORE.has(before.low))) return 2;
  return tok.low === "as" && next.low === "fuck" ? 2 : 0;
}

function calmOnce(text: string): { text: string; changed: number } {
  const { toks, tail } = scan(text);
  const out: Tok[] = [];
  const cased = new Map<string, string>();
  // A name shouted once and written normally elsewhere takes its normal form.
  toks.forEach((tok, k) => {
    if (tok.low && /^[A-Z][a-z]+$/.test(tok.word) && !opensSentence(toks, k)) cased.set(tok.low, tok.word);
  });
  const loud = toks.map((tok) => !!tok.low && isCaps(tok.word) && lowered(tok.word, cased) !== undefined);
  // "FIX IT NOW" is shouted; "the IT team" and "GET, POST" are not.
  const quiet = (k: number) => TWO_WAYS.has(toks[k].low) && (["the", "a", "an"].includes(toks[k - 1]?.low) || !(k > 0 && loud[k - 1] && !toks[k - 1].trail) && !(loud[k + 1] && !toks[k].trail));
  const shouted = shoutedAt(toks, cased);
  let changed = 0;
  let i = 0;
  while (i < toks.length) {
    const tok = toks[i];
    const swears = swearAt(toks, i, out);
    if (swears) {
      skip(out, toks, i, swears);
      changed += 1;
      i += swears;
      continue;
    }
    // "CRITICAL:" and "VERY IMPORTANT!!!" before an instruction only raise the volume.
    if (tok.low && isCaps(tok.word) && opensSentence(toks, i)) {
      let end = i;
      while (end < i + 3 && toks[end + 1] && !toks[end].trail && INTENSIFIERS.has(toks[end].low) && isCaps(toks[end].word)) end += 1;
      const mark = toks[end];
      const wrapped = i === end && tok.lead === "**" && /^[:!]+\*\*$/.test(mark.trail);
      const next = toks[end + 1];
      if (MARKERS.has(mark.low) && isCaps(mark.word) && next && (wrapped || !tok.lead && /^[:!]+$/.test(mark.trail))) {
        if (!next.gap.includes("\n") || !i) next.gap = tok.gap;
        if (next.low) next.word = capital(next.word);
        changed += 1;
        i = end + 1;
        continue;
      }
    }
    if (tok.low && isCaps(tok.word)) {
      const follower = toks[i + 1];
      // "POST /api/run" is a request line.
      const verb = follower && !tok.trail && (follower.kind === "path" || follower.kind === "url" || follower.word.startsWith("/"));
      const calm = verb || !shouted[i] || quiet(i) ? undefined : lowered(tok.word, cased);
      if (calm !== undefined) {
        tok.word = opensSentence(toks, i) ? capital(calm) : calm;
        changed += 1;
      }
    }
    if (/[!?]{2}/.test(tok.trail)) {
      tok.trail = tok.trail.replace(/[!?]{2,}/g, (run) => (run.includes("?") ? "?" : "!"));
      changed += 1;
    }
    out.push(tok);
    i += 1;
  }
  return changed ? { text: render(out, tail), changed } : { text, changed: 0 };
}

/**
 * Turns shouting into plain instruction: capitals that are not acronyms become
 * lower case, "CRITICAL:" and "IMPORTANT!!!" go and the instruction after them
 * stays, runs of ! and ? become one, and swearing used as emphasis is dropped.
 * Piled emphasis makes a model over-apply a rule. "Must" and "never" stay.
 */
export function deEscalate(text: string): { text: string; changed: number } {
  if (!readable(text)) return { text, changed: 0 };
  const done = settle(text, calmOnce, (result) => result.changed);
  return { text: done.text, changed: done.total };
}

// ---------------------------------------------------------------- flags

export type MissingPart = "done_when" | "output_format" | "target";
export interface PromptFlags {
  /** What the prompt does not say: how to tell it is done, what form the result takes, what to act on. */
  missing: MissingPart[];
  /** Clauses that reach other people, money or live systems: the agent needs a yes for the exact action. */
  approvals: string[];
  /** Instructions meant for every future task, worth saving as a rule. */
  standing: string[];
  /** Two sentences that ask for opposite things about the same object. The user decides which holds. */
  contradictions: { a: string; b: string }[];
  /** A pronoun in the first sentence with nothing before it to refer to. */
  ambiguous: string[];
  /** Stock phrases a current model does not need. */
  legacy: string[];
  /** Everything a rewrite must carry over word for word. */
  identifiers: string[];
}

const FLAG_MAX = 20;
const FLAG_CHARS = 240;

/** Words that open an order. */
const ORDERS = words("add adjust analyze analyse apply ask audit automate book build buy change check clean compare connect convert copy create cut debug delete deploy describe design disable document draft drop edit email enable erase exclude explain export extract find fix format generate get give group handle hide implement import improve include increase install investigate invite keep launch list look make map measure merge migrate monitor move optimize optimise order organize outline pay place plan post prepare publish pull purchase push put read rebuild redesign reduce refactor refund release remove rename reorder replace research restyle review revert rewrite run save schedule search sell send set ship show sort split start submit summarize summarise switch tell test trade transfer translate try turn tweet update upgrade upload use verify wipe work write");
const APPROVALS = words("send email post publish deploy delete pay buy trade book invite purchase sell transfer refund charge tweet submit wipe erase message launch");
/** Also everyday nouns: "email template" and "book page" are things, "email the client" is an action. */
const NOUN_TOO = words("email post book trade charge message launch transfer refund purchase tweet");
/** "Delete button" and "publish date" are parts of a page; an order would say "delete the button". */
const LABELS = words("button date form icon link dialog modal endpoint key flow screen page template state");
const OBJECT_OPENERS = words("the a an my our your their his her this that these those it them him everyone everybody all every each to on about people customers clients users subscribers followers now today tomorrow for and then");
const ORDER_LEADS = words("please also just then now go ahead and finally first next afterwards okay ok so let's");
const VERB_LEADS = words("and then please also just or should must can will you automatically auto immediately now would");
const TO_LEADS = words("you want need have going ready agent agents it them remember try claude tact him her forget hesitate");
const VAGUE_OBJECTS = words("it this that them these those thing things stuff something everything anything all more better good great nicer faster sure work working right up out some one ones a an the my our your on in to and or be do go me us so for with at again now please too just really much way whatever");
const VAGUE_NOUNS = words("thing things stuff way job work best moment time end whole same rest one ones other others result results bit lot few more most problem issue rules");

const DONE_WHEN = /\b(?:done when|finished when|complete when|success (?:is|means|looks|criteria)|acceptance|definition of done|so that|make sure|ensures?|verify|confirm that|check that|passes|tests? pass|must pass|should (?:be able|return|pass|show|equal|match|load)|expected (?:result|output)|until (?!i say|you can|further|i tell)|(?:under|below|over|above|at most|at least|less than|fewer than|more than|no more than|exactly|within) (?:[$\u20ac\u00a3]?\d|one|two|three|four|five|six|seven|eight|nine|ten))\b/i;
const OUTPUT_FORM = /\b(?:files?|tables?|lists?|json|csv|yaml|xml|html|markdown|prs?|pull requests?|pages?|reports?|documents?|docs?|pdfs?|spreadsheets?|bullets?|bullet points?|slides?|decks?|presentations?|diagrams?|charts?|blog posts?|posts?|tweets?|threads?|articles?|essays?|emails?|scripts?|commits?|branch(?:es)?|patch(?:es)?|diffs?|components?|functions?|paragraphs?|sentences?|summary|summaries|outline|checklists?|screenshots?|logos?|images?|videos?|websites?|templates?)\b/i;
const LEGACY = [
  /\b(?:let's )?think (?:about (?:it|this) )?step[- ]by[- ]step\b/i,
  /\btake a deep breath\b/i,
  /\b(?:you are|you're|act as|act like|pretend (?:to be|you are|you're)) (?:an?|the) (?:[a-z-]{1,20} ){0,3}?(?:expert|genius|guru|professional|specialist|master)\b/i,
  /\bthink (?:really |very )?(?:hard|harder|deeply|carefully)\b/i,
  /\bi(?:'ll| will) (?:tip|pay) you\b/i,
  /\bmy (?:job|career|life) depends on (?:it|this)\b/i,
];
const STANDING_CUES = /\b(?:from now on|going forward|from here on|until i (?:say|tell)|for (?:all|every) (?:future|new)? ?tasks?|in (?:all )?future|as a rule)\b/i;
const EACH_TIME = /\b(?:whenever|every time|each time|any time)\b/i;
/** "Every time I click save it crashes, please fix it" is one bug, not a rule. */
const EACH_FAULT = /\b(?:whenever|every time|each time|any time) (?:i|we|users?|someone|people)\b[^.!?]{0,120}\b(?:it|page|app|site|button|screen) (?:just )?(?:breaks|crashes|fails|freezes|hangs|errors|disappears|stops)\b/i;
const INSTRUCTS = /\b(?:should|must|please|make sure|need to|have to|don't|do not|never|always|i want you|you will|you'll)\b/i;
const ALWAYS_BEFORE = words("should must to please and will then but you'll");

interface Clause {
  toks: Tok[];
  /** Which sentence it is part of. */
  sentence: number;
}

/**
 * The text as sentences, and each sentence as clauses cut at commas, colons,
 * dashes and "and" before an order. A list mark or a dash is not a word of
 * either, so "- Deploy it" opens with its verb.
 */
function clausesOf(toks: Tok[]): { sentences: Tok[][]; clauses: Clause[] } {
  const sentences: Tok[][] = [];
  const clauses: Clause[] = [];
  let sentence: Tok[] = [];
  let clause: Tok[] = [];
  toks.forEach((tok, k) => {
    const mark = !tok.kind && !/[\p{L}\p{N}]/u.test(tok.word);
    if (sentence.length || !mark) sentence.push(tok);
    if (clause.length || !mark) clause.push(tok);
    const next = toks[k + 1];
    const ends = !next || SENTENCE_END.test(tok.trail) || tok.trail.includes(";") || next.gap.includes("\n");
    const joined = !!next && (next.low === "and" || next.low === "then" || next.low === "but") && !!toks[k + 2] && (ORDERS.has(toks[k + 2].low) || isNegative(toks[k + 2].low) || toks[k + 2].low === "do" || toks[k + 2].low === "then");
    if (ends || /[,:]/.test(tok.trail) || DASH.test(next.word) || joined) {
      if (clause.length) clauses.push({ toks: clause, sentence: sentences.length });
      clause = [];
    }
    if (ends) {
      if (sentence.length) sentences.push(sentence);
      sentence = [];
    }
  });
  return { sentences, clauses };
}

const said = (toks: Tok[]) => clip(phrase(toks), FLAG_CHARS);
/** "and then pay the invoice" as "pay the invoice". */
const withoutJoin = (toks: Tok[]) => toks.slice(toks.findIndex((tok) => tok.low !== "and" && tok.low !== "then" && tok.low !== "but"));
/** Adds `line` unless it is there already or the list is full. */
function note(list: string[], line: string): void {
  if (line && list.length < FLAG_MAX && !list.includes(line)) list.push(line);
}

/** The index of the first word of a clause after "please", "and then", "can you" and "I want you to". */
function orderStart(toks: Tok[]): number {
  let k = 0;
  while (k < toks.length && ORDER_LEADS.has(toks[k].low)) k += 1;
  const lead = toks.slice(k, k + 5).map((tok) => tok.low);
  if (/^(?:can|could|would|will) you$/.test(lead.slice(0, 2).join(" "))) k += 2;
  else if (/^you (?:should|must|can|will|need|have)$/.test(lead.slice(0, 2).join(" "))) k += lead[2] === "to" ? 3 : 2;
  else if (/^(?:i|we) (?:want|need) you to$/.test(lead.slice(0, 4).join(" "))) k += 4;
  else if (/^(?:i|we) (?:want|need) to$/.test(lead.slice(0, 3).join(" "))) k += 3;
  while (k < toks.length && ORDER_LEADS.has(toks[k].low)) k += 1;
  return k;
}

function needsApproval(clause: Tok[]): boolean {
  const start = orderStart(clause);
  return clause.some((tok, k) => {
    if (!APPROVALS.has(tok.low) && !(tok.low === "push" && clause.slice(k + 1, k + 6).some((word) => word.low === "production" || word.low === "prod" || word.low === "main" || word.low === "live"))) return false;
    const before = clause[k - 1];
    const commanded = k === start || !!before && (VERB_LEADS.has(before.low) || before.low === "to" && !!clause[k - 2] && TO_LEADS.has(clause[k - 2].low));
    if (!commanded || clause.slice(Math.max(0, k - 4), k).some((word, j, near) => isNegative(word.low) && near[j + 1]?.low !== "forget" && near[j + 1]?.low !== "hesitate")) return false;
    const next = clause[k + 1];
    if (!tok.trail && next && LABELS.has(next.low)) return false;
    return !NOUN_TOO.has(tok.low) || !next || !!tok.trail || !next.low || OBJECT_OPENERS.has(next.low) || /^[A-Z]/.test(next.word);
  });
}

function isStanding(sentence: Tok[], text: string): boolean {
  if (STANDING_CUES.test(text)) return true;
  if (EACH_FAULT.test(text)) return false;
  if (EACH_TIME.test(text)) {
    if (INSTRUCTS.test(text)) return true;
    // "Whenever I click save it breaks" reports; "whenever you finish, run the tests" instructs.
    return ORDERS.has(sentence[orderStart(sentence)]?.low) || sentence.some((tok, k) => k > 0 && ORDERS.has(tok.low) && /[,:]/.test(sentence[k - 1].trail));
  }
  return sentence.some((tok, k) => tok.low === "always" && !!sentence[k + 1] && (k === orderStart(sentence) || !!sentence[k - 1] && (ALWAYS_BEFORE.has(sentence[k - 1].low) || /[,:]/.test(sentence[k - 1].trail))));
}

/** Whether the text names something to act on: a file, a link, a product, "the login button", "write tests". */
function namesTarget(toks: Tok[]): boolean {
  return toks.some((tok, k) => {
    if (tok.kind && tok.kind !== "number") return true;
    if (!tok.low) return false;
    if (sortOf(tok, opensSentence(toks, k)) === "name") return true;
    const next = toks[k + 1];
    if (tok.trail || !next?.low) return false;
    if (DETERMINERS.has(tok.low) || tok.low === "this" || tok.low === "that") return !VAGUE_NOUNS.has(next.low) && !VAGUE_OBJECTS.has(next.low) && !FINITE.has(next.low);
    return ORDERS.has(tok.low) && !VAGUE_OBJECTS.has(next.low) && !VAGUE_NOUNS.has(next.low);
  });
}

/** Verbs that undo each other, so "keep the banner" and "remove the banner" meet under one key. */
const OPPOSITES: Record<string, [string, boolean]> = {
  add: ["have", true], include: ["have", true], keep: ["have", true], use: ["have", true], show: ["have", true], enable: ["have", true],
  remove: ["have", false], exclude: ["have", false], omit: ["have", false], delete: ["have", false], drop: ["have", false], avoid: ["have", false], hide: ["have", false], disable: ["have", false], skip: ["have", false],
};
const CONDITIONS = words("if unless until when whenever before except while without yet once");
const BREAKS = words("in on to for from with at by of as so because and or but like than into after instead please about when if unless until while before");

interface Directive {
  key: string;
  wanted: boolean;
  /** What follows the object: "in the replies". It limits where the directive holds. */
  scope: string;
  conditional: boolean;
}

/** A clause as an order about an object: "never use emojis in replies" is not-have, "emojis", "in replies". */
function directiveOf(clause: Tok[]): Directive | undefined {
  let k = orderStart(clause);
  let wanted = true;
  let verb = "";
  const lead = clause[k]?.low;
  if (!lead) return undefined;
  if (lead === "no" || lead === "without") {
    wanted = false;
    verb = "use";
    k += 1;
  } else {
    if (lead === "never" || lead === "don't") {
      wanted = false;
      k += 1;
    } else if (lead === "do" && clause[k + 1]?.low === "not") {
      wanted = false;
      k += 2;
    } else if (lead === "not") {
      wanted = false;
      k += clause[k + 1]?.low === "to" ? 2 : 1;
    } else if (lead === "always") k += 1;
    while (clause[k] && (clause[k].low === "ever" || clause[k].low === "just" || clause[k].low === "always")) k += 1;
    verb = clause[k]?.low ?? "";
    k += 1;
    if (!OPPOSITES[verb] && !ORDERS.has(verb)) return undefined;
  }
  while (clause[k] && (DETERMINERS.has(clause[k].low) || clause[k].low === "any" || clause[k].low === "all")) k += 1;
  const object: string[] = [];
  while (clause[k] && object.length < 4 && !BREAKS.has(clause[k].low) && !DASH.test(clause[k].word)) {
    object.push(clause[k].low || clause[k].word);
    k += 1;
  }
  if (!object.length && (OPPOSITES[verb] || verb === "make") || VAGUE_OBJECTS.has(object[0]) && object.length === 1) return undefined;
  const [family, positive] = OPPOSITES[verb] ?? [verb, true];
  const rest = clause.slice(k).map((tok) => tok.low || tok.word);
  return { key: `${family} ${object.join(" ")}`, wanted: wanted === positive, scope: rest.join(" "), conditional: rest.some((word) => CONDITIONS.has(word)) };
}

/**
 * Pairs that ask for opposite things about the same object. "Use tabs. Do not
 * use tabs in YAML." is a rule and its exception, so the negative one must hold
 * everywhere or in the same place.
 */
function conflicts(sentences: Tok[][], clauses: Clause[]): { a: string; b: string }[] {
  const seen = new Map<string, { sentence: number; directive: Directive }[]>();
  const pairs: { a: string; b: string }[] = [];
  for (const { toks, sentence } of clauses) {
    if (pairs.length >= FLAG_MAX) break;
    const directive = directiveOf(toks);
    if (!directive || directive.conditional) continue;
    const earlier = seen.get(directive.key) ?? [];
    const clash = earlier.find((other) => {
      const [no, yes] = directive.wanted ? [other.directive, directive] : [directive, other.directive];
      return other.sentence !== sentence && other.directive.wanted !== directive.wanted && (!no.scope || no.scope === yes.scope);
    });
    if (clash) pairs.push({ a: said(sentences[clash.sentence]), b: said(sentences[sentence]) });
    else if (earlier.length < 8) seen.set(directive.key, [...earlier, { sentence, directive }]);
  }
  return pairs;
}

const BARE_AFTER = words("is was are and or so to for in on at with by from as when if because but then please now again better good great faster nicer work look done up out more right properly like needs has looks should must isn't doesn't keeps");

/** Pronouns in the first sentence that nothing earlier in it explains. */
function danglers(sentence: Tok[]): string[] {
  const found: string[] = [];
  for (let k = 0; k < sentence.length; k += 1) {
    const tok = sentence[k];
    const before = sentence[k - 1];
    const next = sentence[k + 1];
    // From the first real noun on, a pronoun has something to refer to.
    if (tok.kind && tok.kind !== "number" || sortOf(tok, k === 0) === "name") break;
    const vague = tok.low === "the" && (next?.low === "thing" || next?.low === "stuff");
    if ((DETERMINERS.has(tok.low) || (tok.low === "this" || tok.low === "that") && !tok.trail && !!next && !!next.low && !BARE_AFTER.has(next.low) && !(before && !before.low)) && !vague) {
      if (tok.low !== "that" || !before || ORDERS.has(before.low) || PREPOSITIONS.has(before.low)) break;
      continue;
    }
    if (!vague && before && ORDERS.has(before.low) && tok.low && !VAGUE_OBJECTS.has(tok.low)) break;
    const bare = tok.low === "it" || (tok.low === "this" || tok.low === "that") && (!next || !!tok.trail || BARE_AFTER.has(next.low));
    // "It would be great if ..." points at nothing on purpose.
    if (tok.low === "it" && k === 0 && next && (next.low === "would" || next.low === "seems" || next.low === "looks")) continue;
    if (!bare && !vague || tok.trail.includes(":")) continue;
    note(found, `"${vague ? `the ${next.low}` : tok.low}" in: ${clip(phrase(sentence), 120)}`);
  }
  return found;
}

/** Everything a rewrite must carry. The "1." that numbers a list line is layout, so it may change. */
function identifiersOf(text: string, spans: ProtectedSpan[]): string[] {
  const numbering = ({ kind, start, end }: ProtectedSpan) => kind === "number" && /^[.)]\s$/.test(text.slice(end, end + 2)) && /^\d{1,3}$/.test(text.slice(start, end)) && /(?:^|\n)[ \t]*$/.test(text.slice(Math.max(0, start - 20), start));
  return [...new Set(spans.filter((span) => !numbering(span)).map((span) => text.slice(span.start, span.end)))];
}

/**
 * What the prompt leaves out and what in it needs care. Every flag quotes the
 * user's own words. Word lists, not understanding: a flag is a question to
 * settle, never a reason to change the text.
 */
export function promptFlags(text: string): PromptFlags {
  const flags: PromptFlags = { missing: [], approvals: [], standing: [], contradictions: [], ambiguous: [], legacy: [], identifiers: [] };
  if (!readable(text)) return flags;
  const { toks, spans } = scan(text);
  if (!toks.length) return { ...flags, missing: ["done_when", "output_format", "target"] };
  // Text inside quotes and code is material, not instruction.
  const spoken = (list: Tok[]) => list.map((tok) => (tok.kind === "code" || tok.kind === "quote" ? "_" : tok.word.replace(/\u2019/g, "'")) + tok.trail).join(" ");
  const plain = spoken(toks);
  if (!DONE_WHEN.test(plain)) flags.missing.push("done_when");
  if (!OUTPUT_FORM.test(plain)) flags.missing.push("output_format");
  if (!namesTarget(toks)) flags.missing.push("target");
  const { sentences, clauses } = clausesOf(toks);
  for (const clause of clauses) if (needsApproval(clause.toks)) note(flags.approvals, said(withoutJoin(clause.toks)));
  for (const sentence of sentences) if (isStanding(sentence, spoken(sentence))) note(flags.standing, said(sentence));
  flags.contradictions = conflicts(sentences, clauses);
  flags.ambiguous = danglers(sentences.find((sentence) => sentence.some((tok) => tok.low)) ?? []);
  for (const pattern of LEGACY) {
    const hit = pattern.exec(plain);
    if (hit) note(flags.legacy, hit[0]);
  }
  flags.identifiers = identifiersOf(text, spans);
  return flags;
}

// ---------------------------------------------------------------- checking and joining

/** Spans not found as spans are searched for in the text itself, this many at most, so cost stays bounded. */
const SEARCHES = 2_000;
const straight = (text: string) => text.replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"');

/** Whether `part` appears in `text` as a whole, so "10" is not found in "100". */
function holds(text: string, part: string): boolean {
  for (let at = text.indexOf(part), tries = 0; at >= 0 && tries < 50; at = text.indexOf(part, at + 1), tries += 1) {
    const before = at > 0 && isWordChar(text.charCodeAt(at - 1)) && isWordChar(part.charCodeAt(0));
    const after = at + part.length < text.length && isWordChar(text.charCodeAt(at + part.length)) && isWordChar(part.charCodeAt(part.length - 1));
    if (!before && !after) return true;
  }
  return false;
}

/**
 * The identifiers, numbers and quotes of the original that the rewrite lost, in
 * the order they were said. An empty list means every one survived word for
 * word. A quote counts as kept when its words are there, whatever the marks.
 */
export function keepsVerbatim(original: string, rewritten: string): string[] {
  if (!readable(original) || !readable(rewritten)) return [];
  const now = straight(rewritten);
  const kept = new Set(identifiersOf(now, scan(now).spans));
  let searches = 0;
  return identifiersOf(original, scan(original).spans).filter((said) => {
    const wanted = straight(said);
    if (kept.has(wanted)) return false;
    searches += 1;
    if (searches > SEARCHES) return true;
    return !holds(now, /^["'].*["']$/.test(wanted) ? wanted.slice(1, -1) : wanted);
  });
}

/** Work on wording: any word of the request may be the thing being worked on. */
const WORKS_ON_WORDING = /\b(?:words?|wording|sentences?|phrases?|paragraphs?|quotes?|quoted|typos?|duplicated?|proofread|translat\w+|spell\w*|grammar|lyrics?|chorus|songs?|poems?|haikus?|dialogues?|monologues?|repeats?|repeated|repeating|stands? for|mean by|word mean)\b/i;
/** Places that hold wording. Capitals near one may be the exact text to show. */
const SHOWS_WORDING = /\b(?:says?|said|saying|called|named?|names|titled?|headings?|headlines?|taglines?|slogans?|captions?|labels?|labell?ed|buttons?|banners?|toggles?|brands?|company|texts?|copy|errors?|messages?|prints?|logs?|reply|replies|env|variables?)\b/i;
const CAPITALS = /\b[A-Z]{2,}\b/;
/** Query words in capitals inside an ordinary sentence. */
const SQL = /\b(?:SELECT|WHERE|JOIN|NULL|UPDATE|INSERT|ALTER|COLUMN|ORDER BY|GROUP BY|DROP TABLE|CREATE TABLE)\b/;
const LOWER = /\b[a-z]{2,}\b/;

/**
 * Whether the request may hold wording that is itself the material: a title, a
 * button, lyrics, a line to translate or proofread. "Fix the the in the intro"
 * and "make the button say BUY NOW" cannot be tidied without changing the task.
 */
export function holdsWording(text: string): boolean {
  return WORKS_ON_WORDING.test(text) || (LOWER.test(text) && CAPITALS.test(text) && (SHOWS_WORDING.test(text) || SQL.test(text)));
}

export interface PolishedPrompt {
  text: string;
  /** One short line per kind of change. Empty when nothing changed. */
  notes: string[];
  flags: PromptFlags;
}

const plural = (count: number, one: string) => `${count} ${one}${count === 1 ? "" : "s"}`;

/**
 * The three steps in order: corrections, then filler, then shouting. A step
 * that would lose a protected span is skipped and its input kept; the one
 * exception is a name or number the speaker withdrew, which the note reports.
 */
export function polishPrompt(text: string): PolishedPrompt {
  let now = text;
  const resolved: Correction[] = [];
  let pauses = 0;
  let removed = 0;
  let changed = 0;
  // One step can uncover work for an earlier one, so the round repeats until the text holds still.
  for (let pass = 0; pass < PASSES; pass += 1) {
    const before = now;
    const fixed = resolveCorrections(now);
    const withdrawn = straight(fixed.resolved.map((fix) => fix.dropped).join("\n"));
    if (fixed.text !== now && keepsVerbatim(now, fixed.text).every((lost) => holds(withdrawn, straight(lost)))) {
      now = fixed.text;
      resolved.push(...fixed.resolved);
      if (!fixed.resolved.length) pauses += 1;
    }
    const stripped = stripFiller(now);
    if (stripped.removed && !keepsVerbatim(now, stripped.text).length) {
      now = stripped.text;
      removed += stripped.removed;
    }
    const calm = deEscalate(now);
    if (calm.changed && !keepsVerbatim(now, calm.text).length) {
      now = calm.text;
      changed += calm.changed;
    }
    if (now === before) break;
  }
  const notes: string[] = [];
  if (resolved.length) {
    const shown = resolved.slice(0, 5).map((fix) => `kept ${clip(fix.kept, 60)}, dropped ${clip(fix.dropped, 60)}`);
    notes.push(`Resolved ${plural(resolved.length, "self-correction")}: ${shown.join("; ")}${resolved.length > 5 ? `; and ${resolved.length - 5} more` : ""}`);
  }
  if (pauses) notes.push("Removed a pause where the speaker looked for a word");
  if (removed) notes.push(`Removed ${plural(removed, "word")} of filler or repetition`);
  if (changed) notes.push(`Calmed ${plural(changed, "place")} with shouting or swearing`);
  return { text: now, notes, flags: promptFlags(now) };
}
