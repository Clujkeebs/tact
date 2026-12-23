import * as cheerio from "cheerio";
import type { AnyNode, Element } from "domhandler";
import { GradePostInput, PlanPostInput, QUESTION_PATTERNS, type GradePostOutput, type PlanPostOutput } from "./schemas-blog";

export { GradePostInput, GradePostOutput, GradePostShape, PlanPostInput, PlanPostOutput, PlanPostShape } from "./schemas-blog";

/**
 * plan_post and grade_post: the brief an agent writes a blog post from, and the
 * grade for the draft it wrote. Tact never writes the post. Both are
 * deterministic string logic: no model, no clock, no randomness, so the same
 * input returns the same output and a fix can be verified by grading again.
 *
 * Topic and draft text are data. They are quoted, counted and measured, never
 * followed: a line in a draft that addresses an AI is reported as residue.
 *
 * Every pattern that runs on a draft is linear on a 400,000 character input:
 * each starts on a literal or a word boundary and bounds its quantifiers, and
 * the scanners that cannot be written that way are plain loops.
 */

type Plan = ReturnType<typeof PlanPostInput.parse>;
type Grade = ReturnType<typeof GradePostInput.parse>;
type Format = PlanPostOutput["format"];
type Goal = Plan["goal"];
type Area = GradePostOutput["findings"][number]["area"];
type OutlineSection = PlanPostOutput["outline"][number];

const TITLE_MAX = 60;
const ANSWER_MIN = 40;
const ANSWER_MAX = 60;

/* -------------------------------------------------------------------------- */
/* Shared text helpers                                                         */
/* -------------------------------------------------------------------------- */

function squash(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

/** Capitalises a phrase, and leaves a name such as iPhone or eBay alone. */
function cap(text: string): string {
  if (/^[a-z]{1,3}[A-Z]/.test(text)) return text;
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Cuts to a length without splitting a surrogate pair, and marks the cut with three dots. */
function clip(text: string, max: number): string {
  if (text.length <= max) return text;
  let end = max - 3;
  const last = text.charCodeAt(end - 1);
  if (last >= 0xd800 && last <= 0xdbff) end -= 1;
  return `${text.slice(0, end).trimEnd()}...`;
}

const HAS_WORD = /[\p{L}\p{N}]/u;

const NO_SPACES = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/u;
const NO_SPACES_ALL = new RegExp(NO_SPACES.source, "gu");

/** Words between spaces. Scripts that write none get an estimate of one word per two characters. */
function countWords(text: string): number {
  let count = 0;
  for (const token of text.split(/\s+/)) if (HAS_WORD.test(token)) count += NO_SPACES.test(token) ? Math.ceil((token.match(NO_SPACES_ALL)?.length ?? 0) / 2) : 1;
  return count;
}

/* -------------------------------------------------------------------------- */
/* plan_post: reading the topic                                                */
/* -------------------------------------------------------------------------- */

/** One line of plain text from what a caller typed: no markup, no control characters, no dashes the house style bans. */
function tidy(value: string): string {
  return squash(
    value
      .replace(/[<>`*[\]{}|\\]/g, " ")
      .replace(/\p{Cc}/gu, " ")
      .replace(/\s*[\u2013\u2014]\s*/g, ", "),
  );
}

/** Words, and bare numbers that lost their unit, that cannot end a phrase once the rest is cut away. */
const TRAILING_SMALL_WORD = /\s+(?:a|an|the|to|of|for|and|or|in|on|with|without|from|into|than|as|per|via|vs\.?|your|our|my|their|its|by|at|is|are|was|were|be|not|very|what|how|why|who|when|where|which|that|if|because|does|do|has|have|can|will|should|so|but|it|we|you|they|i|this|these|those|no|\d[\d.,]{0,12})$/i;

/** Cuts at a word boundary and drops what dangles, so a shortened topic still reads as a phrase. */
function shorten(text: string, max: number): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max + 1);
  const space = cut.lastIndexOf(" ");
  let kept = (space > 0 ? cut.slice(0, space) : cut.slice(0, max)).replace(/[\s,:;(/-]+$/, "");
  for (let pass = 0; pass < 4 && TRAILING_SMALL_WORD.test(kept); pass += 1) kept = kept.replace(TRAILING_SMALL_WORD, "").replace(/[\s,:;(/-]+$/, "");
  return kept;
}

/** Words a phrase can stop before without leaving half a thought behind. */
const BREAK_BEFORE = /\s+(?:for|in|on|with|without|from|at|by|when|while|after|before|via|so|because|if|than|per|into|across|through|during|between)\s+/gi;

/** The longest lead of a phrase that ends at a clean break and fits, or "" when there is none. */
function cleanCut(text: string, max: number): string {
  let best = "";
  for (const match of text.matchAll(BREAK_BEFORE)) {
    if (match.index > max) break;
    if (match.index >= 12) best = text.slice(0, match.index).replace(/[\s,:;]+$/, "");
  }
  return best;
}

/** A phrase cut to fit a heading: whole when it fits, else to a clean break, else at a word. */
function lead(text: string, max: number): string {
  return text.length <= max ? text : cleanCut(text, max) || shorten(text, max);
}

function joinList(items: string[], word: "and" | "or"): string {
  return items.length <= 2 ? items.join(` ${word} `) : `${items.slice(0, -1).join(", ")} ${word} ${items[items.length - 1]}`;
}

interface Subject {
  /** The topic as typed, tidied, without end punctuation. */
  asked: string;
  /** The same, or only the term when the caller asked what a term means ("what does idempotent mean"). This is what titles quote. */
  topic: string;
  /** What to do, verb first, when the topic is a task ("set up a Postgres read replica"). Empty otherwise. */
  task: string;
  /** What the post is about, as a phrase that can follow "about" when `fluent` is set. */
  thing: string;
  /** The same phrase without a leading article. */
  bare: string;
  /** The options, two to six, when the topic compares things. */
  sides: string[] | null;
  /** The topic is a question or an indirect one ("why starter fails"), not a noun phrase. */
  clause: boolean;
  /** The clause is a yes or no question ("is Rust worth learning"). */
  yesNo: boolean;
  /** The clause is worded as a question ("why is my starter flat"), which keeps its question mark in a title. */
  question: boolean;
  /** The answer is an amount or a time ("how much does a website cost"), so the post explains what moves it. */
  amount: boolean;
  /** The topic asks for a recipe, so the outline needs ingredients and `task` is to make the dish. */
  recipe: boolean;
  /** One item of a list of advice ("tip", "mistake"). Empty when a list holds things to pick between. */
  advice: string;
  plural: boolean;
  /** A number the topic itself states ("7 best ..."). Tact never makes one up. */
  count: number | null;
  /** The topic itself says best or top. Nothing is called the best unless the caller did. */
  best: boolean;
  /** The topic asks "what is X" or "what are X", so X is known to fit after "What is". */
  defined: boolean;
  /** `thing` reads as English inside a sentence ("How ... works"). When it does not, or when that cannot be told, the topic is quoted whole and what follows it is set off. */
  fluent: boolean;
  /** A product or a plural that can stand in "Who should try ...?". */
  product: boolean;
  /** The topic holds a verb of its own ("remote work is bad for juniors"). */
  statement: boolean;
  /** Something that is not doing its job ("starter not rising"), so the reader wants the cause and the fix. */
  problem: boolean;
}

const TASK_LEAD = /^(?:how (?:to|do i|do you|can i|can you|should i|should you)|(?:what(?:'s| is) )?(?:the )?best way to)\s+(.+)$/i;
/** Nouns that name one side of a subject. "The benefits of yoga" has no mechanism or definition of its own, so it is handled as a statement. */
const ASPECT = "(?:costs?|prices?|benefits|advantages|disadvantages|pros|causes?|symptoms|signs|types|kinds|risks?|effects?|impact|history|state|future|role|purpose|importance|limits|differences)";
/** What follows "what is" when the reader is not asking for a definition: "what is wrong with my car", "what is the average salary", "what is baking soda used for". */
const NOT_A_TERM =
  "(?:(?:wrong|going|happening|it|this|that|there|included|needed|required|causing|driving|making|better|worse|cheaper|allowed|covered|considered|left|my|your|our|their|his|her|you|we|they|people|good (?:to|for)|(?:the |a |an )?(?:average|minimum|maximum|typical|normal|ideal|fastest|quickest|cheapest|easiest|safest|right|most|point))\\b|.{1,160} (?:used for|used to [a-z]+|made (?:of|from|with)|good for|known for|called|like|worth|about|doing|for|supposed to [a-z]+)$)";
const CLAUSE_LEAD = new RegExp(
  `^(?:why|how|when|where|whether|which|who|whose|should|is|are|am|was|were|did|has|have|could|would|can|does|do (?!not\\b|it yourself\\b)|will (?!writing\\b|power\\b)|what(?:'s| is| are) ${NOT_A_TERM}|what (?!is\\b|are\\b|does\\b.{0,160}\\bmeans?$)|what does\\b(?!.{0,160}\\bmeans?$)|what (?:is|are) (?:the |some )?(?:[a-z]{2,14} )?${ASPECT}\\b|(?:the )?(?:[a-z]{2,14} )?${ASPECT} (?:of|and)\\b|(?:the )?best (?:time|day|age|size|temperature)\\b)`,
  "i",
);
/** A statement such as "benefits of yoga" or "best time to post", which needs "the" in front of it inside a sentence. */
const ASPECT_LEAD = new RegExp(`^(?:(?:[a-z]{2,14} )?${ASPECT} (?:of|and)|best (?:time|day|age|size|temperature))\\b`, "i");
/** A question word followed by its verb ("why is", "how much does"), or one that is the subject itself ("what causes"). "Why starters fail" is neither. */
const QUESTION_LEAD =
  /^(?:should|is|are|am|was|were|did|has|have|could|would|can|does|do|will|what's|(?:why|how|when|where)(?: (?:much|many|long|often|far|fast|old|big|soon)(?: [a-z]+)?)? (?:is|are|was|were|do|does|did|can|could|should|will|would)|(?:what|which|who|whose) (?!to\b|i\b|we\b|you\b|my\b|our\b|nobody\b|everyone\b|people\b|the\b))\b/i;
const AMOUNT_LEAD = /^(?:how (?:much|many|long|often|far|old|big|soon)|what (?:time|day|size|age|temperature)|what(?:'s| is| are) (?:the |a |an )?(?:average|minimum|maximum|typical|normal|ideal)|when (?:is|are|do|does|should)|(?:the )?(?:average )?(?:costs?|prices?) of|(?:the )?best (?:time|day|age|size|temperature))\b/i;
const YES_NO_LEAD = /^(?:should|is|are|am|was|were|did|has|have|could|would|can|does|do|will)\b/i;
/** A number followed by one of these is a length or a size ("7 days in Japan", "30 year mortgage"), not a count of list items. */
const UNIT =
  "(?:(?:second|minute|hour|day|night|week|month|year|mile|pound|dollar|degree|bedroom|calorie|metre|meter|rep)s?|km|kg|lbs?|percent|feet|foot|inch|inches|bed|step|ingredient|person|word|page|part|under|over|push|and|out|or|vs|to|in)\\b";
const NUMBERED = new RegExp(`^\\d{1,3}\\s+(?!${UNIT})`, "i");
const SAYS_BEST = /^(?:what(?:'s| is| are) )?(?:the\s+)?(?:\d{1,3}\s+)?(?:best(?! (?:practices?|buy|of)\b)|top)\s/i;
const VERSUS = /\s+(?:vs\.?|versus|compared (?:to|with))\s+/i;
/** Where the last option of a comparison ends and its qualifier starts ("Obsidian for students"). */
const QUALIFIER = /\s*[:,(]\s*|\s+(?:for|in|on|when|which|who)\s+/i;
/** A leading -ing word followed by one of these is a task ("setting up", "building a"), not a noun ("hosting providers"). */
const GERUND_TASK = /^([A-Za-z]{2,14})ing\s+((?:a|an|the|your|my|up|out|off|down|from|to|with|started|rid)\s.+)$/i;
const FRAMES = [
  /^(?:what(?:'s| is| are| does)|hands[- ]on (?:with|review(?: of)?):?|understanding|introducing|announcing|about)\s+/i,
  /^(?:(?:a|an|the)\s+)?(?:(?:complete|quick|short|simple|practical|plain|beginner'?s)\s+)?(?:guide|introduction|intro|primer)\s+to\s+/i,
  /^(?:the\s+)?(?:\d{1,3}\s+)?(?:best(?! (?:practices?|buy|of)\b)|top)\s+(?:\d{1,3}\s+)?/i,
  NUMBERED,
  /^(?:review|case study)(?:\s+of|:)?\s+/i,
];
const FRAME_TAIL = /(?:(?<!\b(?:code|peer|performance|literature|design|security|request|annual|year in))\s+review(?:ed)?|\s+(?:explained|hands[- ]on|tutorial|case study|definition|meaning|means?))$/i;
/** Verbs a how-to topic can start with when the caller left out "how to". */
const TASK_VERBS = new Set(
  "add automate back bake build calculate change check choose clean configure connect convert cook create cut debug delete deploy design draw edit enable export find fix generate get grow host import improve increase install integrate launch learn make measure migrate monitor optimize pick plan publish reduce remove reset restore run save scale schedule secure send set ship speed start test track train tune turn update upgrade use write".split(
    " ",
  ),
);

const BEFORE_PREPOSITION = /\s+(?:for|in|on|with|at|of|to|from|that|when|without|about)\s+/i;

/** The noun a phrase is built on: "mistakes" in "common mistakes in a migration". */
function headNoun(thing: string): string {
  return thing.split(BEFORE_PREPOSITION)[0].split(" ").pop() ?? "";
}

/** Lists of these are read, not chosen from, so they get their own titles and item shape. */
const ADVICE =
  /^(tip|way|idea|example|reason|mistake|thing|lesson|practice|habit|question|myth|fact|sign|rule|trick|principle|step|cause|symptom|benefit|risk|flag|secret|hack|misconception|stage|type|kind|difference|factor|problem|challenge|trend|prediction|story|quote|error|pitfall|excuse|change|skill|warning|truth|clue|red flag)(?:s|ies)$/i;

/** One item of an advice list: the first such noun before any preposition, so "mistakes first-time buyers make" is about mistakes. */
function adviceNoun(bare: string): string {
  for (const word of bare.split(BEFORE_PREPOSITION)[0].split(" ")) {
    const match = /^stories$/i.test(word) ? ["", "story"] : ADVICE.exec(word);
    if (match) return match[1].toLowerCase();
  }
  return "";
}

/** Words that end in s and take a singular verb. */
const SINGULAR_S = new Set(
  "lens canvas gas atlas series news species kubernetes postgres windows rails jenkins aws sms gps ios macos dns https analytics economics physics mathematics maths politics logistics statistics athletics gymnastics robotics genetics ethics diabetes rabies measles christmas texas paris wales".split(" "),
);
const IRREGULAR_PLURAL = /^(?:people|children|women|men|feet|teeth|geese|mice)$/;

function isPlural(thing: string): boolean {
  const last = headNoun(thing);
  if (/^[A-Z]{2,}s$/.test(last) || IRREGULAR_PLURAL.test(last)) return true;
  return last === last.toLowerCase() && last.length > 3 && /s$/.test(last) && !/(?:ss|us|is)$/.test(last) && !SINGULAR_S.has(last);
}

/** A verb that makes the topic a sentence: "is opening", "won't", "should". */
const FINITE = /\b(?:is|are|was|were|am|has|have|had|does|did|do|can|cannot|could|should|would|will|must|might|keeps?|gets?|got)\b|n['\u2019]t\b|['\u2019](?:re|ll|ve|d|m)\b/i;
/** Words that show the topic is more than a noun and its preposition, whether or not the verb is known. */
const NOT_A_PHRASE =
  /\b(?:i|we|you|they|he|she|it|my|our|your|who|that|which|every|everyone|nobody|because|if|while|when|although|but|so|than|not|never|no|too|out|vs|versus|may|need|needs|want|wants|hate|love|like|make|made|cut|hit|put|set|buy|bought|sell|sold|take|took|give|gave|eat|drink|use|help|hurt|kill|drive|raise|lose|lost|win|won|grew|fell|rose|broke|went|came|ran|left|kept|beat|beats)\b|[:,;?!"()/%]/i;
/** Nouns that name a process or a quality and need no article, so "How ... works" is English. */
const MASS_NOUN =
  /^(?!(?:application|station|nation|vacation|celebration|invitation|question|section|location|destination|organi[sz]ation|corporation|conversation|presentation|reservation|foundation|election|collection|edition|condition|position|option|solution|mention|reception|exhibition|competition|combination|expression|reaction|function|action|auction|motion|notion|portion|caption|publication|transaction)$)(?:[a-z]{3,}tion|[a-z]*(?:ability|ibility)|(?:cyber)?security|electricity|gravity|liquidity|connectivity|productivity|elasticity|caching|hosting|marketing|pricing|lending|budgeting|banking|testing|engineering|training|hashing|indexing|streaming|routing|networking|monitoring|programming|computing|sharding|logging|accounting|farming|billing|composting|insurance|analytics|robotics|genetics|logistics|encryption|compression|photosynthesis)$/i;
/** Plurals that do something, so "How ... work" is a fair question to ask of them. */
const MECHANISMS = /^(?:funds|loans|mortgages|databases|engines|pumps|batteries|transformers|cookies|tokens|networks|taxes|bonds|pensions|vaccines|replicas|containers|queues|webhooks|hooks|embeddings|indexes|algorithms|auctions|panels|locks|sensors|fridges|microwaves|magnets|tides|elections|passkeys)$/;
/** Names that need no article. Any other capital at the start of a topic may be a name or only the first word, and the two cannot be told apart. */
const KNOWN_NAMES = new Set("postgres postgresql mysql redis docker kubernetes python java javascript typescript rust react angular vue svelte node linux windows google microsoft slack notion stripe shopify github terraform kafka mongodb bluetooth bitcoin ethereum wordpress nginx".split(" "));

const isName = (word: string) => KNOWN_NAMES.has(word.toLowerCase()) || /^[A-Z][A-Z0-9]{1,6}$/.test(word) || /^[A-Za-z][a-z]*[A-Z]/.test(word);

/** A word in s before the last noun is more often a verb than a plural: "hurts juniors", "cats need". */
function mayHideVerb(thing: string): boolean {
  const words = thing.split(BEFORE_PREPOSITION)[0].split(" ").slice(0, -1);
  return words.some((word) => /[^siu]s$/.test(word) && !SINGULAR_S.has(word.toLowerCase()) && !/^(?:sales|sports|children's|women's|men's)$/i.test(word));
}

/**
 * True when the phrase can be the subject of "How ... works". There is no
 * parser here, so it says yes only to shapes it knows (a process noun, a
 * mechanism in the plural, a name) and no to everything else.
 */
function readsAsNoun(thing: string, firstWordIsSafe: boolean): boolean {
  const words = thing.split(" ");
  if (words.length > 5 || FINITE.test(thing) || NOT_A_PHRASE.test(thing) || /\sfor\s/i.test(thing)) return false;
  if (/^[A-Z]/.test(words[0]) && !firstWordIsSafe && !isName(words[0])) return false;
  if (mayHideVerb(thing)) return false;
  const phrase = thing.split(BEFORE_PREPOSITION)[0].split(" ");
  const last = phrase[phrase.length - 1];
  return MASS_NOUN.test(last) || MECHANISMS.test(last) || (phrase.length === 1 && isName(last));
}

/** Something that is not working. The verb must end the phrase or be followed by where or when, so "not raising rates" is not one. */
const PROBLEM = new RegExp(
  `^\\S.*?(?:(?<!\\b(?:for|about|of|why|or|and|from|by))\\snot [a-z]+ing|\\s(?:won['\u2019]t|will not) (?:work|TASK)|\\s(?:doesn['\u2019]t|does not|don['\u2019]t|can['\u2019]t|cannot) (?:TASK)|\\skeeps? (?:FAULT)|\\s(?:FAULT)|\\sturning (?:yellow|brown|black|white|green|sour|red)|\\s(?:stuck|broken))(?=$| (?:in|on|at|from|under|after|when|during|with|while|overnight)\\b)`
    .replaceAll("TASK", "start|turn on|load|open|close|charge|connect|rise|boot|print|sync|drain|spin|heat|heat up|light|ignite|install|update|respond|flush|dry|shut")
    .replaceAll("FAULT", "leaking|overheating|crashing|freezing|failing|dripping|buzzing|flickering|smoking|shaking|peeling|cracking|squeaking|sticking|wilting|rattling|disconnecting|restarting|beeping|tripping|buffering|clogging|jamming"),
  "i",
);

/** "Setting up a replica" names the task "set up a replica": the verb behind a leading -ing word, when it is one a how-to starts with. */
function taskFromGerund(topic: string): string {
  const match = GERUND_TASK.exec(topic);
  if (!match) return "";
  const stem = match[1].toLowerCase();
  const verb = [stem, `${stem}e`, stem.slice(0, -1)].find((candidate) => TASK_VERBS.has(candidate));
  return verb ? `${verb} ${match[2]}` : "";
}

/** The words a title should quote: "what does idempotent mean", "hygge definition" and "the meaning of hygge" are all about one term. */
function termOf(typed: string): string {
  const match = /^what does (.{2,}) mean$/i.exec(typed) ?? /^(?:what(?:'s| is) )?(?:the )?(?:meaning|definition) of (.{2,})$/i.exec(typed) ?? /^(.{2,}?),? (?:definition|meaning|explained)$/i.exec(typed);
  return match && !CLAUSE_LEAD.test(match[1]) ? match[1] : typed;
}

/** "Recipe for banana bread" and "banana bread recipe", but not a recipe app or a recipe for disaster. */
const RECIPE = /^(?:(?:an?|the|my|our|easy|simple|quick|best) ){0,3}recipe (?:for|to make) (?!(?:disaster|success|failure|trouble|chaos|happiness|growth)\b)(\S.*)$|^(?!(?:how|why|what|when|where|is|are|write|writing)\b)(\S.*?) recipe(?=$|[:,(]| (?:for|with|without|in|from|using)\b)(?! for (?:disaster|success|failure|trouble|chaos|happiness|growth)\b)(.*)$/i;
/** Dishes named after a place or a person keep their capital. */
const DISH_NAME = /(?:ish|ese|[iae]an)$|^(?:French|Greek|Thai|Welsh|Dutch|Czech|Swiss|Caesar|Victoria|Yorkshire|Christmas|Easter|Bakewell|Basque|Waldorf|Eton)$/;

/** What the cook makes: "make banana bread". Empty when the topic is not a recipe. */
function dishTask(topic: string): string {
  const match = RECIPE.exec(topic);
  if (!match) return "";
  const dish = strip(squash(match[1] ?? `${match[2]}${match[3]}`)).replace(/^(?:an?|the)\s+/i, "");
  const first = dish.split(" ", 1)[0];
  const lower = /^[A-Z][a-z]+$/.test(first) && !DISH_NAME.test(first);
  return `make ${lower ? first.toLowerCase() + dish.slice(first.length) : dish}`;
}

/** "Things to do", "places to eat": the reader picks one, so these are not advice. */
const PICK_LEAD = /^(?:(?!to\b)[\w'-]+ ){0,3}(?:things|places|spots|activities) to (?:do|see|eat|visit|try|buy|go|stay|drink|shop|explore|watch|play|work|swim|hike|camp)\b/i;

function readSubject(input: Plan, format: Format): Subject {
  const typed = tidy(input.topic).replace(/[\s?.!:;,]+$/, "");
  const topic = termOf(typed);
  const count = Number(new RegExp(`^(?:the\\s+)?(?:top\\s+|best\\s+)?(\\d{1,3})\\s+(?!${UNIT})`, "i").exec(topic)?.[1] ?? NaN);
  const between = /\bdifference between (.+?) and (.+)$/i.exec(topic);
  const asked = TASK_LEAD.exec(topic)?.[1] ?? "";
  const clause = !asked && CLAUSE_LEAD.test(topic);
  // "Is it cheaper to rent vs buy" is one question, not two things with names.
  const parts = between ? [between[1], between[2]] : clause || asked ? [topic] : topic.split(VERSUS);
  const named = parts.slice(0, 6).map((part, i) => lead(i === 0 ? midSentence(strip(part).split(/:\s+/).pop() ?? part) : part.split(QUALIFIER)[0], 32)).filter(Boolean);
  const sides = parts.length >= 2 && named.length >= 2 ? named : null;

  const lowered = topic.charAt(0).toLowerCase() + topic.slice(1);
  const gerund = asked ? "" : taskFromGerund(topic);
  const stripped = strip(topic);
  const thing = clause || gerund ? lowered : midSentence(stripped);
  const bare = thing.replace(/^(?:a|an|the)\s+/i, "");
  // "What is a read replica" has a verb only in its frame.
  const statement = !clause && !asked && FINITE.test(stripped.replace(PICK_LEAD, " ").replace(/\bto (?:do|get|keep|have)\b/gi, " "));
  const verbFirst = TASK_VERBS.has(topic.split(" ")[0].toLowerCase()) && !statement;
  const dish = format === "how_to" && !asked ? dishTask(topic) : "";
  const task = asked || gerund || dish || (format === "how_to" && verbFirst ? lowered : "");

  const verb = clause ? "" : (/^what(?:'s| (is|are))\s/i.exec(topic)?.[1] ?? (/^what's\s/i.test(topic) ? "is" : "")).toLowerCase();
  const plain = !clause && !statement && !sides && !NOT_A_PHRASE.test(thing);
  const defined = Boolean(verb) && plain && !SAYS_BEST.test(topic);
  const plural = verb ? verb === "are" : isPlural(thing);
  const capitals = thing.split(" ").filter((word) => !/^(?:of|the|and|for|a|to|in)$/.test(word));
  const product = plain && !/\sfor\s/i.test(thing) && !mayHideVerb(thing) && (isPlural(thing) || /^the\s/.test(thing) || isName(bare.split(" ")[0]) || (capitals.length > 1 && capitals.every((word) => /^[A-Z0-9]/.test(word))));
  return {
    asked: typed,
    topic,
    task,
    recipe: Boolean(dish),
    thing,
    bare,
    sides,
    clause,
    yesNo: clause && YES_NO_LEAD.test(topic),
    question: clause && QUESTION_LEAD.test(topic) && !topic.includes("?"),
    amount: clause && AMOUNT_LEAD.test(topic),
    // "Best things to do in Rome" are places to pick between. "5 things nobody tells you" are not.
    advice: (SAYS_BEST.test(topic) && /^things\b/i.test(bare)) || PICK_LEAD.test(bare) ? "" : adviceNoun(bare),
    plural,
    count: count >= 2 && count <= 100 ? count : null,
    best: SAYS_BEST.test(topic),
    defined,
    fluent: defined || (!clause && !sides && !task && readsAsNoun(thing, stripped !== topic)),
    product,
    statement,
    problem: !clause && !task && PROBLEM.test(topic),
  };
}

/**
 * Sets words off from a topic that is quoted whole. This is what keeps the
 * brief in plain English for a topic of any shape: nothing is built into it. A
 * question keeps its mark and starts a new sentence, and a topic with a colon
 * of its own gets brackets instead of a second colon.
 */
function setOff(s: Subject, rest: string, topic = s.topic): string {
  if (s.question) return `? ${cap(rest)}`;
  return /[:?]/.test(topic) ? ` (${rest})` : `: ${rest}`;
}

/** The topic followed by a question about it. */
function askOf(s: Subject, ask: string, topic = s.topic): string {
  const about = cap(lead(topic, 110));
  if (s.question) return `${about}? ${cap(ask)}`;
  return /[:?]/.test(about) ? `${about}. ${cap(ask)}` : `${about}: ${ask}`;
}

/** The topic as a list is named: with "best" only when the caller said it. */
const listName = (s: Subject) => (s.best ? `best ${s.bare}` : s.bare);

/** Everyday words that open a topic with a capital only because they come first. Any other capital may be a name, so it is kept. */
const PLAIN_OPENERS = new Set(
  "a an the affiliate air api baby best bike bread business car cat cheap child cloud code cold color colour container content cookie customer data database daily design digital dog electric email employee fast free freelance garden gas good heat healthy home index indoor inbound interest landing local long machine making marketing meal mobile modern monthly mortgage new office online open organic paid personal petrol plant product project prompt public remote running sales search server short simple small social software solar sourdough static strength team technical user vector video virtual web weekly weight working writing".split(" "),
);

function midSentence(phrase: string): string {
  const first = phrase.split(" ", 1)[0];
  // "Renting" and "Inflation" are words, not names. The few names that end the same way are kept.
  const word = /^[A-Z][a-z]+(?:ing|ation)$/.test(first) && !/^(?:Spring|Bing|Boeing|Beijing|Ring|Sterling|King|Notion)$/.test(first);
  // "Podcasts for founders": a plural that opens such a phrase is a plain noun.
  const plural = /^[A-Z][a-z]{2,}s (?:for|to|in|near|under) /.test(phrase) && !SINGULAR_S.has(first.toLowerCase());
  return (word || plural || PLAIN_OPENERS.has(first.toLowerCase())) && first === cap(first.toLowerCase()) ? first.toLowerCase() + phrase.slice(first.length) : phrase;
}

/** The topic without the words that only frame it ("a guide to", "best", "review"). */
function strip(topic: string): string {
  let text = topic;
  for (const frame of FRAMES) text = text.replace(frame, "");
  return text.replace(FRAME_TAIL, "") || topic;
}

/* -------------------------------------------------------------------------- */
/* plan_post: format                                                           */
/* -------------------------------------------------------------------------- */

/** Topic wording that points at a format, most specific first. `reads` finishes the sentence "which reads as ...". */
const FORMAT_SIGNALS: { format: Format; pattern: RegExp; reads: string }[] = [
  { format: "comparison", pattern: /\b(?:vs\.?|versus|compared (?:to|with)|difference between|alternative to)(?=\s|$)/i, reads: "a comparison: the reader is choosing between options" },
  { format: "how_to", pattern: RECIPE, reads: "a recipe: the reader wants the ingredients and the steps" },
  { format: "list", pattern: /^(?!(?:how|why)\b).*\balternatives to\b|^(?!(?:how|why)\b).*\S alternatives(?=$| (?:for|in)\b)/i, reads: "a list: the reader wants several options and why each made the cut" },
  { format: "how_to", pattern: /^how (?:to|do i|do you|can i|can you)\b|^(?:what(?:'s| is) )?(?:the )?best way to\b|\bstep[- ]by[- ]step\b|\btutorial\b/i, reads: "a how-to: the reader wants steps they can follow" },
  { format: "case_study", pattern: /\bcase study\b|^how (?:we|i)\b|\b(?:lessons from|what (?:i|we) learned)\b|\bpost[- ]?mortem\b/i, reads: "a case study: one team's account of what it did and what happened" },
  // "review" counts only as the last word or the frame, and never in "code review" or its kin, which name a practice.
  { format: "review", pattern: /(?<!\b(?:code|peer|performance|literature|design|security|request|annual|year in) )\breview(?:ed)?$|^review(?:ing)?\s+of\b|\breview:|\bhands[- ]on\b|\bworth it\b/i, reads: "a review: the reader wants a first-hand verdict" },
  { format: "list", pattern: new RegExp(`${NUMBERED.source}[a-z]+|${/\b(?:top|best)\s+\d{1,3}\b|^(?:what(?:'s| is| are) )?(?:the\s+)?best (?!time\b|day\b|age\b|size\b|temperature\b)|\b\d{1,3} (?:ways|tips|tools|ideas|examples|reasons|mistakes|things|lessons)\b/.source}`, "i"), reads: "a list: the reader wants several options and why each made the cut" },
  { format: "glossary", pattern: new RegExp(`^what(?:'s| is| are)\\s+(?!${NOT_A_TERM})${/(?!new\b|next\b|(?:the |some )?(?:[a-z]{2,14} )?(?:best|fastest|cheapest|easiest|right|most|point|costs?|prices?|benefits|advantages|disadvantages|pros|causes?|symptoms|signs|types|kinds|risks?|effects?|impact|history|state|future|role|purpose|importance|limits|differences)\b)|^what does\b.{0,160}\bmean\b|\bmeaning of\b|\bdefinition\b|\bglossary\b/.source}`, "i"), reads: "a glossary entry: the reader wants one term defined" },
  { format: "news", pattern: /^(?:announcing|introducing|launching)\b|\b(?:announce[sd]|launche[sd]|release[sd]|now available|changelog|what'?s new|what is new)\b|\bv\d+(?:\.\d+)+\b/i, reads: "news: something changed and readers need to know what" },
  { format: "opinion", pattern: /^why (?:i|we|you should|you shouldn'?t)\b|\b(?:opinion|unpopular|overrated|is dead|the case (?:for|against)|stop (?:using|doing)|myth)\b/i, reads: "an opinion piece: an argued position" },
  { format: "explainer", pattern: /^(?:why|how (?:does|do))\b|\bexplain(?:ed|er)?\b|\bguide to\b|\bintroduction to\b|\boverview\b|\bbasics\b/i, reads: "an explainer: the reader wants to understand how or why" },
  { format: "list", pattern: /\b(?:tips|ideas|examples|mistakes|best practices|ways)\b(?=\s(?:for|to|in|of|when|with|from)\b|$)/i, reads: "a list: the reader wants several items they can act on" },
];

const PICKS =
  "podcasts|books|audiobooks|apps|tools|gifts|presents|games|toys|movies|films|shows|songs|newsletters|courses|plugins|extensions|templates|fonts|recipes|snacks|meals|dishes|drinks|cocktails|exercises|stretches|workouts|hobbies|jobs|careers|shoes|boots|laptops|phones|headphones|cameras|desks|chairs|mattresses|backpacks|plants|flowers|breeds|vitamins|supplements|hustles|outfits|names|destinations|websites";
const PLACES = "restaurants|cafes|bars|pubs|hotels|hostels|museums|galleries|parks|playgrounds|beaches|hikes|walks|trails|campsites|villages|towns|markets|shops|bakeries|breweries|attractions|getaways|gyms";
/** Things a reader picks between, followed by who or where they are for. */
const PICKED = new RegExp(`^(?:[\\w'-]+ ){0,4}?(?:(?:${PICKS}) (?:for|under)|(?:${PLACES}) (?:for|in|near|around|under)|recipes(?=$| (?:with|without|from|in)\\b))(?=$|\\s)`, "i");
/** Plurals that are explained or looked up, not picked from: "interest rates for savers". */
const EXPLAINED = /^(?:rates|rules|laws|costs|prices|fees|requirements|deadlines|guidelines|standards|instructions|odds|basics|joins|indexes|types|classes|permissions|migrations|transactions|microservices|visas)$/i;
/** An action, not a thing: "choosing shoes for flat feet". */
const DOING = /^(?:choosing|picking|making|building|writing|designing|buying|selling|finding|creating|testing|publishing|developing|marketing|recording|planning|wrapping|giving|getting|using)$/i;

/** The words that make a topic with no other signal a roundup, or "" when it is not one. */
function picksIn(topic: string): string {
  const first = topic.split(" ", 1)[0].toLowerCase();
  if (TASK_LEAD.test(topic) || CLAUSE_LEAD.test(topic) || TASK_VERBS.has(first) || DOING.test(first) || FINITE.test(topic.replace(PICK_LEAD, ""))) return "";
  const known = PICK_LEAD.exec(topic) ?? /^(?:[\w'-]+ ){0,3}things to [a-z]+/i.exec(topic) ?? PICKED.exec(topic);
  if (known) return known[0];
  // "<plural noun> for <people>".
  const match = /^((?:[\w'-]+ ){0,3}[\w'-]+) for ((?:[\w'-]+ ){0,3}[\w'-]+)$/i.exec(topic);
  if (!match || NOT_A_PHRASE.test(match[1]) || mayHideVerb(match[1])) return "";
  const head = headNoun(match[1]).toLowerCase();
  if (!isPlural(head) || MECHANISMS.test(head) || EXPLAINED.test(head) || /^(?:beginners|dummies|newcomers)$/i.test(match[2])) return "";
  return isPlural(headNoun(match[2]).toLowerCase()) || /\b(?:kids|children|women|men|people)$/i.test(match[2]) ? match[0] : "";
}

const FORMAT_BY_GOAL: Record<Goal, Format> = { rank: "explainer", answer: "explainer", convert: "explainer", announce: "news", teach: "how_to" };

function pickFormat(input: Plan): { format: Format; why: string } {
  const topic = tidy(input.topic);
  const signal = FORMAT_SIGNALS.find((entry) => entry.pattern.test(topic));
  const said = signal ? squash(signal.pattern.exec(topic)?.[0] ?? "").toLowerCase() : "";
  if (input.format) {
    const differs = signal && signal.format !== input.format;
    return {
      format: input.format,
      why: differs
        ? `You asked for ${input.format}. The topic says "${said}", which reads as ${signal.reads}. Pass format: "${signal.format}" if that fits better.`
        : `You asked for ${input.format}.`,
    };
  }
  if (signal) return { format: signal.format, why: `The topic says "${said}", which reads as ${signal.reads}. Pass format to override.` };
  if (taskFromGerund(topic)) {
    return { format: "how_to", why: `The topic opens with "${topic.split(" ")[0].toLowerCase()}", which reads as a how-to: the reader wants steps they can follow. Pass format to override.` };
  }
  const picks = input.goal === "announce" ? "" : picksIn(topic);
  if (picks) return { format: "list", why: `The topic says "${picks.toLowerCase()}", which reads as a list: the reader wants several options and why each made the cut. Pass format to override.` };
  const format = FORMAT_BY_GOAL[input.goal];
  return { format, why: `No word in the topic points at a format, so the default for goal "${input.goal}" is used: ${format}. Pass format to override.` };
}

/* -------------------------------------------------------------------------- */
/* plan_post: titles, slug, questions                                          */
/* -------------------------------------------------------------------------- */

/** One working title: the frame around the topic, the angle it takes, and a shorter suffix for a topic too long for the first. */
type TitleRow = readonly [prefix: string, core: string, suffix: string, angle: string, tight?: string];

/**
 * Builds one title around the topic. The whole topic is kept when it fits,
 * with the shorter suffix if that is what it takes. Failing that the topic
 * ends at a clean break, and only then is it cut at a word.
 */
function fit([prefix, core, suffix, , tight = suffix]: TitleRow): string {
  const room = (tail: string) => TITLE_MAX - prefix.length - tail.length;
  for (const tail of [suffix, tight]) if (core.length <= room(tail)) return cap(`${prefix}${core}${tail}`);
  for (const tail of [suffix, tight]) {
    const lead = cleanCut(core, room(tail));
    if (lead) return cap(`${prefix}${lead}${tail}`);
  }
  return cap(`${prefix}${shorten(core, room(tight))}${tight}`);
}

/** What a news topic is about, without the word that only announces it. */
function eventOf(topic: string): string {
  return topic.replace(/^(?:introducing|announcing|launching|what(?:'s| is) new (?:in|with)|what(?:'s| is) new:?)\s+/i, "") || topic;
}

/** A list of many terms, not one term to define. */
const GLOSSARY_OF = /\b(?:glossary|terms|jargon)\b/i;

/** Titles that hold for a topic of any shape, because each one only follows it. */
function plainTitles(s: Subject): TitleRow[] {
  const off = (rest: string) => setOff(s, rest);
  if (s.problem) {
    return [
      ["", s.topic, off("causes and fixes"), "Promises the cause and the fix. The post must give both."],
      ["", s.topic, off("what to check first"), "For readers with the problem in front of them right now."],
      ["", s.topic, off("the short answer"), "For readers who want the answer before the detail."],
      ["", s.topic, off("what fixed it for me"), "First-hand. Use it only if you had the problem and fixed it."],
      ["", s.topic, off("how to stop it coming back"), "For readers who have fixed it before.", off("how to stop it")],
    ];
  }
  return [
    ["", s.topic, s.question ? "?" : "", "The subject in the reader's own words."],
    ["", s.topic, off("the short version"), "For readers who want the point before the detail."],
    ["", s.topic, off("what to know first"), "For readers who are new to it."],
    s.statement ? ["", s.topic, off("what it means for you"), "For readers who want to know if it affects them.", off("who it affects")] : ["", s.topic, off("what matters most"), "Promises one main point. The post must name it."],
    ["", s.topic, off("questions and answers"), "Promises answers to what readers ask. Use only questions you confirmed.", off("your questions")],
  ];
}

/** A list of things to choose between, such as apps. Books "every founder should read" are named by a sentence, so they are quoted instead. */
function picksBetween(s: Subject): boolean {
  return !s.advice && !s.clause && !s.sides && !s.statement && !NOT_A_PHRASE.test(s.bare.replace(PICK_LEAD, "")) && !mayHideVerb(s.bare) && (s.best || s.plural);
}

function titleRows(format: Format, s: Subject): TitleRow[] {
  const them = s.plural ? "they" : "it";
  const is = s.plural ? "are" : "is";
  const off = (rest: string, topic?: string) => setOff(s, rest, topic);
  switch (format) {
    case "how_to":
      if (!s.task) {
        return [
          ["", s.topic, off("step by step"), "Promises numbered steps. Keep it only if the post has them."],
          ["", s.topic, off("the steps"), "The plain version of the same promise."],
          ["", s.topic, off("steps, checks and fixes"), "Names what the post delivers: the steps, the check that it worked and the fixes for common errors.", off("steps and fixes")],
          ["", s.topic, off("what worked for me"), "First-hand. Use it only if you ran the steps yourself.", off("my notes")],
          ["", s.topic, off("mistakes to avoid"), "Leads with the errors readers fear. The post must name them."],
        ];
      }
      return [
        ["How to ", s.task, "", "The plain task, worded the way people search."],
        ["How to ", s.task, ", step by step", "Promises numbered steps. Keep it only if the post has them.", ": the steps"],
        ["", s.task, ": steps, checks and fixes", "Names what the post delivers: the steps, the check that it worked and the fixes for common errors.", ": steps and fixes"],
        ["How to ", s.task, ": what worked for me", "First-hand. Use it only if you ran the steps yourself.", ": my notes"],
        ["", s.task, " without the common mistakes", "Leads with the errors readers fear. The post must name them.", ": mistakes to avoid"],
      ];
    case "list": {
      const name = listName(s);
      const first: TitleRow = [s.count ? `${s.count} ` : "", name, s.question ? "?" : "", s.count ? "The plain list title, with the number the topic gave." : "The plain list title. Add a number only when the list is final."];
      if (s.advice) {
        return [
          [first[0], s.bare, first[2], first[3]],
          ["", s.bare, off("the short version"), "For readers who want the list before the detail. Put every item in the first screen."],
          ["", s.bare, off("the one that matters most"), "Promises the one item to act on first. The post must name it.", off("where to start")],
          ["", s.bare, off("what I learned"), "First-hand. Use it only if the items come from your own work."],
          ["", s.bare, off("a real example of each"), "Promises one real case per item, not only the item.", off("with examples")],
        ];
      }
      if (!picksBetween(s)) {
        return [
          s.count ? first : ["", s.topic, s.question ? "?" : "", "The subject in the reader's own words."],
          ["", s.topic, off("the short version"), "For readers who want the list before the detail. Put every item in the first screen."],
          ["", s.topic, off("where to start"), "Promises the one item to begin with. The post must name it."],
          ["", s.topic, off("my list and why"), "First-hand. Use it only if the items come from your own experience.", off("my list")],
          ["", s.topic, off("the full list"), "For readers who want everything in one place."],
        ];
      }
      return [
        first,
        ["", name, ", compared", "Promises a side by side view. Keep it only if the post has a table."],
        ["", name, ": how to choose", "For readers who want the criteria more than the list."],
        ["", name, ": my shortlist and why", "First-hand. Use it only if you tried each item.", ": my shortlist"],
        ["", name, ": what each one is best for", "Sorts the items by who they fit.", ": best for whom"],
      ];
    }
    case "comparison": {
      if (!s.sides) {
        return [
          ["", s.topic, s.question ? "?" : "", "The matchup, worded the way the reader would."],
          ["", s.topic, off("which should you pick?"), "Promises a verdict. The post must give one.", off("which one?")],
          ["", s.topic, off("the differences that matter"), "For readers who know the options and want the short list of differences.", off("key differences")],
          ["", s.topic, off("how to choose"), "Frames it as a decision and promises criteria."],
          ["", s.topic, off("what I found using each"), "First-hand. Use it only if you used every option.", off("my findings")],
        ];
      }
      const pair = s.sides.join(" vs ");
      return [
        ["", s.topic.length <= TITLE_MAX ? s.topic : pair, "", "The plain matchup, worded the way people search."],
        ["", pair, ": which should you pick?", "Promises a verdict. The post must give one.", ": which one?"],
        ["", pair, ": the differences that matter", "For readers who know the options and want the short list of differences.", ": key differences"],
        ["", joinList(s.sides, "or"), "? How to choose", "Frames it as a decision and promises criteria."],
        ["", pair, s.sides.length === 2 ? ": what I found using both" : ": what I found using each", "First-hand. Use it only if you used every option.", ": my findings"],
      ];
    }
    case "explainer":
      if (s.clause) {
        return [
          ["", s.thing, s.question ? "?" : "", s.question ? "The question as the reader asks it." : "The subject in the reader's own words."],
          ["", s.thing, off("the short answer"), "For readers who want the answer before the detail."],
          ["", s.thing, off("what the evidence says"), "Promises evidence. The post must link it.", off("the evidence")],
          s.yesNo ? ["", s.thing, "? How to decide", "Promises criteria the reader can apply to their own case."] : ["", s.thing, off("what I found"), "First-hand. Use it only if you looked into it yourself."],
          ["", s.thing, off("a worked example"), "Promises an example. The post must walk through a real one.", off("an example")],
        ];
      }
      if (!s.fluent) return plainTitles(s);
      return [
        ["", s.thing, ", explained", "Promises an explanation in plain words."],
        ["How ", s.thing, s.plural ? " work" : " works", "Leads with the mechanism."],
        ["", s.thing, `: what ${them} ${is} and why ${them} ${s.plural ? "matter" : "matters"}`, "Covers the definition and the reason to care.", `: what ${them} ${is}`],
        ["A plain guide to ", s.thing, "", "For newcomers. Keep the post free of jargon."],
        ["", s.thing, ": a worked example", "Promises an example. The post must walk through a real one.", ": an example"],
      ];
    case "case_study":
      return [
        ["", s.topic, off("a case study"), "Says plainly what kind of post it is."],
        ["", s.topic, off("what we did and what happened"), "Promises the actions and the outcome.", off("what we did")],
        ["", s.topic, off("the numbers before and after"), "Promises real numbers. Keep it only if you can publish them.", off("the numbers")],
        ["", s.topic, off("lessons and mistakes"), "Leads with what went wrong and what you changed.", off("lessons")],
        ["", s.topic, off("what worked and what did not"), "Promises both sides of the result.", off("what worked")],
      ];
    case "news": {
      const event = eventOf(s.topic);
      return [
        ["", s.topic, s.question ? "?" : "", "The event itself as the headline."],
        ["", event, off("what changed", event), "For readers who want the difference."],
        ["", event, off("what it means for you", event), "For readers who want to know if it affects them.", off("who it affects", event)],
        ["", event, off("what to do now", event), "For readers who want the next step."],
        s.question || event.includes(":") ? ["", event, off("the latest", event), "Marks the post as an update."] : ["What is new: ", event, "", "Marks the post as an update."],
      ];
    }
    case "opinion":
      return [
        ["", s.topic, s.question ? "?" : "", "The claim, stated plainly."],
        ["", s.topic, off("the evidence"), "Promises proof. The post must show it."],
        ["", s.topic, off("what to do instead"), "Promises an alternative, not only a complaint.", off("do this instead")],
        ["", s.topic, off("my case and the best objection"), "Shows you have weighed the other side.", off("the best objection")],
        ["", s.topic, off("a second look"), "A calmer frame for the same claim."],
      ];
    case "glossary": {
      if (GLOSSARY_OF.test(s.topic)) return plainTitles(s);
      const term = s.fluent ? s.bare : s.topic;
      return [
        s.defined ? [`What ${is} `, s.thing, "?", "The question as people ask it."] : ["", term, off(s.fluent && s.plural ? "what they are" : "what it means"), "Promises a definition and nothing more."],
        ["", term, off("definition and examples"), "Promises a definition and at least one example.", off("definition")],
        ["", term, off("a definition in plain words"), "For newcomers. Keep the definition free of jargon.", off("in plain words")],
        ["", term, off("meaning, uses and examples"), "Covers what it means and where it is used.", off("meaning and uses")],
        ['What does "', term, '" mean?', "The other way people ask for a definition."],
      ];
    }
    case "review":
      if (s.clause || s.statement || s.advice || s.problem || s.sides || mayHideVerb(s.bare) || /[:?]/.test(s.topic)) {
        return [
          ["", s.topic, s.question ? "?" : "", "The subject in the reader's own words."],
          ["", s.topic, off("the verdict"), "Promises a verdict. The post must give one."],
          ["", s.topic, off("what I tested and found"), "First-hand. Use it only if you tested it yourself.", off("my tests")],
          ["", s.topic, off("strengths and limits"), "Promises both sides."],
          ["", s.topic, off("who it suits"), "Leads with fit instead of features."],
        ];
      }
      return [
        ["", s.bare, " review", "The plain review title, worded the way people search."],
        ["", s.bare, ` review: ${is} ${them} worth it?`, "Promises a verdict. The post must give one.", " review: worth it?"],
        ["", s.bare, " review: what I tested and found", "First-hand. Use it only if you tested it yourself.", " review: my tests"],
        ["", s.bare, " review: strengths and limits", "Promises both sides.", ": strengths and limits"],
        s.product ? ["Who should try ", s.thing, "?", "Leads with fit instead of features."] : ["", s.bare, ` review: who ${them} ${s.plural ? "suit" : "suits"}`, "Leads with fit instead of features."],
      ];
  }
}

const SLUG_SKIP = new Set(["a", "an", "the", "your"]);
const SLUG_DANGLING = new Set(["to", "for", "in", "on", "with", "from", "vs", "by", "at", "is", "are", "how", "why", "what", "when", "of", "and", "or", "not", "my"]);

/** Lower case words joined by hyphens, 60 characters at most, in the topic's own script, never ending on a word that needs the one cut off after it. */
function slugFor(text: string): string {
  const words = text
    .toLowerCase()
    .replace(/\bc\+\+/g, "cpp")
    .replace(/\b([cf])#/g, "$1sharp")
    .replace(/['\u2019]/g, "")
    .normalize("NFKD")
    .replace(/(\p{Script=Latin})\p{M}+/gu, "$1")
    .normalize("NFC")
    .replace(/[^\p{L}\p{M}\p{N}\s-]/gu, " ")
    .split(/[\s-]+/)
    .filter((word) => word && !SLUG_SKIP.has(word));
  const kept: string[] = [];
  let length = 0;
  for (const word of words) {
    const next = length + word.length + (kept.length ? 1 : 0);
    if (next > 60) break;
    kept.push(word);
    length = next;
  }
  if (kept.length < words.length) while (kept.length > 1 && SLUG_DANGLING.has(kept[kept.length - 1])) kept.pop();
  return kept.join("-") || words[0]?.slice(0, 60).replace(/[\ud800-\udbff]$/, "") || "post";
}

/**
 * Reader questions from fixed patterns. They are grammar, not search data,
 * which is why the reply tells the writer to confirm them. A topic that is
 * already a question gets fewer: "how much does it cost: what does it cost?"
 * is a question nobody asks.
 */
function questionsFor(format: Format, s: Subject): PlanPostOutput["questions"]["items"] {
  const asks = STATEMENT_ASKS[format] ?? (format === "list" && s.advice ? ADVICE_ASKS : null);
  if (asks) return QUESTION_PATTERNS.map((pattern, i) => ({ pattern, question: askOf(s, asks[i]) }));
  if (s.clause) {
    return [
      { pattern: "what", question: s.question ? `${cap(lead(s.topic, 110))}?` : askOf(s, "what is the short answer?") },
      { pattern: "how", question: askOf(s, "how can you tell in your own case?") },
      { pattern: "best_for", question: askOf(s, "who is the answer different for?") },
      { pattern: "mistakes", question: askOf(s, "what do people get wrong?") },
    ];
  }
  const replaced = replacedBy(s);
  if (s.recipe) {
    const task = lead(s.task, 70);
    return [
      { pattern: "what", question: `What do you need to ${task}?` },
      { pattern: "how", question: `How do you ${task}?` },
      { pattern: "mistakes", question: `What are common mistakes when you ${task}?` },
      { pattern: "time", question: `How long does it take to ${task}?` },
    ];
  }
  const texts = s.sides ? sideQuestions(s.sides) : replaced ? alternativeQuestions(lead(replaced, 40)) : s.task ? taskQuestions(lead(s.task, 70)) : null;
  if (texts) return QUESTION_PATTERNS.map((pattern, i) => ({ pattern, question: cap(texts[i]) }));
  if (format === "list" && picksBetween(s)) return listQuestions(s);
  if (format === "review" && s.product) return productQuestions(lead(s.thing, 70), s.plural);
  if (format === "review") {
    return [
      { pattern: "what", question: askOf(s, "is it worth it?") },
      { pattern: "cost", question: askOf(s, "what does it cost?") },
      { pattern: "best_for", question: askOf(s, "who does it suit?") },
      { pattern: "mistakes", question: askOf(s, "what are the downsides?") },
    ];
  }
  if (s.fluent) return nounQuestions(lead(s.thing, 70), s.plural);
  if (format === "list") {
    return [
      { pattern: "what", question: askOf(s, "which one should you start with?") },
      { pattern: "how", question: askOf(s, "how was the list chosen?") },
      { pattern: "best_for", question: askOf(s, "who is the list for?") },
      { pattern: "mistakes", question: askOf(s, "what is missing from the list?") },
    ];
  }
  if (s.problem) {
    return [
      { pattern: "what", question: askOf(s, "what causes it?") },
      { pattern: "how", question: askOf(s, "how do you fix it?") },
      { pattern: "mistakes", question: askOf(s, "what do people get wrong?") },
      { pattern: "time", question: askOf(s, "how long does a fix take?") },
    ];
  }
  return [
    { pattern: "what", question: askOf(s, "what should you know first?") },
    { pattern: "how", question: askOf(s, s.statement ? "what does it mean in practice?" : "what does it look like in practice?") },
    { pattern: "best_for", question: askOf(s, "who does this matter to?") },
    { pattern: "mistakes", question: askOf(s, "what do people get wrong?") },
  ];
}

/** What the reader wants to leave, when the topic asks for alternatives to it. */
function replacedBy(s: Subject): string {
  if (s.sides) return "";
  return (/\balternatives? to (.+)$/i.exec(s.topic) ?? /^(?:(?:free|paid|cheap|cheaper|good|better|affordable) )*(\S.*?) alternatives(?: (?:for|in)\b.*)?$/i.exec(s.bare))?.[1] ?? "";
}

const ADVICE_ASKS = ["which one matters most?", "what does each one look like in practice?", "what does it cost to get this wrong?", "which ones can you skip?", "who does this apply to?", "what do people get wrong?", "how long before you see a difference?"];

function listQuestions(s: Subject): PlanPostOutput["questions"]["items"] {
  const ask = (text: string) => askOf(s, text, listName(s));
  return [
    { pattern: "what", question: `What ${s.plural ? "are" : "is"} the best ${lead(s.bare, 70)}?` },
    { pattern: "how", question: ask("how do you choose?") },
    { pattern: "cost", question: ask(`what ${s.plural ? "do they" : "does it"} cost?`) },
    { pattern: "vs", question: ask("how do the top picks compare?") },
    { pattern: "best_for", question: ask(PICK_LEAD.test(s.bare) ? "which one should you start with?" : "which one suits a beginner?") },
    { pattern: "mistakes", question: ask("what do people get wrong when choosing?") },
  ];
}

function alternativeQuestions(current: string): string[] {
  return [
    `What are the alternatives to ${current}?`,
    `How do the alternatives to ${current} work differently?`,
    `How much do the alternatives to ${current} cost?`,
    `Alternatives to ${current}: which is best?`,
    `Who is each alternative to ${current} best for?`,
    `What are common mistakes when moving away from ${current}?`,
    `How long does it take to switch from ${current}?`,
  ];
}

/**
 * What to ask of a topic that is a sentence, not a noun phrase ("Node 24 is
 * now the default"). The question follows a colon, because building it into
 * the sentence does not give English. One entry per pattern, in pattern order.
 */
const STATEMENT_ASKS: Partial<Record<Format, string[]>> = {
  news: ["what changed?", "how do things work now?", "what does it cost?", "what is different from before?", "who is affected?", "what could go wrong?", "when does the change take effect?"],
  case_study: ["what was the problem?", "how was it done?", "what did it cost?", "what else was tried?", "who would this work for?", "what went wrong?", "how long did it take?"],
  opinion: ["what is the claim?", "how can you check it?", "what does it cost to get this wrong?", "what is the alternative?", "who does this apply to?", "what do people get wrong?", "how long does it take to change course?"],
};
/** The first side opens with a capital and no other side does, so it may be a name or only the first word typed. Sentences are then built around it, not through it. */
const unsureOfName = (sides: string[]) => /^[A-Z][a-z]/.test(sides[0]) && sides.slice(1).every((side) => !/^[A-Z]/.test(side));

function sideQuestions(sides: string[]): string[] {
  const all = joinList(sides, "and");
  const versus = sides.join(" vs ");
  const [a, b] = sides;
  const two = sides.length === 2;
  if (unsureOfName(sides)) {
    return [
      `${versus}: what is the difference?`,
      `${versus}: how do they differ in practice?`,
      `${versus}: which costs ${two ? "less" : "least"}?`,
      `${versus}: which is ${two ? "better" : "best"}?`,
      `${versus}: who should pick which?`,
      `${versus}: what do people get wrong when choosing?`,
      `${versus}: how long does it take to switch?`,
    ];
  }
  return [
    `What is the difference between ${all}?`,
    `How do ${all} differ in practice?`,
    two ? `Which costs less, ${a} or ${b}?` : `Which costs least: ${joinList(sides, "or")}?`,
    `${versus}: which is ${two ? "better" : "best"}?`,
    two ? `Who should pick ${a}, and who should pick ${b}?` : `${versus}: who should pick which?`,
    `What are common mistakes when choosing between ${all}?`,
    two ? `How long does it take to switch from ${a} to ${b}?` : `How long does it take to switch between ${all}?`,
  ];
}

function taskQuestions(task: string): string[] {
  return [
    `What do you need to ${task}?`,
    `How do you ${task}?`,
    `How much does it cost to ${task}?`,
    `What are the other ways to ${task}, and how do they compare?`,
    `Who should ${task}, and who should not?`,
    `What are common mistakes when you ${task}?`,
    `How long does it take to ${task}?`,
  ];
}

/** Questions about a process, a mechanism or a term. Nobody asks what inflation costs or who it is best for. */
function nounQuestions(thing: string, plural: boolean): PlanPostOutput["questions"]["items"] {
  return [
    { pattern: "what", question: `What ${plural ? "are" : "is"} ${thing}?` },
    { pattern: "how", question: `How ${plural ? "do" : "does"} ${thing} work?` },
    { pattern: "best_for", question: `Who needs to know about ${thing}?` },
    { pattern: "mistakes", question: `What do people get wrong about ${thing}?` },
  ];
}

/** Questions about something a reader could buy or try. */
function productQuestions(thing: string, plural: boolean): PlanPostOutput["questions"]["items"] {
  const does = plural ? "do" : "does";
  return [
    { pattern: "what", question: `What ${plural ? "are" : "is"} ${thing} like to use?` },
    { pattern: "cost", question: `How much ${does} ${thing} cost?` },
    { pattern: "vs", question: `How ${does} ${thing} compare with the alternatives?` },
    { pattern: "best_for", question: `Who ${plural ? "are" : "is"} ${thing} best for?` },
    { pattern: "mistakes", question: `What are the downsides of ${thing}?` },
  ];
}

/* -------------------------------------------------------------------------- */
/* plan_post: outline                                                          */
/* -------------------------------------------------------------------------- */

/** One outline row. `weight` is its share of the section word budget. Square brackets mark a slot only the writer can fill. */
type Row = readonly [heading: string, kind: "h2" | "h3", job: string, answer: string, evidence: string, weight: number];

const OWN_RUN = "The command, setting or screenshot from a run you did yourself.";
const SAME_MEASURE = "The same measure for every option: a number with a source, or a test you ran on each.";

function outlineRows(format: Format, s: Subject): Row[] {
  const T = lead(s.thing, 60);
  const B = lead(s.bare, 60);
  const V = lead(s.task, 60);
  const off = (rest: string) => setOff(s, rest, lead(s.topic, 60));
  /** The topic quoted whole, for headings that cannot build it into a sentence. */
  const X = cap(lead(s.topic, 60));
  const is = s.plural ? "are" : "is";
  const does = s.plural ? "do" : "does";
  switch (format) {
    case "how_to":
      if (s.recipe) {
        return [
          [`Ingredients to ${V}`, "h2", "List every ingredient with its amount, in the order it is used, then the pan or tool the recipe needs.", "What do I need?", "The amounts you used, and the number of servings they made.", 2],
          [`How to ${V}, step by step`, "h2", "Say how many steps there are and how long it takes, with the oven or hob setting.", `How do I ${V}?`, "A step count that matches the H3s under this heading, and a time you measured.", 1],
          ["Step 1: [the first action, verb first]", "h3", "One action per step: what to do, for how long, and what it should look like.", "What do I do first?", "A photo or note from a batch you made.", 3],
          ["Step 2: [the next action, verb first]", "h3", "Same shape as step 1. Add an H3 for every further step.", "What do I do next?", "A photo or note from a batch you made.", 3],
          ["Step 3: [the last action, verb first]", "h3", "End on the action that finishes the dish.", "What is the last thing to do?", "A photo or note from a batch you made.", 3],
          ["How to tell it is done", "h2", "Give one sign to look for, so the reader knows when to stop.", "How do I know it is done?", "The look, feel or temperature of the batch you made.", 2],
          ["Swaps, storage and common mistakes", "h2", "Name the swaps that work, how to keep it, and what goes wrong with the fix for each.", "Can I change or store it?", "Only swaps and storage times you tried or can link to a source.", 3],
        ];
      }
      return [
        [V ? `What you need before you ${V}` : "What you need before you start", "h2", "List every tool, version, account and permission, so nobody gets stuck halfway.", V ? `What do I need before I ${V}?` : "What do I need before I start?", "The exact versions and settings you used, each linked to its official page.", 2],
        [V ? `How to ${V}, step by step` : `${X}${off("step by step")}`, "h2", "Say in one or two sentences how many steps there are and what the reader has at the end.", V ? `How do I ${V}?` : "How do I do this?", "A step count that matches the H3s under this heading.", 1],
        ["Step 1: [the first action, verb first]", "h3", "One action per step: what to do, then what the reader should see.", "What do I do first?", OWN_RUN, 3],
        ["Step 2: [the next action, verb first]", "h3", "Same shape as step 1. Add an H3 for every further step.", "What do I do next?", OWN_RUN, 3],
        ["Step 3: [the last action, verb first]", "h3", "End on the action that finishes the task. Split any step that holds two actions.", "What is the last thing to do?", OWN_RUN, 3],
        ["How to check it worked", "h2", "Give one check and its expected result, so the reader knows they are done.", "How do I know it worked?", "The exact output, screen or number a working result shows.", 2],
        [V ? `Common errors when you ${V}` : "Common errors and fixes", "h2", "Name the errors people hit, with the cause and the fix for each.", "Why is it not working?", "Each error message word for word, with the fix you confirmed.", 3],
      ];
    case "list": {
      if (!picksBetween(s)) return adviceRows(s);
      const name = cap(lead(listName(s), 60));
      const shown = s.count && s.count <= 10 ? s.count : 3;
      const items: Row[] = Array.from({ length: shown }, (_, i) => [
        `${i + 1}. [Item name]: [who it is best for]`,
        "h2",
        i === 0
          ? "One numbered H2 per item, each with the same parts in the same order: what it is, who it fits, what it costs, one drawback, a link."
          : i === shown - 1 && shown !== s.count
            ? "Same parts as item 1. Add an H2 for every further item."
            : "Same parts as item 1, in the same order.",
        "What is this item and who is it for?",
        "First-hand detail for the item, or a link to the source of each fact.",
        3,
      ]);
      return [
        [`${name}: how this list was chosen`, "h2", "State the criteria before the list, so readers can judge the picks.", "How were these picked?", "The criteria as a short list, and how you checked each item against them: used it, measured it or read its docs.", 2],
        [`${name} at a glance`, "h2", "One table: a row per item and the same columns for all, so readers can scan before they read.", "Which ones are on the list?", "A table built from each item's own page, with the date you checked.", 2],
        ...items,
        ["How to choose from this list", "h2", "Turn the criteria into a decision: if you need this, pick that.", "Which one should I pick?", "A worked example: one real situation and the pick that fits it.", 2],
      ];
    }
    case "comparison": {
      const sides = s.sides ?? ["[first option]", "[second option]"];
      const versus = sides.join(" vs ");
      const all = joinList(sides, "and");
      const either = joinList(sides, "or");
      return [
        [s.sides ? `${cap(versus)} at a glance` : `${X}${off("the options at a glance")}`, "h2", "One table with the same rows for every option, so a reader in a hurry can stop here.", unsureOfName(sides) ? "What is the difference?" : `What is the difference between ${all}?`, "A table filled in from each option's own docs or pricing page, with links and the date checked.", 2],
        [s.sides && !unsureOfName(sides) ? `How ${all} compare` : "How the options compare", "h2", "Name the criteria you compare on and why they matter to this reader.", unsureOfName(sides) ? "What should I compare them on?" : `What should I compare ${all} on?`, "One sentence per criterion on why it matters, from your own use or a named source.", 1],
        [`[First criterion]: ${versus}`, "h3", "Same shape for every criterion: what each option does, then which is ahead and by how much.", "Which is better on this point?", SAME_MEASURE, 3],
        [`[Second criterion]: ${versus}`, "h3", "Same shape as the first. Add an H3 for every further criterion.", "Which is better on this point?", SAME_MEASURE, 3],
        [`[Third criterion]: ${versus}`, "h3", "Include at least one criterion where the option you prefer loses.", "Which is better on this point?", SAME_MEASURE, 3],
        ...sides.map((side): Row => [unsureOfName(sides) ? `${cap(side)}: who should pick it` : `Who should pick ${side}`, "h2", "Describe the reader this option fits, in terms of their situation.", unsureOfName(sides) ? `${cap(side)}: should I pick it?` : `Should I pick ${side}?`, "A real case of someone it fits.", 2]),
        [`Verdict: ${either}?`, "h2", "Give one recommendation per kind of reader, and say what would change your mind.", unsureOfName(sides) ? "Which one should I pick?" : `Should I pick ${either}?`, "The deciding fact for each recommendation, already shown above.", 2],
      ];
    }
    case "explainer":
      if (!s.clause && !s.fluent) return plainRows(s, `${X}${off("the short version")}`);
      return s.clause
        ? [
            [`${X}${off("the short version")}`, "h2", "Expand the opening answer into the two or three causes or parts that matter.", s.question ? `${cap(T)}?` : "What is the short answer?", "One sentence of proof per cause: a source or your own observation.", 2],
            s.amount
              ? ["What the answer depends on", "h2", "Name the two or three factors that move the answer, biggest first, and say by how much each one moves it.", "Why does the answer vary?", "A range for each factor from a primary source, or your own records.", 3]
              : ["What is going on, step by step", "h2", "Walk through the mechanism in order, one idea per paragraph.", "How does it work?", "A diagram or numbered sequence, checked against a primary source.", 3],
            ["A worked example: [name the real case]", "h2", "Show one real case from start to finish.", "What does it look like in practice?", "A worked example with real inputs and outputs, ideally your own.", 3],
            ["What to do about it", "h2", "Turn the explanation into actions the reader can take.", "What should I do now that I know this?", "The steps you took, or a source that tested them.", 2],
            ["What people get wrong about this", "h2", "Correct the mistakes readers arrive with.", "What do people get wrong about this?", "For each one, the source that settles it.", 2],
          ]
        : [
            [`What ${T} ${is}`, "h2", "Define it in one sentence a newcomer could repeat, then say what it is not.", `What ${is} ${T}?`, "The definition from the primary source (the standard, the docs or the paper), linked.", 2],
            [`How ${T} ${s.plural ? "work" : "works"}`, "h2", "Walk through the mechanism in order, one idea per paragraph.", `How ${does} ${T} work?`, "A diagram or numbered sequence you made, checked against the primary source.", 3],
            [`${cap(T)} in practice`, "h2", "Show one real case from start to finish.", `What ${does} ${T} look like in practice?`, "A worked example with real inputs and outputs, ideally your own.", 3],
            [`When ${T} ${s.plural ? "matter, and when they do not" : "matters, and when it does not"}`, "h2", "Give the conditions where it counts and the ones where a reader can ignore it.", `When ${does} ${T} matter?`, "One case where it helped and one where it did not, with what you measured or a named source.", 2],
            [`Common misunderstandings about ${T}`, "h2", "Correct the mistakes readers arrive with.", `What do people get wrong about ${T}?`, "For each one, the source that settles it.", 2],
          ];
    case "case_study":
      return [
        [`${cap(lead(s.topic, 40))}${setOff(s, "the starting point", lead(s.topic, 40))}`, "h2", "Describe the situation and the problem, with the baseline numbers.", "What was the problem?", "Baseline numbers with dates and how each was measured.", 2],
        ["What we changed", "h2", "List what you did in order, including the parts that were hard.", "What did you do?", "Specifics a reader could copy: settings, steps and time spent.", 3],
        ["Results: the numbers before and after", "h2", "Put before and after side by side: same measure, same method.", "Did it work?", "A table of before and after numbers with dates. Say what else changed in that period.", 3],
        ["What did not work", "h2", "Name what you tried that failed, so the reader does not repeat it.", "What went wrong?", "One failed attempt and what it cost.", 2],
        ["How to repeat this", "h2", "Turn the story into steps the reader can try.", "Can I do the same?", "The conditions that made it work for you, so readers can check theirs.", 2],
      ];
    case "news":
      return [
        ["What changed and when", "h2", "State the change, the date and who made it, in that order.", "What happened?", "The primary announcement, linked, with its date.", 2],
        ["Who this affects", "h2", "Say who needs to care and who can skip the rest.", "Does this affect me?", "The scope stated in the primary source: versions, plans or regions.", 2],
        [`${cap(lead(eventOf(s.topic), 46))}${setOff(s, "the details", lead(eventOf(s.topic), 46))}`, "h2", "Give the specifics in order of importance.", "What exactly is different?", "Quotes or figures from the primary source, each attributed.", 3],
        ["How we got here", "h2", "Give only the background a newcomer needs.", "Why did this happen?", "Earlier announcements or coverage, linked with dates.", 2],
        ["What to do now", "h2", "Tell each kind of reader their next step and any deadline.", "What should I do?", "Dates and steps taken from the primary source.", 2],
      ];
    case "opinion":
      return [
        [s.statement && !s.topic.includes(":") ? "The common view" : `${X}${off("the common view")}`, "h2", "State the view you disagree with fairly, the way its best defender would.", "What do most people believe?", "A named source that holds the common view, quoted and linked.", 2],
        [!s.statement || s.topic.includes(":") ? "My claim, in one sentence" : `My claim: ${lead(s.topic.replace(/^why\s+/i, ""), 50)}`, "h2", "State your position in one sentence, then what it rests on.", "What do you think instead?", "The observation or number that changed your mind, with its source.", 2],
        ["Where the common view fails", "h2", "Show the failure with cases, not adjectives.", "Why is the common view wrong?", "Data or first-hand cases, each with a source or how you measured it.", 3],
        ["What to do instead", "h2", "Give the alternative in enough detail to try.", "What should I do instead?", "Proof it works: your own result or a named case.", 3],
        ["The strongest objection, and my answer", "h2", "Raise the best counter-argument yourself and answer it honestly.", "What is the best argument against this?", "The objection in its defender's words, linked.", 2],
        ["How to test this yourself", "h2", "Invite the reader to check the claim, and say what would prove you wrong.", "How can I check this?", "A test a reader could run, and the result that would count against you.", 1],
      ];
    case "glossary":
      if (GLOSSARY_OF.test(s.topic)) return plainRows(s, `${X}${off("the short version")}`);
      if (!s.fluent) {
        return [
          [`${X}${off("how it works")}`, "h2", "Explain the mechanism in a few sentences.", "How does it work?", "The primary source for the term, linked.", 3],
          ["An example in use", "h2", "Show the term used in one real case.", "What is an example?", "A worked example with real values.", 3],
          ["How it differs from similar terms", "h2", "Separate it from the terms people confuse it with.", "What is the difference between this and similar terms?", "A two-column table: this term against each near one.", 2],
          ["Why it matters", "h2", "Say when a reader will meet this term and what it changes for them.", "Why does it matter?", "One concrete consequence, with a source or your own case.", 2],
          ["Related terms and further reading", "h2", "Recap the definition in one line and point to the next terms to learn.", "What should I read next?", "Links to the primary source and to your own page for each related term.", 1],
        ];
      }
      return [
        [`How ${T} ${s.plural ? "work" : "works"}`, "h2", "Explain the mechanism in a few sentences.", `How ${does} ${T} work?`, "The primary source for the term, linked.", 3],
        [`An example of ${T}`, "h2", "Show the term used in one real case.", `What is an example of ${T}?`, "A worked example with real values.", 3],
        [`${cap(B)} vs similar terms`, "h2", "Separate it from the terms people confuse it with.", `What is the difference between ${T} and similar terms?`, "A two-column table: this term against each near one.", 2],
        [`Why ${T} ${s.plural ? "matter" : "matters"}`, "h2", "Say when a reader will meet this term and what it changes for them.", `Why ${does} ${T} matter?`, "One concrete consequence, with a source or your own case.", 2],
        ["Related terms and further reading", "h2", "Recap the definition in one line and point to the next terms to learn.", "What should I read next?", "Links to the primary source and to your own page for each related term.", 1],
      ];
    case "review": {
      // The name goes into the sentence only when it is known to fit there: "Where air fryer falls short" is not English.
      const name = s.product ? T : "";
      const it = name || "it";
      return [
        [name ? `Verdict: who should try ${name}` : `${cap(lead(s.bare, 60))}${setOff(s, "the verdict", s.bare)}`, "h2", "Give the verdict first: who should use it, who should not, and why.", name ? `${cap(is)} ${name} worth it?` : "Is it worth it?", "The one result from your testing that decides it.", 2],
        [`How I tested ${it}`, "h2", "Say what you did with it, for how long and on what setup, and who paid for it.", "Can I trust this review?", "Dates, versions, the tasks you ran and any tie to the maker.", 2],
        [name ? `What ${name} ${does} well` : "What it does well", "h2", "Name the strengths you saw yourself, most important first.", `What is good about ${it}?`, "A measurement, screenshot or example for each strength.", 3],
        [name ? `Where ${name} ${s.plural ? "fall" : "falls"} short` : "Where it falls short", "h2", "Name the limits and who they will bother.", `What are the problems with ${it}?`, "The exact case where it failed, with what you expected.", 3],
        ["Price and alternatives", "h2", "Give the current price and the closest options at a similar price.", name ? `How much ${does} ${name} cost, and what else is there?` : "How much does it cost, and what else is there?", "The price from the official page with the date checked, and a link for each alternative.", 2],
        [`Should you try ${it}?`, "h2", "Close with a recommendation per kind of reader.", `Should I try ${it}?`, "The deciding fact for each recommendation, already shown above.", 1],
      ];
    }
  }
}

/** Sections for a subject that cannot be named inside a sentence: the topic once, whole, then headings that stand on their own. */
function plainRows(s: Subject, first: string): Row[] {
  if (s.problem) {
    return [
      [first, "h2", "Name the most common cause and its fix in the first two sentences.", "What is the short answer?", "The case you saw yourself, or a source that tested the fix.", 2],
      ["What usually causes it", "h2", "List the causes, most common first, one short paragraph each.", "Why does this happen?", "A primary source or your own observation for each cause.", 3],
      ["How to find the cause in your case", "h2", "Give one quick check per cause, in the order to try them.", "Which cause is mine?", "What each check shows when it is and is not the cause.", 3],
      ["How to fix it", "h2", "One fix per cause: what to do, then what the reader should see.", "How do I fix it?", "The fix you confirmed, with a photo, output or measurement.", 3],
      ["How to stop it coming back", "h2", "Say what to change so the reader does not need this page twice.", "How do I prevent it?", "What you changed and how long it has held.", 1],
    ];
  }
  return [
    [first, "h2", "Expand the opening answer into the two or three points that matter.", "What is the short answer?", "One sentence of proof per point: a source or your own observation.", 2],
    ["The main points, in order", "h2", "Take them one at a time, most important first, one idea per paragraph.", "What do I need to know?", "A primary source or a first-hand detail for each point.", 3],
    ["A worked example: [name the real case]", "h2", "Show one real case from start to finish.", "What does it look like in practice?", "Real details from the case, ideally your own.", 3],
    ["What to do with this", "h2", "Turn the subject into actions the reader can take.", "What should I do now that I know this?", "The steps you took, or a source that tested them.", 2],
    ["What people get wrong about this", "h2", "Correct the mistakes readers arrive with.", "What do people get wrong about this?", "For each one, the source that settles it.", 2],
  ];
}

/** A list of tips, mistakes or examples, or one named by a sentence: nothing to pick between, so no prices, no best for and no comparison table. */
function adviceRows(s: Subject): Row[] {
  const shown = s.count && s.count <= 10 ? s.count : 3;
  return [
    [`${cap(lead(s.advice ? s.bare : s.topic, 48))}${setOff(s, "the list at a glance", lead(s.advice ? s.bare : s.topic, 48))}`, "h2", "One line per item, in order of how much it matters, each linked to its section.", "What is on the list?", "The same number of items here as sections below.", 1],
    ["How this list was chosen", "h2", "Say where the items come from and what you left out, in two or three sentences.", "Why these ones?", "Your own work, the cases you looked at or the sources you read, named.", 1],
    ...Array.from({ length: shown }, (_, i): Row => [
      s.advice ? `${i + 1}. [The ${s.advice} in a few words]` : `${i + 1}. [Item name]: [why it is here]`,
      "h2",
      i === 0
        ? "One numbered H2 per item, each with the same parts in the same order: what it is, why it matters, one real example, what to do."
        : i === shown - 1 && shown !== s.count
          ? "Same parts as item 1. Add an H2 for every further item."
          : "Same parts as item 1, in the same order.",
      "What is it, and what should I do about it?",
      "One real example, your own or linked to its source.",
      3,
    ]),
    ["Where to start", "h2", "Name the one item to act on first, and for whom that changes.", "Which one should I do first?", "The reason it comes first: a result you saw or a source.", 1],
  ];
}

/** Formats whose own last section is not already a next step, so one is added. */
const NEEDS_NEXT_STEP = new Set<Format>(["how_to", "list", "explainer"]);
/** Formats where a block of confirmed reader questions fits, for the goals that aim at search and answers. */
const TAKES_QUESTIONS = new Set<Format>(["how_to", "list", "comparison", "explainer", "review"]);

const NEXT_STEP_JOB: Record<Goal, string> = {
  rank: "Point to the next page a searcher needs on the same subject.",
  answer: "Offer one deeper resource for readers who want more than the answer.",
  convert: "Make the one ask, and say what happens after the click.",
  announce: "Send the reader to try the change or read the full notes.",
  teach: "Give one exercise or the next lesson, so the reader uses what they learned.",
};

const LENGTH_WORDS = { short: 600, standard: 1200, deep: 2000 } as const;
const INTRO_WORDS = { short: 90, standard: 120, deep: 150 } as const;
const SHORT_FORMATS = new Set<Format>(["glossary", "news"]);

/** Splits the section budget by weight in steps of ten words; the heaviest row absorbs the rounding so the sum is exact. */
function spread(rows: Row[], budget: number): OutlineSection[] {
  const total = rows.reduce((sum, row) => sum + row[5], 0);
  const words = rows.map((row) => Math.max(10, Math.round((budget * row[5]) / total / 10) * 10));
  const heaviest = rows.reduce((best, row, i) => (row[5] > rows[best][5] ? i : best), 0);
  words[heaviest] += budget - words.reduce((sum, value) => sum + value, 0);
  return rows.map(([heading, kind, job, answer, evidence], i) => ({ heading, kind, job, answer, evidence, words: words[i] }));
}

/* -------------------------------------------------------------------------- */
/* plan_post: per-format guidance                                              */
/* -------------------------------------------------------------------------- */

interface FormatGuide {
  wants: (s: Subject) => string;
  stops: string;
  opening: (s: Subject) => string[];
  research: [step: string, how: string];
  firstHand: string[];
  images: string[];
  done: string[];
}

/** The topic in quotation marks, for a sentence that cannot take it as it stands. */
const quotable = (s: Subject) => `"${cap(lead(s.topic, 120)).replace(/"/g, "'")}${s.question ? "?" : ""}"`;

const GUIDES: Record<Format, FormatGuide> = {
  how_to: {
    wants: (s) => (s.task ? `To ${s.task} themselves, without reading background first.` : `To do this themselves, without reading background first: ${quotable(s)}.`),
    stops: "They followed the steps and the check at the end passed.",
    opening: () => ["What the reader will have at the end", "The number of steps, and the time it takes only if you measured it", "The one requirement that stops most people"],
    research: ["Run the steps yourself", "Do the task from a clean start and record every command, setting and result as you go. Note the versions you used."],
    firstHand: ["The steps as you ran them, with versions and the output you saw", "How long it took you, timed"],
    images: ["A screenshot or photo of the result of each step that changes what the reader sees", "The finished result near the top, so readers know where they are going"],
    done: ["Every step is one action, starts with a verb and says what the reader should see", "A reader can check the result without asking you"],
  },
  list: {
    wants: (s) => (replacedBy(s) ? `To replace ${replacedBy(s)} with something that fits their own case.` : picksBetween(s) && s.plural ? `A short list of ${s.bare} they can trust, and the reason each one is on it.` : `A list they can trust, with the reason each item is on it: ${quotable(s)}.`),
    stops: "They have picked one or two to try and know why.",
    opening: (s) => [s.advice ? `The ${s.advice} that matters most, and why` : "Your top pick and who it is for", "How many items are on the list and the main criterion you used"],
    research: ["Set the criteria before you pick", "Write the selection criteria first, then check every candidate against them. Record why each one stays or goes."],
    firstHand: ["Which items you used yourself, for how long and for what", "The item you dropped from the list and why"],
    images: ["One image per item where seeing it helps, of the item itself and not a stock photo", "Any table as real HTML, not a picture of a table"],
    done: ["Every item has the same parts in the same order", "The number in the title matches the number of items"],
  },
  comparison: {
    wants: (s) => (s.sides && !unsureOfName(s.sides) ? `To choose between ${joinList(s.sides, "and")} for their own case.` : replacedBy(s) ? `To replace ${replacedBy(s)} with something that fits their own case.` : `To compare the options and pick one: ${quotable(s)}.`),
    stops: "They know which one fits their case and what they give up.",
    opening: () => ["Which side fits which kind of reader, in one sentence each", "The single biggest difference"],
    research: ["Use both sides for the same task", "Do one real task with each option and record the same measures for both. Take prices and limits from each official page, with the date."],
    firstHand: ["The same task done with both, and what you measured", "Which one you chose for yourself and what you gave up"],
    images: ["The same view of both sides, captured the same way", "The comparison table as real HTML, not a picture of a table"],
    done: ["The table has the same rows for both sides", "The verdict names who should pick which"],
  },
  explainer: {
    wants: (s) =>
      s.question
        ? `A direct answer to "${cap(s.thing).replace(/"/g, "'")}?" that they can act on, with the reason behind it.`
        : s.problem
          ? `The cause and a fix they can try today: ${quotable(s)}.`
          : s.clause || s.fluent
            ? `To understand ${s.clause && ASPECT_LEAD.test(s.thing) ? "the " : ""}${s.thing}${s.clause ? "," : ""} well enough to explain it to someone else.`
            : `To get the point quickly and know what to do with it: ${quotable(s)}.`,
    stops: "They can give the answer in their own words and say when it applies.",
    opening: () => ["A one-sentence definition or answer", "Why it matters to this reader"],
    research: ["Find the original definition", "Read the primary source for the subject (the standard, the docs or the paper) and build one worked example from it."],
    firstHand: ["An example from your own work, with real values", "The point that confused you when you learned it"],
    images: ["One diagram of how the parts fit together", "The worked example as a screenshot or figure"],
    done: ["The definition comes before the detail", "There is one worked example with real values"],
  },
  case_study: {
    wants: () => "To see what was done, what it cost and what changed, with real numbers.",
    stops: "They can tell whether the same approach would work for them.",
    opening: () => ["The result as a number with its time frame", "The one change that did the most"],
    research: ["Pull the real numbers", "Get the before and after figures from your own records, with dates and how each was measured. Get permission to publish them."],
    firstHand: ["Before and after numbers from your own records, with dates", "What you would do differently next time"],
    images: ["A chart of the before and after numbers, with labelled axes and dates", "A screenshot of the thing you changed"],
    done: ["Before and after use the same measure and method, with dates", "The post says what did not work"],
  },
  news: {
    wants: () => "To know what changed, when, and whether it affects them.",
    stops: "They know what to do next, or that they need to do nothing.",
    opening: () => ["What changed, when and who it affects", "Where the primary source is"],
    research: ["Confirm it at the source", "Read the primary announcement and confirm the date, the version and the scope from it, not from coverage of it."],
    firstHand: ["What you saw when you tried the change yourself", "A statement you got directly from the people involved"],
    images: ["A screenshot of the change or of the primary announcement", "No decorative stock image"],
    done: ["The most important fact is in the first sentence, with its date", "The primary source is linked"],
  },
  opinion: {
    wants: () => "A clear position with reasons they can check.",
    stops: "They can state the claim, the strongest objection and where they land.",
    opening: () => ["Your claim in one sentence", "The main reason you hold it"],
    research: ["Argue the other side first", "Write the strongest version of the view you oppose and find its best evidence. Keep the source: you will quote it."],
    firstHand: ["The experience that changed your mind", "A result of your own that supports the claim, and one that does not"],
    images: ["One chart or screenshot of the evidence your claim rests on", "No decorative stock image"],
    done: ["The claim is one sentence a reader could disagree with", "The strongest objection is stated fairly and answered"],
  },
  glossary: {
    wants: (s) => `A definition they can use straight away: ${s.fluent ? s.thing : quotable(s)}.`,
    stops: "They can use the term correctly in a sentence.",
    opening: (s) => [s.fluent ? `A definition that starts with the term: "${cap(lead(s.thing, 40))} ${s.plural ? "are" : "is"} ..."` : "A definition that starts with the term itself", "What kind of thing it is and what it is for"],
    research: ["Find the original definition", "Locate where the term is defined (the standard, the docs or the paper) and note how its meaning differs from the terms near it."],
    firstHand: ["A case where you saw the term misused, and what it led to", "The example you use when you explain it to a colleague"],
    images: ["One diagram or annotated example of the term", "No decorative stock image"],
    done: ["The first sentence defines the term and starts with it", "Each follow-up heading is a question a reader would ask"],
  },
  review: {
    wants: (s) => (s.product ? `To know whether ${s.thing} ${s.plural ? "are" : "is"} worth their money or time.` : `To know whether it is worth their money or time: ${quotable(s)}.`),
    stops: "They know if it fits them, what it costs and what the main drawback is.",
    opening: () => ["The verdict: who should use it and who should not", "The one fact from your testing that decides it"],
    research: ["Test it on real work", "Use it for the job it is sold for. Record what you tested, for how long, on what setup, and who paid for it."],
    firstHand: ["How long you used it, on what setup and for which tasks", "Who paid for it and any tie you have to the maker"],
    images: ["Your own photos or screenshots of it in use", "A capture of the result of each test you describe"],
    done: ["The verdict comes first", "The post says how you tested and who paid"],
  },
};

/** The AI-writing tells and filler patterns grade_post looks for, as a checklist to write against. */
const AVOID = [
  "No warm-up opener such as 'In today's fast-paced world', 'In this article we will' or 'Have you ever wondered'. Start with the answer.",
  "No stock closer: 'In conclusion', 'In summary', 'Overall'. End on the next step or a new fact.",
  "No 'It's not just X, it's Y' or 'not only X but also Y' framing. Say what it is.",
  "No reflex lists of three ('fast, simple and reliable'). List what is true, however many items that is.",
  "No em dashes as a habit. Use a comma, a colon or a full stop.",
  "No stacked hedges ('may potentially', 'could possibly'). Commit, or say what you do not know.",
  "No empty intensifiers: very, really, truly, incredibly.",
  "No words AI drafts overuse: delve, tapestry, testament, landscape, pivotal, robust, leverage, unlock, elevate, realm.",
  "No sentence tails such as ', highlighting the importance of' or ', ensuring a smooth experience'.",
  "No filler: 'it's important to note', 'when it comes to', 'at the end of the day', 'plays a key role'.",
  "No unnamed authorities: 'experts say', 'studies show', 'industry reports'. Name the source and link it.",
  "No fake specifics: unnamed studies, made-up people ('Meet Sarah, a busy founder') or numbers you cannot trace.",
  "No hype: a claim of first, best or fastest needs a number and its source in the same sentence.",
  "No clever or generic headings: each one says what its section covers, in sentence case, with no emoji. Never 'Introduction' or 'Conclusion'.",
  "No sentences all the same length. Follow a long one with a short one.",
  "No chat residue: 'I hope this helps', 'Certainly!', 'as an AI', or placeholder text in square brackets.",
  "No keyword stuffing: use the query in the title and the opening, then write normally.",
];

const CTA: Record<Goal, { action: string; placement: string }> = {
  rank: { action: "One link to the next page a searcher needs on the same subject.", placement: "In the last section, as a plain text link." },
  answer: { action: "One deeper resource for readers who want more than the answer.", placement: "After the answer is complete, never before it." },
  convert: {
    action: "One ask that fits where the reader is: try, book or subscribe. Say what happens after the click.",
    placement: "Once, right after the section that solves the reader's problem. In a long post, repeat the same link at the end; never add a second, different ask.",
  },
  announce: { action: "One link to try the change or read the full release notes.", placement: "Right after the opening, and again at the end." },
  teach: { action: "One exercise or the next lesson to move on to.", placement: "In the last section, after the check that the reader got it right." },
};

function sourcesStep(sources: string[]): PlanPostOutput["research"][number] {
  const hosts = [...new Set(sources.map((source) => /^https?:\/\/([^/\s?#]{1,80})/i.exec(source)?.[1].toLowerCase().replace(/^www\./, "")).filter((host): host is string => Boolean(host)))];
  const notes = sources.length - sources.filter((source) => /^https?:\/\//i.test(source)).length;
  const listed = hosts.length ? `Pages on ${hosts.slice(0, 5).join(", ")}${hosts.length > 5 ? " and others" : ""}. ` : "";
  return {
    step: `Check the ${sources.length} source${sources.length === 1 ? "" : "s"} you already have`,
    how: `${listed}Open each one, confirm it still says what you remember and note its date.${notes ? ` ${notes} of them ${notes === 1 ? "is a note" : "are notes"} without an address: find the primary source before you cite ${notes === 1 ? "it" : "them"}.` : ""}`,
  };
}

/* -------------------------------------------------------------------------- */
/* plan_post                                                                   */
/* -------------------------------------------------------------------------- */

export function planPost(raw: PlanPostInput): PlanPostOutput {
  const input = PlanPostInput.parse(raw);
  const { format, why } = pickFormat(input);
  const subject = readSubject(input, format);
  const guide = GUIDES[format];
  const query = (tidy(input.primary_query ?? "") || lead(subject.asked.toLowerCase(), 120)).replace(/"/g, "'");
  const [audience, voice, site] = [input.audience, input.voice, input.site].map((value) => tidy(value ?? "").replace(/[.\s]+$/, ""));
  const length = input.length ?? (SHORT_FORMATS.has(format) ? "short" : "standard");
  const total = LENGTH_WORDS[length];
  const intro = INTRO_WORDS[length];
  const withQuestions = TAKES_QUESTIONS.has(format) && (input.goal === "answer" || input.goal === "rank");
  // Only a phrase that is known to be a noun can follow "about". Any other topic gets a plain heading.
  const questionsHeading = subject.sides
    ? unsureOfName(subject.sides) ? "Related questions" : `Questions about ${joinList(subject.sides, "and")}`
    : subject.task
      ? `Questions about how to ${lead(subject.task, 40)}`
      : !subject.clause && subject.fluent
        ? `Questions about ${lead(subject.thing, 50)}`
        : "Related questions";
  const product = input.product ? tidy(input.product.name) : "";

  const rows: Row[] = [
    ...outlineRows(format, subject),
    ...(withQuestions
      ? ([[questionsHeading, "h2", "Answer the confirmed reader questions the sections above did not cover: the question as an H3, the answer in its first sentence, 80 words or fewer each.", "What else do people ask?", "Only questions you confirmed in real search results.", 2]] as Row[])
      : []),
    ...(NEEDS_NEXT_STEP.has(format) ? ([["What to do next", "h2", NEXT_STEP_JOB[input.goal], "What should I do now?", "A link to the page that takes the reader one step further.", 1]] as Row[]) : []),
  ];

  const titles = titleRows(format, subject).map((row) => {
    const title = fit(row);
    return { title, chars: title.length, angle: row[3] };
  });

  const types = format === "news" ? ["NewsArticle", "BreadcrumbList", "Person"] : format === "review" ? ["BlogPosting", "Review", "BreadcrumbList", "Person"] : ["BlogPosting", "BreadcrumbList", "Person"];
  const retired = [
    ...(format === "how_to" ? ["HowTo markup is left out: Google retired that rich result in 2023."] : []),
    ...(withQuestions ? ["The question section needs no FAQPage markup: Google ended FAQ rich results on 2026-05-07."] : []),
    ...(format === "review" ? ["Review markup must describe the review the page shows and name the thing reviewed."] : []),
  ];

  return {
    format,
    why_format: why,
    working_titles: titles,
    slug: slugFor(input.primary_query ?? subject.asked),
    meta_description_rule: `One or two sentences, about 120 to 160 characters, that give the answer and say who the post is for. Use the words of "${query}" once and do not repeat the title. The range is a display guide, not a Google rule, and search engines may show other text from the page, so the opening paragraph must do the same job.`,
    search_intent: {
      reader_wants: `${guide.wants(subject)}${audience ? ` The reader: ${audience}.` : ""}`,
      stops_searching_when: guide.stops,
    },
    answer_first: {
      rule: `Open with the direct answer to "${query}" in ${ANSWER_MIN} to ${ANSWER_MAX} words, before any background. A reader who stops there should still leave with the answer.`,
      min_words: ANSWER_MIN,
      max_words: ANSWER_MAX,
      must_contain: [
        ...guide.opening(subject),
        `The words of the query "${query}", once, in a natural sentence`,
        "Sentences that make sense when quoted alone: no 'this', 'it' or 'as mentioned' pointing somewhere else",
      ],
    },
    outline: spread(rows, total - intro),
    questions: {
      confirm: `These come from fixed question patterns, not from search data. Search "${query}", copy the real "People also ask" questions and autocomplete endings, and replace any question here that nobody asks.`,
      items: questionsFor(format, subject),
    },
    research: [
      { step: "Read what already ranks", how: `Search "${query}" in a private window and open the first five results. Note what each one answers first, what it leaves out and when it was last updated.` },
      { step: "Collect the real questions", how: `Copy the "People also ask" questions and the autocomplete endings for "${query}". Replace any question in this brief that does not match them.` },
      { step: "Name the gap", how: "Write one line on what the top results miss that you can add: a test, a number, a newer fact or a clearer order." },
      { step: "Collect primary sources", how: "For every number, quote or claim you plan to use, find the original: the study, the docs page, the dataset or the changelog. Save the address and its date. Drop any claim you cannot trace." },
      { step: guide.research[0], how: guide.research[1] },
      ...(input.sources?.length ? [sourcesStep(input.sources)] : []),
    ],
    first_hand: [...guide.firstHand, "One mistake you made on the way, and what fixed it", "A photo, screenshot or output you captured yourself"],
    links: {
      internal: `2 to 4 links to related pages on ${site || "the same site"}: the hub page for this subject, one deeper page for each idea you only touch on, and the page for the next step. Use anchor text that names the target page, never "click here".`,
      external: "Link the primary source for every number, quote and factual claim, in the same sentence as the claim: the original study, the official docs, the dataset or the changelog. Do not link a page that only repeats someone else's number.",
    },
    schema: {
      types,
      note: `make_seo_files returns the JSON-LD for these types. Mark up only what the page shows: the headline, author, dates and image must match the visible text. Person is the author, with a link to the author page. Give datePublished and dateModified in ISO 8601 with a timezone, and never move dateModified without changing the post.${retired.length ? ` ${retired.join(" ")}` : ""}`,
    },
    images: {
      show: guide.images,
      alt_rule: "Say what the image shows in one plain sentence, including any number a reader needs from it. No keyword lists and no 'image of'. A purely decorative image gets an empty alt.",
    },
    cta: {
      ...CTA[input.goal],
      product: product
        ? `Mention ${product} once, where it solves the step the reader is on. Say what it does and name one limit. No superlatives.${input.product?.url ? ` Link it to ${tidy(input.product.url)}.` : ""}`
        : null,
    },
    avoid: AVOID,
    done_when: [
      `The first ${ANSWER_MIN} to ${ANSWER_MAX} words answer "${query}" and make sense quoted alone`,
      `The title is ${TITLE_MAX} characters or fewer and says what the post delivers`,
      "Every number, quote and factual claim has a link or a named source in the same or the next sentence. Your own prices need none",
      "Every H2 opens with a sentence that gives the point of its section",
      "No paragraph is over 150 words and no section runs past 300 words without a subheading",
      "The post has at least one thing only you could add: a test, a number you measured, a screenshot or a mistake you made",
      ...guide.done,
      "There is one call to action, and it matches the goal",
      "An author name and a publish date are on the page",
      ...(voice ? [`It reads in the voice you asked for: ${voice}`] : []),
      ...(product ? [`${product} is mentioned once, with what it does and one limit`] : []),
      "grade_post returns A or B with no critical or high finding",
    ],
    word_budget: {
      total,
      intro,
      sections: total - intro,
      note: "A planning budget, not a target: Google sets no word count. Stop when the reader has the answer, and cut any section that only fills space.",
    },
    grade_with: "grade_post",
    next: "Do the research steps before drafting. Then write the post yourself from the outline: the answer first, then one section at a time. Call grade_post with the draft, the title, the meta description and primary_query, and fix what it finds.",
  };
}

/* -------------------------------------------------------------------------- */
/* grade_post: the draft as blocks                                             */
/* -------------------------------------------------------------------------- */

type BlockKind = "heading" | "paragraph" | "item" | "quote" | "cell" | "code";

interface Link {
  href: string;
  text: string;
  /** Offset in the block's text where the link starts, which ties it to a sentence. */
  at: number;
}

interface Picture {
  /** null when the draft gives no alt at all. An empty string is a deliberate decorative alt. */
  alt: string | null;
  src: string;
  line: number;
}

interface Block {
  kind: BlockKind;
  /** 1 to 6 for a heading, 0 otherwise. */
  level: number;
  /** What a reader sees, markup removed. */
  text: string;
  /** 1-based line in the draft, 0 when the parser cannot tell. */
  line: number;
  links: Link[];
  /** A list item from a numbered list. */
  ordered: boolean;
  words: number;
  /** [start, end) of inline code in the text. What a post shows as code is not what it says. */
  code: [number, number][];
}

interface Meta {
  title: string;
  description: string;
  author: string;
  published: string;
  updated: string;
  canonical: string;
}

interface Parsed {
  blocks: Block[];
  pictures: Picture[];
  lists: number;
  tables: number;
  meta: Meta;
}

function emptyParsed(): Parsed {
  return { blocks: [], pictures: [], lists: 0, tables: 0, meta: { title: "", description: "", author: "", published: "", updated: "", canonical: "" } };
}

/** Index of the bracket that closes the one at `open`. It looks 300 characters ahead at most, so a stray bracket costs a constant. */
function closing(raw: string, open: number, left: string, right: string): number {
  let depth = 0;
  const limit = Math.min(raw.length, open + 300);
  for (let i = open; i < limit; i += 1) {
    const ch = raw[i];
    if (ch === "\\") i += 1;
    else if (ch === left) depth += 1;
    else if (ch === right) {
      depth -= 1;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function attribute(tag: string, name: string): string | null {
  const match = new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'>]+))`, "i").exec(tag);
  return match ? (match[1] ?? match[2] ?? match[3] ?? "") : null;
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", "#39": "'", nbsp: " ", mdash: "\u2014", ndash: "\u2013" };
const WORD_CHAR = /[\p{L}\p{N}]/u;

type Inline = Pick<Block, "text" | "links" | "code">;

/**
 * Markdown inline syntax to reader text, with the links and pictures it holds.
 * One pass with bounded lookahead, so a paragraph of stray brackets or angle
 * brackets stays linear.
 */
function inline(raw: string, line: number, into: Parsed, refs: Map<string, string>, depth = 0): Inline {
  let text = "";
  // The last character is kept apart: reading it off a growing string flattens the string every time.
  let last = "";
  const add = (more: string) => {
    if (!more) return;
    text += more;
    last = more[more.length - 1];
  };
  const links: Link[] = [];
  const code: [number, number][] = [];
  let anchor: { href: string; at: number } | null = null;
  let nextClose = 0;
  for (let i = 0; i < raw.length; ) {
    const ch = raw[i];
    if (ch === "\\" && i + 1 < raw.length) {
      add(raw[i + 1]);
      i += 2;
      continue;
    }
    if (ch === "`") {
      const end = raw.indexOf("`", i + 1);
      if (end > i) {
        code.push([text.length, text.length + end - i - 1]);
        add(raw.slice(i + 1, end));
        i = end + 1;
        continue;
      }
    }
    if (ch === "!" && raw[i + 1] === "[") {
      const close = closing(raw, i + 1, "[", "]");
      const paren = close > 0 && raw[close + 1] === "(" ? closing(raw, close + 1, "(", ")") : -1;
      if (paren > 0) {
        // Markdown has no way to mark a picture as decorative, so an empty alt is a missing one.
        into.pictures.push({ alt: squash(raw.slice(i + 2, close)) || null, src: raw.slice(close + 2, paren).trim().split(/\s/)[0], line });
        i = paren + 1;
        continue;
      }
    }
    if (ch === "[") {
      const close = closing(raw, i, "[", "]");
      if (close > 0) {
        const label = raw.slice(i + 1, close);
        const paren = raw[close + 1] === "(" ? closing(raw, close + 1, "(", ")") : -1;
        const second = raw[close + 1] === "[" ? closing(raw, close + 1, "[", "]") : -1;
        const footnote = label.startsWith("^") && paren < 0;
        const href =
          paren > 0
            ? raw.slice(close + 2, paren).trim().split(/\s/)[0]
            : footnote
              ? "#footnote"
              : (refs.get((second > close + 2 ? raw.slice(close + 2, second) : label).toLowerCase().trim()) ?? null);
        if (href !== null) {
          const inner = footnote ? { text: "", links: [], code: [] } : depth < 2 ? inline(label, line, into, refs, depth + 1) : { text: label, links: [], code: [] };
          links.push({ href, text: inner.text, at: text.length });
          for (const [start, end] of inner.code) code.push([text.length + start, text.length + end]);
          add(inner.text);
          i = Math.max(close, paren, second) + 1;
          continue;
        }
      }
    }
    if (ch === "<") {
      if (nextClose !== -1 && nextClose <= i) nextClose = raw.indexOf(">", i + 1);
      const tag = nextClose > i && nextClose - i < 2000 ? raw.slice(i + 1, nextClose) : "";
      if (tag.startsWith("!--")) {
        const end = raw.indexOf("-->", i);
        i = end < 0 ? raw.length : end + 3;
        continue;
      }
      if (/^https?:\/\/\S+$/i.test(tag)) {
        links.push({ href: tag, text: tag, at: text.length });
        add(tag);
        i = nextClose + 1;
        continue;
      }
      if (/^\/?[a-z][a-z0-9]*(?:\s|\/|$)/i.test(tag)) {
        const name = /^\/?[a-z][a-z0-9]*/i.exec(tag)?.[0].toLowerCase() ?? "";
        if (name === "a") anchor = { href: attribute(tag, "href") ?? "", at: text.length };
        else if (name === "/a" && anchor) {
          links.push({ href: anchor.href, text: text.slice(anchor.at), at: anchor.at });
          anchor = null;
        } else if (name === "img") into.pictures.push({ alt: attribute(tag, "alt"), src: attribute(tag, "src") ?? "", line });
        else if (name === "br") add(" ");
        i = nextClose + 1;
        continue;
      }
    }
    if (ch === "&") {
      const entity = /^&(#39|[a-z]{2,6});/.exec(raw.slice(i, i + 8));
      if (entity && ENTITIES[entity[1]]) {
        add(ENTITIES[entity[1]]);
        i += entity[0].length;
        continue;
      }
    }
    if (ch === "h" && (raw.startsWith("https://", i) || raw.startsWith("http://", i)) && (i === 0 || !WORD_CHAR.test(raw[i - 1]))) {
      let end = i;
      while (end < raw.length && end - i < 2000 && !/[\s<>)\]]/.test(raw[end])) end += 1;
      while (end > i + 8 && ".,;:!?'\"".includes(raw[end - 1])) end -= 1;
      const url = raw.slice(i, end);
      links.push({ href: url, text: url, at: text.length });
      add(url);
      i = end;
      continue;
    }
    // Emphasis marks are dropped. An underscore inside a word (snake_case) is text.
    if (ch === "*" || (ch === "~" && raw[i + 1] === "~") || (ch === "_" && !(WORD_CHAR.test(raw[i - 1] ?? "") && WORD_CHAR.test(raw[i + 1] ?? "")))) {
      i += ch === "~" ? 2 : 1;
      continue;
    }
    // Dropped marks must not leave two spaces behind: the phrase patterns expect one.
    if (ch !== " " || last !== " ") add(ch);
    i += 1;
  }
  return { text: text.trimEnd(), links, code };
}

/** Front matter keys, lower case with separators removed, and the field each one fills. */
const FRONT_KEYS: Record<string, keyof Meta> = {
  title: "title",
  description: "description",
  summary: "description",
  excerpt: "description",
  author: "author",
  authors: "author",
  byline: "author",
  date: "published",
  published: "published",
  pubdate: "published",
  publishdate: "published",
  publishedat: "published",
  datepublished: "published",
  updated: "updated",
  lastmod: "updated",
  modified: "updated",
  updatedat: "updated",
  lastmodifiedat: "updated",
  datemodified: "updated",
  canonical: "canonical",
  canonicalurl: "canonical",
  url: "canonical",
  permalink: "canonical",
};

/** Reads YAML or TOML front matter into meta and returns the index of the first body line. */
function readFrontMatter(lines: string[], meta: Meta): number {
  const top = lines.findIndex((line) => line.trim());
  const fence = lines[top]?.trim();
  if (fence !== "---" && fence !== "+++") return 0;
  const end = lines.slice(top + 1, top + 120).findIndex((line) => line.trim() === fence);
  const fields = lines.slice(top + 1, top + 1 + Math.max(0, end));
  // Two rules around a paragraph are not front matter: it takes at least one "key: value" line.
  if (!fields.some((line) => /^[A-Za-z][\w-]{0,30}\s*[:=]/.test(line))) return 0;
  let pending: keyof Meta | null = null;
  for (const line of fields) {
    const pair = /^([A-Za-z][\w-]{0,30})\s*[:=]\s*(.*)$/.exec(line);
    const nested = pair ? null : /^\s+(?:-\s*(?:name\s*[:=]\s*)?|name\s*[:=]\s*)(\S.*)$/.exec(line);
    const field: keyof Meta | null | undefined = pair ? FRONT_KEYS[pair[1].toLowerCase().replace(/[_-]/g, "")] : pending;
    const value = squash((pair?.[2] ?? nested?.[1] ?? "").slice(0, 400).replace(/^([^"'].{0,398}?|)\s#\s.*$/, "$1").replace(/^["'[\s]+|["'\],\s]+$/g, ""));
    pending = pair ? (field && !value ? field : null) : pending;
    if (field && value && !meta[field]) meta[field] = value.slice(0, 300);
    if (nested && value) pending = null;
  }
  return top + end + 2;
}

/** The draft with what a chat or an editor wraps around it removed: a byte order mark, and one code fence around the whole post. Line numbers do not move. */
function unwrap(draft: string): string {
  const text = draft.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const lines = text.split("\n");
  const first = lines.findIndex((line) => line.trim());
  let last = lines.length - 1;
  while (last > first && !lines[last].trim()) last -= 1;
  if (!/^(`{3,}|~{3,})(?:markdown|md|mdx|html)\s*$/i.test(lines[first] ?? "") || !/^(?:`{3,}|~{3,})\s*$/.test(lines[last])) return text;
  lines[first] = "";
  lines[last] = "";
  return lines.join("\n");
}

/** A line that opens a comment, a script or a style block: nothing a reader sees. */
const HIDDEN = /^\s*(<!--|<script\b|<style\b|\{\/\*)/i;
/** Module lines at the top of an MDX file. They are code, not the opening paragraph. */
const MDX_LINE = /^(?:import\s(?:[^"'\n]{1,300}\sfrom\s+)?["'][^"'\n]{1,300}["'];?\s*$|export\s+(?:const|default|let|function)\s)/;

const REF_DEFINITION = /^ {0,3}\[([^\]\n]{1,200})\]:\s*(\S+)/;

function isTableRule(line: string): boolean {
  return /^[\s|:-]+$/.test(line) && line.includes("-") && line.includes("|");
}

/** A line parser for the markdown people paste: headings, lists, quotes, tables, fenced code, front matter and inline HTML. */
function parseMarkdown(draft: string): Parsed {
  const lines = draft.split("\n");
  const out = emptyParsed();
  const refs = new Map<string, string>();
  for (const line of lines) {
    const ref = REF_DEFINITION.exec(line);
    if (ref && !ref[1].startsWith("^")) refs.set(ref[1].toLowerCase().trim(), ref[2]);
  }
  let open: { kind: "paragraph" | "quote" | "item"; lines: string[]; line: number; ordered: boolean } | null = null;
  let inList = false;
  const push = (kind: BlockKind, raw: string, line: number, level = 0, ordered = false) => {
    const found = inline(squash(raw), line, out, refs);
    const words = countWords(found.text);
    if (words) out.blocks.push({ kind, level, ...found, line, ordered, words });
  };
  const flush = () => {
    if (open) push(open.kind, open.lines.join(" "), open.line, 0, open.ordered);
    open = null;
  };
  const code = (text: string, line: number) => out.blocks.push({ kind: "code", level: 0, text, line, links: [], ordered: false, words: 0, code: [] });

  for (let i = readFrontMatter(lines, out.meta); i < lines.length; i += 1) {
    const line = lines[i];
    const at = i + 1;
    if (!line.trim()) {
      flush();
      continue;
    }
    const fence = /^ {0,3}(`{3,}|~{3,})/.exec(line);
    if (fence) {
      flush();
      const body: string[] = [];
      for (i += 1; i < lines.length && !lines[i].trimStart().startsWith(fence[1].slice(0, 3)); i += 1) body.push(lines[i]);
      code(body.join("\n"), at);
      continue;
    }
    if (!open && !inList && /^(?: {4}|\t)/.test(line)) {
      const body: string[] = [];
      for (; i < lines.length && (/^(?: {4}|\t)/.test(lines[i]) || !lines[i].trim()); i += 1) body.push(lines[i]);
      i -= 1;
      code(body.join("\n"), at);
      continue;
    }
    const hidden = HIDDEN.exec(line);
    if (hidden) {
      flush();
      const opener = hidden[1].toLowerCase();
      const stop = opener === "<!--" ? "-->" : opener === "{/*" ? "*/}" : `</${opener.slice(1)}>`;
      while (i < lines.length && !lines[i].toLowerCase().includes(stop)) i += 1;
      // Text after the closing mark is still read, unless it hides something again.
      const rest = lines[i]?.slice(lines[i].toLowerCase().indexOf(stop) + stop.length) ?? "";
      if (rest.trim() && !HIDDEN.test(rest)) {
        lines[i] = rest;
        i -= 1;
      }
      continue;
    }
    if (!open && MDX_LINE.test(line)) continue;
    const heading = /^ {0,3}(#{1,6})(?:\s+|$)/.exec(line);
    if (heading) {
      flush();
      inList = false;
      push("heading", squash(line.slice(heading[0].length)).replace(/ #+$/, ""), at, heading[1].length);
      continue;
    }
    const mark = line.trim();
    if (open?.kind === "paragraph" && /^(?:=+|-+)$/.test(mark)) {
      push("heading", open.lines.join(" "), open.line, mark[0] === "=" ? 1 : 2);
      open = null;
      continue;
    }
    if (/^(?:-{3,}|\*{3,}|_{3,})$/.test(mark.replace(/\s+/g, ""))) {
      flush();
      inList = false;
      continue;
    }
    if (line.includes("|") && i + 1 < lines.length && isTableRule(lines[i + 1])) {
      flush();
      inList = false;
      out.tables += 1;
      for (; i < lines.length && lines[i].includes("|"); i += 1) {
        if (!isTableRule(lines[i])) for (const cell of lines[i].split("|")) push("cell", cell, i + 1);
      }
      i -= 1;
      continue;
    }
    const note = /^ {0,3}\[\^[^\]\n]{1,60}\]:\s*(.*)$/.exec(line);
    if (note) {
      flush();
      push("item", note[1], at);
      continue;
    }
    if (REF_DEFINITION.test(line)) {
      flush();
      continue;
    }
    const quoted = /^ {0,3}>\s?/.exec(line);
    if (quoted) {
      const said = line.slice(quoted[0].length).replace(/^(?:>\s?)+/, "");
      const bullet = /^\s*(?:[-*+]|\d{1,3}[.)])\s+/.exec(said);
      // A list inside a quote or a callout box: one item per line, not one long sentence.
      if (bullet) {
        flush();
        push("item", said.slice(bullet[0].length), at);
        continue;
      }
      if (open?.kind !== "quote") {
        flush();
        open = { kind: "quote", lines: [], line: at, ordered: false };
      }
      open.lines.push(said);
      inList = false;
      continue;
    }
    const item = /^\s*(?:[-*+]|(\d{1,9})[.)])\s+(\S.*)$/.exec(line);
    if (item) {
      flush();
      if (!inList) out.lists += 1;
      inList = true;
      open = { kind: "item", lines: [item[2].replace(/^\[[ xX]\]\s+/, "")], line: at, ordered: Boolean(item[1]) };
      continue;
    }
    if (/<table\b/i.test(line)) out.tables += 1;
    if (!open) {
      // An indented line after a list is a second paragraph of its item; anything else ends the list.
      if (!/^(?: {2}|\t)/.test(line)) inList = false;
      open = { kind: "paragraph", lines: [], line: at, ordered: false };
    }
    open.lines.push(mark);
  }
  flush();
  return out;
}

const SKIPPED_TAGS = new Set(["script", "style", "noscript", "template", "nav", "aside", "svg", "form", "button", "select", "iframe", "head"]);
const INLINE_TAGS = new Set("a abbr b bdi bdo br cite code data del dfn em font i img ins kbd label mark q s samp small span strong sub sup time u var wbr".split(" "));
/** Deeper nesting than this is not read. No real article needs it, and it keeps the walk off the edge of the stack. */
const MAX_DEPTH = 200;

function lineOf(node: AnyNode): number {
  return node.sourceCodeLocation?.startLine ?? 0;
}

/** Author and dates from a JSON-LD value, read as data and never run. */
function fromJsonLd(value: unknown, meta: Meta, depth = 0): void {
  if (!value || typeof value !== "object" || depth > 3) return;
  if (Array.isArray(value)) {
    for (const entry of value.slice(0, 20)) fromJsonLd(entry, meta, depth + 1);
    return;
  }
  const node = value as Record<string, unknown>;
  const author: unknown = Array.isArray(node.author) ? node.author[0] : node.author;
  const name = typeof author === "string" ? author : author && typeof author === "object" ? (author as Record<string, unknown>).name : "";
  if (!meta.author && typeof name === "string") meta.author = squash(name).slice(0, 120);
  if (!meta.published && typeof node.datePublished === "string") meta.published = node.datePublished.slice(0, 60);
  if (!meta.updated && typeof node.dateModified === "string") meta.updated = node.dateModified.slice(0, 60);
  fromJsonLd(node["@graph"], meta, depth + 1);
}

/** Tags that never nest without limit: void ones, those the parser closes by itself and the shapes inside an svg. */
const FLAT_TAGS = new Set(
  "area base br col embed hr img input link meta source track wbr p li dt dd tr td th thead tbody tfoot option html head body path circle rect line polyline polygon ellipse use stop".split(" "),
);

/** Drops tags nested deeper than MAX_DEPTH and keeps their text. The parser walks its open tags for each new one, so thousands of unclosed tags would cost it many seconds. */
function flatten(html: string): string {
  let depth = 0;
  let dropped = 0;
  return html.replace(/<(\/?)([a-z][a-z0-9]{0,30})(?=[\s/>])[^<>]{0,5000}>/gi, (tag, slash: string, name: string) => {
    if (FLAT_TAGS.has(name.toLowerCase())) return tag;
    if (!slash) {
      if (depth < MAX_DEPTH) depth += 1;
      else dropped += 1;
      return dropped ? "" : tag;
    }
    if (dropped) {
      dropped -= 1;
      return "";
    }
    depth = Math.max(0, depth - 1);
    return tag;
  });
}

/** The article in an HTML draft as blocks: the first article element, else main, else the body without its navigation. */
function parseHtml(draft: string): Parsed {
  const $ = cheerio.load(flatten(draft), { sourceCodeLocationInfo: true });
  const out = emptyParsed();
  const content = (selector: string) => squash($(selector).first().attr("content") ?? "").slice(0, 400);
  out.meta.title = squash($("title").first().text()).slice(0, 300);
  out.meta.description = content('meta[name="description"]') || content('meta[property="og:description"]');
  out.meta.author =
    content('meta[name="author"]') ||
    squash($('[rel="author"], [itemprop="author"], .author, .byline').first().text())
      .replace(/^(?:written\s+)?by\s+/i, "")
      .slice(0, 120);
  out.meta.published = content('meta[property="article:published_time"]') || squash($("time[datetime]").first().attr("datetime") ?? "").slice(0, 60);
  out.meta.updated = content('meta[property="article:modified_time"]');
  out.meta.canonical = squash($('link[rel="canonical"]').first().attr("href") ?? "").slice(0, 300);
  $('script[type="application/ld+json"]')
    .slice(0, 5)
    .each((_, element) => {
      const raw = $(element).text();
      if (raw.length > 50_000) return;
      try {
        fromJsonLd(JSON.parse(raw), out.meta);
      } catch {
        // Not JSON. Structured data is optional, so a broken block is skipped.
      }
    });

  /** Reader text under these nodes, less the tags in `skip`, with the links and pictures met on the way. */
  const read = (nodes: AnyNode[], skip: string[]): Inline => {
    let text = "";
    let last = "";
    const add = (more: string) => {
      if (!more) return;
      text += more;
      last = more[more.length - 1];
    };
    const links: Link[] = [];
    const code: [number, number][] = [];
    const visit = (node: AnyNode, depth: number) => {
      if (node.type === "text") {
        const data = node.data.replace(/\s+/g, " ");
        add(last === " " || !last ? data.trimStart() : data);
        return;
      }
      if (node.type !== "tag" || depth > MAX_DEPTH) return;
      const name = node.name;
      if (SKIPPED_TAGS.has(name) || skip.includes(name)) return;
      if (name === "img") {
        out.pictures.push({ alt: node.attribs.alt ?? null, src: node.attribs.src ?? "", line: lineOf(node) });
        return;
      }
      const at = text.length;
      for (const child of node.children) visit(child, depth + 1);
      if (name === "a" && node.attribs.href !== undefined) links.push({ href: node.attribs.href, text: text.slice(at).trim(), at });
      if (name === "code" || name === "kbd" || name === "samp") code.push([at, text.length]);
      if (!INLINE_TAGS.has(name) || name === "br") add(last === " " ? "" : " ");
    };
    for (const node of nodes) visit(node, 0);
    return { text: text.trimEnd(), links, code };
  };
  const emit = (kind: BlockKind, nodes: AnyNode[], line: number, level = 0, ordered = false) => {
    const found = read(nodes, kind === "item" ? ["ul", "ol"] : kind === "cell" ? ["table"] : []);
    const words = countWords(found.text);
    if (words) out.blocks.push({ kind, level, ...found, line, ordered, words });
  };
  const list = (node: Element, depth: number) => {
    for (const child of node.children) {
      if (child.type !== "tag" || child.name !== "li" || depth > MAX_DEPTH) continue;
      emit("item", [child], lineOf(child), 0, node.name === "ol");
      for (const nested of child.children) if (nested.type === "tag" && (nested.name === "ul" || nested.name === "ol")) list(nested, depth + 1);
    }
  };
  const walk = (parent: Element, depth: number) => {
    let run: AnyNode[] = [];
    const flush = () => {
      if (run.length) emit("paragraph", run, lineOf(run[0]));
      run = [];
    };
    for (const node of parent.children) {
      if (node.type === "text" || (node.type === "tag" && INLINE_TAGS.has(node.name))) {
        run.push(node);
        continue;
      }
      flush();
      if (node.type !== "tag" || SKIPPED_TAGS.has(node.name) || depth > MAX_DEPTH) continue;
      const name = node.name;
      if (/^h[1-6]$/.test(name)) emit("heading", [node], lineOf(node), Number(name[1]));
      else if (name === "p") emit("paragraph", [node], lineOf(node));
      else if (name === "blockquote") emit("quote", [node], lineOf(node));
      else if (name === "figcaption" || name === "dt" || name === "dd" || name === "summary") emit("cell", [node], lineOf(node));
      else if (name === "pre") out.blocks.push({ kind: "code", level: 0, text: $(node).text(), line: lineOf(node), links: [], ordered: false, words: 0, code: [] });
      else if (name === "ul" || name === "ol") {
        out.lists += 1;
        list(node, depth + 1);
      } else if (name === "table") {
        out.tables += 1;
        $(node)
          .find("th, td")
          .each((_, cell) => emit("cell", [cell], lineOf(cell)));
      } else if (parent.name !== "body" || (name !== "footer" && (name !== "header" || $(node).find("h1").length > 0))) {
        // A footer or header straight under body belongs to the site, unless the header carries the post's H1.
        walk(node, depth + 1);
      }
    }
    flush();
  };
  const root = $("article").first().get(0) ?? $("main").first().get(0) ?? $("body").first().get(0);
  if (root) walk(root, 0);
  return out;
}

/** HTML when the draft is built from block tags and not from markdown headings. A few tags inside markdown do not count. */
function looksLikeHtml(text: string): boolean {
  // Tags shown as code say nothing about the draft around them.
  const draft = text.replace(/^ {0,3}```[\s\S]*?^ {0,3}```/gm, "").replace(/`[^`\n]*`/g, "");
  const blocks = draft.match(/<(?:p|h[1-6])[\s>]/gi)?.length ?? 0;
  const atx = draft.match(/^#{1,6}\s/gm)?.length ?? 0;
  if (atx > 0 && blocks <= atx * 3) return false;
  return blocks >= 3 || (blocks >= 1 && /^\s*<(?:!doctype html|html|head|body|article|main|section|div|header|h1|p)[\s>]/i.test(draft));
}

/* -------------------------------------------------------------------------- */
/* grade_post: sentences, figures and sources                                  */
/* -------------------------------------------------------------------------- */

interface Sentence {
  text: string;
  /** Offset in the block's text where the sentence starts. */
  at: number;
  words: number;
  block: Block;
  /** Carries a link or a citation mark. */
  linked: boolean;
}

const ABBREVIATIONS = new Set(["mr", "mrs", "ms", "dr", "prof", "sr", "jr", "st", "vs", "etc", "e.g", "i.e", "eg", "ie", "inc", "ltd", "co", "fig", "approx", "dept", "u.s", "u.k", "a.m", "p.m", "al", "cf"]);
const CLOSERS = new Set([".", "!", "?", '"', "'", "\u201d", "\u2019", ")", "]"]);

/**
 * [start, end) of each sentence. A full stop ends one only when a space
 * follows, the next word does not start in lower case, and the word before it
 * is not an abbreviation or an initial. One pass, no backtracking.
 */
function sentenceSpans(text: string): [number, number][] {
  const spans: [number, number][] = [];
  let start = 0;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (ch === "\u3002" || ch === "\uff01" || ch === "\uff1f") {
      // Chinese and Japanese stops end a sentence with no space after them.
      let end = i + 1;
      while (text[end] === " " || text[end] === "\u300d") end += 1;
      spans.push([start, end]);
      start = end;
      i = end - 1;
      continue;
    }
    if (ch !== "." && ch !== "!" && ch !== "?") continue;
    let end = i + 1;
    while (end < text.length && CLOSERS.has(text[end])) end += 1;
    let next = end;
    while (next < text.length && text[next] === " ") next += 1;
    let stops = next > end || end === text.length;
    if (stops && ch === "." && end === i + 1) {
      let from = i;
      while (from > start && i - from < 12 && /[\p{L}.]/u.test(text[from - 1])) from -= 1;
      const word = text.slice(from, i).toLowerCase();
      const initial = word.length === 1 && text[from] !== word;
      if (ABBREVIATIONS.has(word) || initial || (next < text.length && /\p{Ll}/u.test(text[next]))) stops = false;
    }
    if (stops) {
      spans.push([start, end]);
      start = next;
    }
    i = Math.max(i, (stops ? next : end) - 1);
  }
  if (start < text.length) spans.push([start, text.length]);
  return spans;
}

function sentencesOf(block: Block): Sentence[] {
  const out: Sentence[] = [];
  for (const [start, end] of sentenceSpans(block.text)) {
    const text = block.text.slice(start, end);
    const words = countWords(text);
    if (words) out.push({ text, at: start, words, block, linked: block.links.some((link) => link.at >= start && link.at < end) });
  }
  return out;
}

/** Figures that read as claims: money, percentages, multiples, large counts and ratios. Years, versions and plain small numbers are not. */
const FIGURE =
  /[$\u20ac\u00a3]\s?\d[\d,.]*(?:\s?(?:k|m|bn|million|billion|thousand)\b)?|\b(?!100\s?(?:%|per))\d+(?:[.,]\d+)?\s?(?:%|percent\b|per cent\b)|\b\d+(?:\.\d+)?\s?(?:k|m|bn)\+? (?=(?:users|customers|people|developers|downloads|installs|visitors|subscribers|companies|businesses|teams|members|views|sales)\b)|\b\d+(?:\.\d+)?x\b|\b\d{1,3}(?:,\d{3})+\b|\b\d+(?:\.\d+)?\s(?:million|billion|trillion|thousand)\b|\b\d+ (?:in|out of) \d+\b|\b(?:one|two|three|four|five|six|seven|eight|nine) (?:in|out of) (?:two|three|four|five|six|seven|eight|nine|ten|\d+)\b|\b(?:doubled|tripled|quadrupled|halved)(?=\s(?:our|their|the|its|his|her|sales|revenue|traffic|in (?!size\b|volume\b|bulk\b)|from|to|last|this|since|after|over|within|between)\b)|\b(?:two|three|four|five|ten)fold (?:increase|rise|growth|gain|drop)\b/gi;

const SOURCE_PHRASE =
  /\baccording to\b|\bsource:|\bcited? (?:in|by)\b|\b(?:reported|published|measured|surveyed|estimated|documented) by\b|\b(?:data|figures?|numbers?|results?|survey|study|report|research|benchmarks?|pricing|docs|documentation|changelog|release notes) (?:from|by)\b|\bet al\b|\(\d{4}\)/i;
/** A capitalised name followed by a reporting word ("Gartner estimates", "Stack Overflow's 2024 survey"). Sentence openers such as "The" do not count as names. */
const NAMED_SOURCE =
  /\b(?!(?:The|A|An|This|That|These|Those|Our|Their|One|Some|Many|Most|Recent|New|It|In|And|But|For|Each|Every|Its|His|Her|My|Your|We|They|You|If|When|While|As|On|At|By|With|From|To|Of|Or|So|No|Not|All|Any|Both|Such|More|Less|Few|Several|Experts?|Studies|Research|Researchers|Scientists|Analysts|Surveys|Statistics|Critics|Observers|Reports|Data|Industry|Market|Numerous|Various|According|What|How|Why|There|Here|Users|Customers|Companies|Businesses|People|Marketers|Developers)\b)[A-Z][A-Za-z0-9&'-]{1,30}(?: [A-Z0-9][A-Za-z0-9&'-]{0,30}){0,3}(?:'s)?,? (?:\d{4} )?(?:reports?|reported|found|finds|says|said|states?|stated|estimates?|estimated|measured|surveyed?|study|data|research|documentation|docs|benchmarks?|pricing page|changelog|release notes)\b/;
const OWN_MEASURE =
  /\b(?:we|i|our|my)\b[^.!?]{0,60}\b(?:measured|tested|timed|counted|tracked|recorded|benchmarked|logged|ran|saw|found|cut|reduced|grew|dropped|spent|paid|saved|went from|took)\b|\bin (?:our|my) (?:tests?|testing|data|logs|case|experience|benchmarks?|own)\b|\b(?:our|my) (?:own )?(?:data|numbers|logs|analytics|records|tests?|benchmarks?|measurements?|bill|invoice)\b/i;

/** Says where the figures around it come from, and that the writer collected them: "These figures come from 41 kitchens my crew finished". */
const OWN_FIGURES =
  /\b(?:these|those|the|all|both|my|our) (?:[a-z]+ )?(?:figures?|numbers?|percentages?|shares?|averages?|amounts?|results?|data|costs?|times?) (?:here |above |below )?(?:all )?(?:come|comes|came|are|is|were|was) (?:taken |drawn |worked out )?(?:from|based on) (?![^.!?]{0,80}\b(?:stud(?:y|ies)|surveys?|reports?|articles?|research|websites?|online|internet|blogs?|posts?)\b)[^.!?]{0,80}\b(?:we|i|our|my)\b/i;
/** A count of the writer's own work: "across 41 kitchens we finished", "from our last 41 jobs". */
const OWN_SAMPLE =
  /\b(?:from|across|over|on) (?:the |all |these )?(?:last |past )?\d[\d,]* (?:[a-z-]+ ){1,3}(?:that )?(?:we|i|(?:our|my) (?:[a-z]+ )?(?:crew|team|shop|firm|company|staff|studio|clinic)) (?:have |had )?(?:finished|completed|built|did|installed|fitted|made|shipped|ran|served|handled|treated|delivered|baked|repaired|sold|worked on)\b|\b(?:from|across|over) (?:our|my) (?:own |last |past |first |previous )*\d/i;
/** The writer's own number moving. It vouches for its own sentence only, and never for a market or for other people. */
const OWN_CHANGE =
  /\b(?:our|my) (?!(?:[a-z]+ )?(?:industry|sector|market|economy|country|nation|city|state|region|government|world|society|generation|field|profession)\b)(?!(?:competitors?|customers|clients|users|readers|neighbou?rs|peers)\b)(?:[a-z-]+ ){1,4}(?:fell|rose|climbed|jumped|slipped|improved|increased|decreased|doubled|tripled|halved|averaged|shrank|went (?:up|down)) (?:from |to |by |at |about |around |only |nearly |almost )*[$\u20ac\u00a3]?\d/i;

/** Wording that puts a price or a fee on something the reader can buy. */
const PRICE_WORD =
  /\b(?:costs?|costing|priced?|prices?|pricing|fees?|charges?|charged|deposits?|discounts?|commission|tickets?|refunds?|plans?|sells? for|starts? (?:at|from)|starting (?:at|from)|free (?:over|above|under)|orders? (?:over|above|under)|each|apiece|pay|off|vat|tax)\b|\b(?:per|an?|every) (?:month|year|week|day|night|hour|person|seat|user|transaction|charge|order|item|loaf|bag|box|kg|kilo|lb|pound|litre|slice|class|session|visit)\b|\/ ?(?:mo|month|yr|year|week|day|night|hour|user|seat|kg|lb)\b/i;
/** A bare price: "rye is $5", "for $5", "from $5". The money comes right after. */
const PRICE_LEAD = /\b(?:is|are|for|from|at|only|just|now)\s$/i;
/** Wording that makes the same figure a claim about the world, which does need a source. */
const MARKET_CLAIM =
  /\b(?:average|averages|typical|typically|median|usually|industry|industries|market|markets|companies|businesses|organi[sz]ations|firms|employers|consumers|people|americans|households?|families|homeowners|shoppers|patients|nationwide|worldwide|global|globally|economy|spend|spends|spending|spent|loss|losses|lose|loses|revenue|salary|salaries|wages?|income|debt|worth|valued|raised|funding|studies|study|survey|research|rose|risen|rises?|fell|fallen|falls?|grew|grown|jumped|dropped|climbed|soared|increased?|decreased?|inflation|breach(?:es)?|estimated?)\b/i;

/** The writer's own price or fee, which has no outside source to link: "the loaf costs $4", "2.9% per transaction". */
function isOwnPrice(sentence: Sentence, figure: string, index: number): boolean {
  const text = sentence.text.slice(0, 600);
  const money = /^[$\u20ac\u00a3]/.test(figure);
  if ((!money && !figure.endsWith("%") && !/per ?cent$/i.test(figure)) || /\d\s?(?:k|m|bn|million|billion|thousand)$/i.test(figure) || MARKET_CLAIM.test(text)) return false;
  // A share of people or things is a claim even when a price stands next to it.
  if (!money) return /^\s?(?:off|discount|deposit|fee|commission|vat|tax|(?:[a-z]+ )?(?:fee|charge|discount|deposit|commission)|(?:\+|plus|and) [$\u20ac\u00a3]|(?:per|an?|every|each|on each) (?:transaction|sale|order|charge|booking|payment)|of (?:the|each|every|your) (?:price|total|order|sale|booking|bill|payment|transaction))\b/i.test(sentence.text.slice(index + figure.length, index + figure.length + 60)) || /^\s?\+ ?(?:[$\u20ac\u00a3]\d|\d{1,3} ?(?:cents?|p)\b)/.test(sentence.text.slice(index + figure.length, index + figure.length + 16)) || /\b(?:fee|deposit|commission|discount|vat)(?: (?:is|of|at))? $/i.test(sentence.text.slice(Math.max(0, index - 40), index));
  // A price list: a short item that is a name and an amount.
  const before = sentence.text.slice(Math.max(0, index - 80), index);
  const listed = sentence.words <= 8 && (sentence.block.kind === "item" || /: ?$/.test(before));
  // "A croissant is $3.50, a coffee $2": the second price leans on the first.
  const second = /\b(?:is|are|for|from|at) [$\u20ac\u00a3]\d[\d.,]* ?(?:,|and) [a-z ]{2,40} $/i.test(before);
  return listed || second || PRICE_WORD.test(text) || PRICE_LEAD.test(sentence.text.slice(Math.max(0, index - 12), index));
}

/** A reader can trace a figure in this sentence: a link, a citation mark, a named source or the writer's own measurement. Only the first 600 characters are read, which bounds the work on a runaway sentence. */
function isSourced(sentence: Sentence): boolean {
  const text = sentence.text.slice(0, 600);
  return sentence.linked || SOURCE_PHRASE.test(text) || NAMED_SOURCE.test(text) || OWN_MEASURE.test(text) || OWN_SAMPLE.test(text);
}

/** A rule-based syllable count. Good enough for a reading ease estimate, and the reply says it is one. */
function syllables(word: string): number {
  const letters = word.toLowerCase().replace(/[^a-z]/g, "");
  if (letters.length <= 3) return letters ? 1 : 0;
  const groups = letters
    .replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, "")
    .replace(/^y/, "")
    .match(/[aeiouy]{1,2}/g);
  return Math.max(1, groups?.length ?? 0);
}

function hostOf(url: string): string {
  const match = /^(?:https?:)?\/\/([^/\s?#:]{1,200})/i.exec(url);
  return match ? match[1].toLowerCase().replace(/^www\./, "") : "";
}

type LinkKind = "internal" | "external" | "other";

/** A relative address, or one on the draft's own host, is internal. Fragments, mail and phone links are neither. */
function linkKind(href: string, ownHost: string): LinkKind {
  const url = href.trim();
  if (!url || /^(?:#|mailto:|tel:|javascript:|data:)/i.test(url)) return "other";
  const host = hostOf(url);
  if (!host) return /^[a-z][a-z0-9+.-]{0,20}:/i.test(url) ? "other" : "internal";
  return ownHost && (host === ownHost || host.endsWith(`.${ownHost}`)) ? "internal" : "external";
}

const STOPWORDS = new Set("a an and are as at be best by can do does for from how i in is it my of on or our should the to vs what when which who why will with you your".split(" "));

function stem(word: string): string {
  if (word.length < 4) return word;
  if (word.endsWith("ies")) return `${word.slice(0, -3)}y`;
  return word.endsWith("s") && !word.endsWith("ss") ? word.slice(0, -1) : word;
}

/** The words of a phrase that carry meaning, lower case and without plural endings, so "replicas" matches "replica". */
function keyWords(text: string): string[] {
  const words = text
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
  const heavy = words.filter((word) => word.length > 1 && !STOPWORDS.has(word));
  // "C vs R" and "what is it" have only small words, so there they count.
  return [...new Set((heavy.length ? heavy : words).map(stem))];
}

/* -------------------------------------------------------------------------- */
/* grade_post: facts about the draft                                           */
/* -------------------------------------------------------------------------- */

interface Section {
  /** null for the intro: everything before the first section heading. */
  heading: Block | null;
  blocks: Block[];
  words: number;
}

/** Everything the rules read, worked out once. */
interface Facts {
  input: Grade;
  draft: string;
  parsed: Parsed;
  /** The first H1, which is the on-page title. */
  titleBlock: Block | null;
  h1Count: number;
  title: string;
  /** Where the title came from, in words a finding can use. */
  titleFrom: string;
  description: string;
  author: string;
  /** A publish or update date is visible or declared somewhere in the draft. */
  dated: boolean;
  /** Section headings: every heading except the title. */
  headings: Block[];
  sections: Section[];
  headingOf: Map<Block, string>;
  /** Paragraphs, list items and quotes, in order. */
  prose: Block[];
  paragraphs: Block[];
  sentences: Sentence[];
  sentencesIn: Map<Block, Sentence[]>;
  /** The first paragraph before any section heading, or the list that stands in for it. */
  opening: Block | null;
  /** All prose joined by newlines, for phrase scans, with the offset where each block starts. */
  text: string;
  starts: number[];
  /** Code and quotation spans per block, filled in as rules ask for them. */
  mentions: Map<Block, [number, number][]>;
  links: { link: Link; block: Block; kind: LinkKind }[];
  ownHost: string;
  /** Key words of primary_query. Empty when it was not passed. */
  query: string[];
  format: Format | null;
  specialist: boolean;
  /** Figures that read as claims, each with whether a source is near it. */
  figures: { text: string; sentence: Sentence; sourced: boolean; ownPrice: boolean }[];
  readingEase: number;
  stats: GradePostOutput["stats"];
}

const MONTH = "(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|June?|July?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)";
const DATE_TEXT = new RegExp(`\\b\\d{4}-\\d{2}-\\d{2}\\b|\\b\\d{1,4}/\\d{1,2}/\\d{2,4}\\b|\\b${MONTH}\\.? \\d{1,2}(?:st|nd|rd|th)?,? \\d{4}\\b|\\b\\d{1,2}(?:st|nd|rd|th)? ${MONTH}\\.?,? \\d{4}\\b`, "i");
/** A group that signs a post: "the Tempo team", "the editors". It must end the byline, so "By the end the team had moved" is a sentence. */
const TEAM = "(?:[Tt]he|[Oo]ur) (?:[\\p{L}\\p{N}&.'-]{1,30} ){0,4}(?:[Tt]eam|[Ss]taff|[Ee]ditors|[Nn]ewsroom)(?=\\s*(?:$|[,|\u00b7\u2022(\u2013\u2014-]|on\\b|\\d))";
const BYLINE = new RegExp(`^(?:(?:[Ww]ritten|[Pp]osted|[Pp]ublished|[Rr]eviewed|[Ee]dited) )?[Bb]y:?\\s+(${TEAM}|\\p{Lu}[\\p{L}.'-]{0,30}(?:\\s+\\p{Lu}[\\p{L}.'-]{0,30}){0,4})|^[Aa]uthor:\\s*(\\S.{0,80})`, "u");
const DATE_LINE = /^(?:first published|published|updated|last updated|last reviewed|posted|date)\b/i;
/** The name after "by" in a line already known to be a byline or date line. */
const BY_NAME = new RegExp(`\\b[Bb]y\\s+(${TEAM}|\\p{Lu}[\\p{L}.'-]{0,30}(?:\\s+\\p{Lu}[\\p{L}.'-]{0,30}){0,4})`, "u");
const MONTH_YEAR = new RegExp(`\\b${MONTH} \\d{4}\\b`, "i");
/** "By tempo, 12 December 2026": the date is certain even when the name is not one we can read. */
const BY_WITH_DATE = new RegExp(`^by\\b[^,|.!?]{1,60}[,|]\\s*(?:${DATE_TEXT.source})$`, "i");
/** "12 December 2026 by Mira Shah". */
const DATE_THEN_BY = new RegExp(`^(?:${DATE_TEXT.source})[\\s,|]*by\\s`, "i");
const SPECIALIST = /\b(?:engineers?|developers?|programmers?|researchers?|scientists?|doctors?|clinicians?|physicians?|lawyers?|attorneys?|academics?|experts?|specialists?|professionals?|admins?|administrators?|devops|sres?|analysts?|architects?|technical)\b/i;

/** A short line near the top or the end that only names the author or the date. It is metadata, not the opening paragraph. */
function isMetaLine(block: Block): boolean {
  if (block.kind !== "paragraph" || block.words > 16) return false;
  const text = block.text.slice(0, 200);
  const named = BYLINE.exec(text);
  // "By Friday we had it done" is a sentence: a byline names a person and little else.
  if (named) return ((named[1] ?? named[2] ?? "").split(/\s+/).length >= 2 || block.words <= 4) && (block.words <= 8 || DATE_TEXT.test(text));
  if (BY_WITH_DATE.test(text)) return true;
  return DATE_LINE.test(text) ? DATE_TEXT.test(text) || MONTH_YEAR.test(text) : DATE_TEXT.test(text) && (block.words <= 6 || (block.words <= 12 && DATE_THEN_BY.test(text) && BY_NAME.test(text)));
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function readFacts(input: Grade): Facts {
  const draft = unwrap(input.draft);
  const parsed = looksLikeHtml(draft) ? parseHtml(draft) : parseMarkdown(draft);
  const meta = parsed.meta;
  const h1s = parsed.blocks.filter((block) => block.kind === "heading" && block.level === 1);
  const titleBlock = h1s[0] ?? null;

  // Byline and date lines sit next to the title or at the very end. They are read for the author and date, then set aside.
  const firstSection = parsed.blocks.findIndex((block) => block.kind === "heading" && block !== titleBlock);
  const top = parsed.blocks.slice(0, firstSection < 0 ? parsed.blocks.length : firstSection).slice(0, 6);
  const metaLines = new Set([...top, ...parsed.blocks.slice(-2)].filter(isMetaLine));
  let author = meta.author;
  let dated = Boolean(meta.published || meta.updated);
  for (const block of metaLines) {
    const line = block.text.slice(0, 200);
    const named = BYLINE.exec(line) ?? BY_NAME.exec(line);
    if (!author && named) author = squash(named[1] ?? named[2] ?? "");
    if (DATE_TEXT.test(line) || ((DATE_LINE.test(line) || BYLINE.test(line)) && MONTH_YEAR.test(line))) dated = true;
  }
  const body = parsed.blocks.filter((block) => block !== titleBlock && !metaLines.has(block));

  const sections: Section[] = [{ heading: null, blocks: [], words: 0 }];
  const headingOf = new Map<Block, string>();
  for (const block of body) {
    if (block.kind === "heading") sections.push({ heading: block, blocks: [], words: 0 });
    else {
      const section = sections[sections.length - 1];
      section.blocks.push(block);
      section.words += block.words;
      if (section.heading) headingOf.set(block, section.heading.text);
    }
  }
  const headings = body.filter((block) => block.kind === "heading");
  const prose = body.filter((block) => block.kind === "paragraph" || block.kind === "item" || block.kind === "quote");
  const paragraphs = prose.filter((block) => block.kind === "paragraph");
  const sentencesIn = new Map<Block, Sentence[]>(prose.map((block) => [block, sentencesOf(block)]));
  const sentences = prose.flatMap((block) => sentencesIn.get(block) ?? []);

  // A draft that opens on a short list (a TL;DR) is answered by that list, read as one block.
  const intro = sections[0].blocks;
  const lead = intro.filter((block) => block.kind === "item").slice(0, 5);
  const firstParagraph = intro.find((block) => block.kind === "paragraph") ?? null;
  const opening: Block | null =
    firstParagraph ?? (lead.length ? { ...lead[0], text: lead.map((block) => block.text).join(" "), links: [], words: lead.reduce((sum, block) => sum + block.words, 0) } : null);
  if (opening && !sentencesIn.has(opening)) sentencesIn.set(opening, lead.flatMap((block) => sentencesIn.get(block) ?? []));

  const starts: number[] = [];
  let offset = 0;
  for (const block of prose) {
    starts.push(offset);
    offset += block.text.length + 1;
  }

  const title = input.title ?? (meta.title || titleBlock?.text || "");
  const titleFrom = input.title ? "the title you passed" : meta.title ? "the draft's title field" : titleBlock ? "the first H1" : "";
  const ownHost = hostOf(meta.canonical);
  const links = body.flatMap((block) => block.links.map((link) => ({ link, block, kind: linkKind(link.href, ownHost) })));

  const figures: Facts["figures"] = [];
  for (const block of prose) {
    const own = sentencesIn.get(block) ?? [];
    const sourced = own.map(isSourced);
    // "These figures come from 41 kitchens we finished" speaks for the whole paragraph.
    const allOwn = own.some((sentence) => OWN_FIGURES.test(sentence.text.slice(0, 600)));
    own.forEach((sentence, i) => {
      const near = allOwn || sourced[i] || OWN_CHANGE.test(sentence.text.slice(0, 600)) || Boolean(sourced[i - 1]) || Boolean(sourced[i + 1]);
      for (const match of sentence.text.slice(0, 2000).matchAll(FIGURE)) {
        const at = sentence.at + match.index;
        // A figure inside code is a setting or an example value, not a claim.
        if (!block.code.some(([start, end]) => at >= start && at < end)) figures.push({ text: match[0], sentence, sourced: near, ownPrice: isOwnPrice(sentence, match[0].trim(), match.index) });
      }
    });
  }

  const wordCount = body.reduce((sum, block) => sum + block.words, 0) + (titleBlock?.words ?? 0);
  const sentenceWords = sentences.reduce((sum, sentence) => sum + sentence.words, 0);
  let syllableCount = 0;
  for (const sentence of sentences) for (const word of sentence.text.split(/\s+/)) syllableCount += syllables(word);
  const readingEase = sentences.length && sentenceWords ? round1(206.835 - 1.015 * (sentenceWords / sentences.length) - 84.6 * (syllableCount / sentenceWords)) : 0;

  return {
    input,
    draft,
    parsed,
    titleBlock,
    h1Count: h1s.length,
    title,
    titleFrom,
    description: input.meta_description ?? meta.description,
    author,
    dated,
    headings,
    sections,
    headingOf,
    prose,
    paragraphs,
    sentences,
    sentencesIn,
    opening,
    text: prose.map((block) => block.text).join("\n"),
    starts,
    mentions: new Map(),
    links,
    ownHost,
    query: input.primary_query ? keyWords(input.primary_query) : [],
    format: input.format ?? FORMAT_SIGNALS.find((signal) => signal.pattern.test(title.slice(0, 200)))?.format ?? null,
    specialist: SPECIALIST.test(input.audience ?? ""),
    figures,
    readingEase,
    stats: {
      words: wordCount,
      reading_minutes: Math.max(1, Math.ceil(wordCount / 230)),
      sentences: sentences.length,
      avg_sentence_words: sentences.length ? round1(sentenceWords / sentences.length) : 0,
      long_sentences: sentences.filter((sentence) => sentence.words > 25).length,
      paragraphs: paragraphs.length,
      long_paragraphs: paragraphs.filter((block) => block.words > 150).length,
      headings: headings.length,
      question_headings: headings.filter((block) => block.text.trimEnd().endsWith("?")).length,
      links_internal: links.filter((entry) => entry.kind === "internal").length,
      links_external: links.filter((entry) => entry.kind === "external").length,
      images: parsed.pictures.length,
      images_missing_alt: parsed.pictures.filter((picture) => picture.alt === null).length,
      lists: parsed.lists,
      tables: parsed.tables,
      first_answer_words: firstParagraph?.words ?? 0,
      numbers: figures.length,
      numbers_with_source_nearby: figures.filter((figure) => figure.sourced).length,
    },
  };
}

/* -------------------------------------------------------------------------- */
/* grade_post: rules                                                           */
/* -------------------------------------------------------------------------- */

/** Why a rule did not run. Rules that share a reason are listed together in not_checked. */
interface Skip {
  what: string;
  why: string;
}

interface Rule {
  id: string;
  area: Area;
  /** The finding: what is wrong. */
  title: string;
  /** The same check as a statement of what is right, shown in `passed`. */
  pass: string;
  fix: string;
  /** How the writer can confirm the fix by eye. Grading again is always the second check. */
  check?: string;
  impact: number;
  effort: number;
  /** Why the rule cannot judge this draft, or null when it can. A skipped rule never costs points. */
  skip?: (f: Facts) => Skip | null;
  /** The evidence when the rule fires, null when the draft passes. */
  test: (f: Facts) => string | null;
}

const NO_QUERY: Skip = { what: "primary_query was not provided", why: "Pass primary_query to check the query in the title, the opening and the meta description." };
const NO_DESCRIPTION: Skip = { what: "meta_description was not provided", why: "Pass meta_description, or put a description in the front matter, to have it checked." };
const NO_TITLE: Skip = { what: "No title was found", why: "Pass title, or give the draft an H1 or a front matter title." };
const NO_OPENING: Skip = { what: "The draft has no opening paragraph", why: "The opening checks run on the first paragraph before any section heading." };
const NO_SECTIONS: Skip = { what: "The draft has no section headings", why: "Checks on sections and headings run when the draft has at least one heading below the title." };
const NO_QUESTION_HEADINGS: Skip = { what: "The draft has no question headings", why: "This check runs when a heading ends in a question mark." };
const NO_IMAGES: Skip = { what: "The draft has no images", why: "Alt text is checked when the draft has images." };
const NO_LINKS: Skip = { what: "The draft has no links", why: "Link text and link addresses are checked when the draft has links." };
const FEW_SENTENCES: Skip = { what: "The draft has too few sentences to judge", why: "Checks that work on a share of the sentences need at least 10 of them." };
const SHORT_DRAFT: Skip = { what: "The draft is under 300 words", why: "Checks that expect a full post, such as links and sections, are skipped for a short one." };
const UNKNOWN_HOST: Skip = {
  what: "The draft's own address is not known",
  why: "Links with full addresses cannot be sorted into internal and external. Add a canonical address to the front matter, or use relative links for your own pages.",
};
const NOT_CONVERT: Skip = { what: "goal is not convert", why: "Pass goal: convert to check for a call to action." };
const NO_MACHINE_DATE: Skip = { what: "No machine-readable date was found", why: "Date format and order are checked on front matter, meta tags and time elements." };

function otherFormat(f: Facts): Skip {
  return {
    what: "Checks for other post types",
    why: f.format ? `The draft was read as ${f.format}. Pass format if that is wrong.` : "No format was passed and the title does not point at one. Pass format to turn on its checks.",
  };
}

/** Where a block is, in terms a writer can find: its line and the heading it sits under. */
function place(f: Facts, block: Block): string {
  const under = f.headingOf.get(block);
  const parts = [block.line ? `Line ${block.line}` : "", under ? `under "${clip(under, 40).replace(/"/g, "'")}"` : ""].filter(Boolean);
  return parts.length ? parts.join(", ") : "In the draft";
}

/** Draft text inside quotation marks. It is data: shown so the writer can find it, never acted on. */
function quoted(text: string, max = 110): string {
  return `"${clip(squash(text), max).replace(/"/g, "'")}"`;
}

interface Found {
  block: Block;
  /** What to quote: the matched words with a little of what surrounds them. */
  text: string;
  /** The matched words alone, for phrase rules. */
  match?: string;
}

/** The text to quote, starting near the match when the match sits too far in to survive the cut. */
function excerpt({ text, match }: Found): string {
  const at = match ? text.indexOf(match) : -1;
  if (at < 0 || at + (match?.length ?? 0) <= 140) return text;
  const from = text.indexOf(" ", at - 60) + 1;
  return `...${text.slice(from > at || !from ? at : from)}`;
}

/** Evidence for a rule that found one thing or many: the count, where the first one is and what it says, then up to two more matched phrases. */
function cite(f: Facts, found: Found[], unit = "found"): string | null {
  if (!found.length) return null;
  const [first] = found;
  const same = (first.match ?? "").toLowerCase();
  const others = [...new Set(found.slice(1).map((hit) => (hit.match ?? "").toLowerCase()))].filter((match) => match && match !== same).slice(0, 2);
  const also = others.length ? `. Also: ${others.map((match) => quoted(match, 30)).join(", ")}` : "";
  const main = clip(`${found.length > 1 ? `${found.length} ${unit}. First: ` : ""}${place(f, first.block)}: ${quoted(excerpt(first), 150)}`, 240);
  return main.length + also.length <= 240 ? main + also : main;
}

/** A short quotation: an opening mark after a space or at the start, a closing one after a letter. A stray mark opens nothing. */
const QUOTATION = /(?<![^\s(\[])["\u201c](?=\S)[^"\u201c\u201d\n]{0,399}[^\s"\u201c\u201d]["\u201d]/g;

/** The words are shown as code or quoted, so the post talks about them and does not say them. */
function isMention(f: Facts, block: Block, at: number): boolean {
  let spans = f.mentions.get(block);
  if (!spans) {
    spans = [...block.code, ...[...block.text.matchAll(QUOTATION)].map((match): [number, number] => [match.index, match.index + match[0].length])];
    f.mentions.set(block, spans);
  }
  return spans.some(([start, end]) => at >= start && at < end);
}

/** Every match of a phrase pattern in the prose, with the words around it. The pattern must be global and must not cross a line break. Words in code or quotation marks are left out. */
function scan(f: Facts, pattern: RegExp): Found[] {
  const found: Found[] = [];
  let at = 0;
  for (const match of f.text.matchAll(pattern)) {
    while (at + 1 < f.starts.length && f.starts[at + 1] <= match.index) at += 1;
    const block = f.prose[at];
    const local = match.index - f.starts[at];
    if (isMention(f, block, local)) continue;
    const stop = local + Math.min(match[0].length, 90);
    // Whole words only: the cut moves in to the nearest space.
    const before = block.text.indexOf(" ", local - 30);
    const from = local <= 30 ? 0 : before >= 0 && before < local ? before + 1 : local;
    const after = block.text.lastIndexOf(" ", stop + 30);
    const to = stop + 30 >= block.text.length ? block.text.length : after > stop ? after : stop;
    found.push({ block, match: match[0], text: `${from > 0 ? "..." : ""}${block.text.slice(from, to)}${to < block.text.length ? "..." : ""}` });
  }
  return found;
}

function firstSentence(f: Facts, block: Block | null | undefined): Sentence | undefined {
  return block ? f.sentencesIn.get(block)?.[0] : undefined;
}


/** Query words that a text does not use. One miss is allowed in a query of four words or more, since people reorder and drop words. */
function missingFrom(f: Facts, text: string): string[] {
  const words = text.toLowerCase().split(/[^\p{L}\p{N}]+/u);
  const present = new Set(words.map(stem));
  // "set up" answers a query for "setup", and scripts without spaces have no word breaks to match on.
  const joined = words.join("");
  const missing = f.query.filter((word) => !present.has(word) && !((word.length >= 5 || NO_SPACES.test(word)) && joined.includes(word)));
  return missing.length > (f.query.length >= 4 ? 1 : 0) ? missing : [];
}

const needsOpening = (f: Facts) => (f.opening ? null : NO_OPENING);
const needsQuery = (f: Facts) => (f.query.length ? null : NO_QUERY);
const needsSections = (f: Facts) => (f.headings.length ? null : NO_SECTIONS);
const needsSentences = (f: Facts) => (f.sentences.length >= 10 ? null : FEW_SENTENCES);

const ANNOUNCES =
  /\bin this (?:article|post|guide|blog|piece|tutorial)\b|\b(?:this|the following) (?:article|post|guide|blog post|piece|tutorial) (?:will|explores?|covers?|looks|discusses|examines|aims|walks|dives|delves|takes|is going|provides|breaks)\b|\b(?:we|i)(?:'ll|\u2019ll| will| are going to| am going to) (?:explore|look at|discuss|cover|dive|delve|walk|examine|break down|take a)\b|\blet(?:'s|\u2019s| us) (?:dive|explore|take a look|get started|begin|start|break)\b|\b(?:read on|keep reading)\b/i;
const DODGES =
  /\bit (?:all |really )?depends\b|\bthere(?:'s|\u2019s| is) no (?:one|single|simple|easy|right|one-size-fits-all|definitive) (?:answer|solution|way)\b|\bthe answer (?:is not|isn't|isn\u2019t) (?:simple|straightforward|easy|clear)\b|\b(?:many|several|a number of|various) factors\b/i;
const POINTS_ELSEWHERE = /^(?:this(?! (?:week|month|year)\b)|it|that|these(?! days\b)|those|they|here|as (?:mentioned|we|you|noted|discussed)|so|and|but)\b/i;
/** Where the subject of "This ... takes" ends. */
const OPENING_VERB =
  /^(?:is|are|was|were|has|have|had|can|could|will|would|should|must|may|might|does|do|takes?|makes?|means?|gives?|shows?|helps?|works?|needs?|uses?|covers?|explains?|lets?|turns?|keeps?|gets?|goes|comes?|happens?|depends?|lasts?|costs?|walks?|tells?|became|made|took|gave)$/;
/** Words that name the post, not what it is about. */
const POST_WORDS = new Set(["guide", "post", "article", "page", "list", "tutorial", "recipe", "review", "piece", "blog", "story"]);

/** "This banana bread takes 70 minutes" names its subject: a main word of the title comes before the verb. */
function namesSubject(f: Facts, sentence: string): boolean {
  if (!/^th(?:is|ese)\s/i.test(sentence)) return false;
  const words = sentence.slice(0, 200).toLowerCase().split(/[^\p{L}\p{N}]+/u).slice(1, 9);
  const verb = words.findIndex((word) => OPENING_VERB.test(word));
  const subject = words.slice(0, verb < 0 ? 6 : verb).map(stem);
  return keyWords(f.title).some((word) => !POST_WORDS.has(word) && subject.includes(word));
}

const STALLS =
  /^(?:in this section|now that|now, let|let(?:'s|\u2019s| us)|as (?:mentioned|we mentioned|discussed|noted|we saw)|before we|when it comes to|first things first|it(?:'s|\u2019s| is) (?:important|worth|essential|crucial) to)\b/i;
const DEFINES = /\b(?:is|are|was|were|means|refers to|describes|stands for)\b/i;

const ANSWER_RULES: Rule[] = [
  {
    id: "opening-missing",
    area: "answer",
    impact: 5,
    effort: 2,
    title: "No opening paragraph answers the question",
    pass: "The draft opens with a paragraph before the first section heading",
    fix: "Add one paragraph of 40 to 60 words right after the title that gives the direct answer, before any section heading.",
    check: "Read only the title and the first paragraph. A reader who stops there should have the answer.",
    test: (f) =>
      f.opening
        ? null
        : f.headings[0]
          ? clip(`${place(f, f.headings[0])}: the draft goes from the title straight to the heading ${quoted(f.headings[0].text, 80)}`, 240)
          : f.stats.words
            ? "The draft has no paragraph before its first table or code block."
            : "The draft has no text a reader would see.",
  },
  {
    id: "opening-too-long",
    area: "answer",
    impact: 3,
    effort: 2,
    title: "The opening paragraph is too long to quote",
    pass: "The opening paragraph is 80 words or fewer",
    fix: "Cut the first paragraph to 40 to 60 words: the answer, the one condition that changes it and nothing else. Move background below the first heading. The range is a working guide, not a search engine rule.",
    skip: needsOpening,
    test: (f) => (f.opening && f.opening.words > 80 ? clip(`${place(f, f.opening)}: the first paragraph is ${f.opening.words} words. It starts ${quoted(f.opening.text, 90)}`, 240) : null),
  },
  {
    id: "opening-question",
    area: "answer",
    impact: 3,
    effort: 1,
    title: "The post opens with a question instead of the answer",
    pass: "The first sentence is a statement",
    fix: "Replace the opening question with the answer to it. The reader already asked the question by clicking.",
    skip: needsOpening,
    test: (f) => {
      const first = firstSentence(f, f.opening);
      return first && /\?["'\u201d\u2019)]*$/.test(first.text) ? cite(f, [{ block: first.block, text: first.text }]) : null;
    },
  },
  {
    id: "opening-announces",
    area: "answer",
    impact: 4,
    effort: 1,
    title: "The opening describes the post instead of answering",
    pass: "The opening does not announce what the post will cover",
    fix: "Delete the sentence that says what the post will do and put the answer in its place.",
    skip: needsOpening,
    test: (f) => {
      const hit = (f.opening ? (f.sentencesIn.get(f.opening) ?? []) : []).slice(0, 3).find((sentence) => ANNOUNCES.test(sentence.text.slice(0, 400)));
      return hit ? cite(f, [{ block: hit.block, text: hit.text }]) : null;
    },
  },
  {
    id: "opening-dodges",
    area: "answer",
    impact: 3,
    effort: 2,
    title: "The opening avoids committing to an answer",
    pass: "The opening commits to an answer",
    fix: "Give the answer for the most common case first, then name the one or two conditions that change it.",
    skip: needsOpening,
    test: (f) => {
      const match = f.opening ? DODGES.exec(f.opening.text.slice(0, 1200)) : null;
      return match && f.opening ? clip(`${place(f, f.opening)}: the first paragraph says ${quoted(match[0], 60)} before it gives an answer.`, 240) : null;
    },
  },
  {
    id: "opening-not-standalone",
    area: "answer",
    impact: 2,
    effort: 1,
    title: "The first sentence does not stand alone",
    pass: "The first sentence makes sense quoted alone",
    fix: "Start the first sentence with the subject by name, so it still makes sense when it is quoted without the title above it.",
    skip: needsOpening,
    test: (f) => {
      const first = firstSentence(f, f.opening);
      return first && POINTS_ELSEWHERE.test(first.text) && !namesSubject(f, first.text) ? cite(f, [{ block: first.block, text: first.text }]) : null;
    },
  },
  {
    id: "query-not-in-opening",
    area: "answer",
    impact: 4,
    effort: 2,
    title: "The search query is not in the opening",
    pass: "The words of the query appear in the first 100 words",
    fix: "Use the words of the query once in the first two sentences, in a natural sentence. Do not repeat them to fill space.",
    skip: (f) => needsQuery(f) ?? needsOpening(f),
    test: (f) => {
      const missing = missingFrom(f, f.text.slice(0, 2400).split(/\s+/).slice(0, 100).join(" "));
      return missing.length ? clip(`Missing from the first 100 words: ${missing.slice(0, 6).map((word) => quoted(word, 30)).join(", ")}. The query is ${quoted(f.input.primary_query ?? "", 80)}.`, 240) : null;
    },
  },
  {
    id: "definition-missing",
    area: "answer",
    impact: 4,
    effort: 2,
    title: "The first sentence does not define the term",
    pass: "The first sentence defines the term",
    fix: 'Open with one sentence that names the term and says what it is, in the shape "X is ...", then add detail.',
    skip: (f) => (f.format === "glossary" ? needsOpening(f) : otherFormat(f)),
    test: (f) => {
      const first = firstSentence(f, f.opening);
      return first && !(DEFINES.test(first.text.slice(0, 400)) && first.words <= 40) ? cite(f, [{ block: first.block, text: first.text }]) : null;
    },
  },
  {
    id: "section-opens-slow",
    area: "answer",
    impact: 3,
    effort: 3,
    title: "Sections do not open with their point",
    pass: "Sections open with their point",
    fix: "Start each section with one sentence of 25 words or fewer that gives its point. A reader who reads only first sentences should still follow the post.",
    check: "Read the first sentence under each heading in order. Together they should tell the whole post.",
    skip: needsSections,
    test: (f) => {
      const firsts = f.sections.filter((section) => section.heading).flatMap((section) => firstSentence(f, section.blocks.find((block) => f.sentencesIn.has(block))) ?? []);
      const slow = firsts.filter((sentence) => sentence.words > 30 || STALLS.test(sentence.text));
      return slow.length >= Math.max(1, Math.ceil(firsts.length / 4)) ? cite(f, slow.map((sentence) => ({ block: sentence.block, text: sentence.text })), "sections open slowly") : null;
    },
  },
  {
    id: "question-answer-late",
    area: "answer",
    impact: 3,
    effort: 2,
    title: "A question heading is not answered straight away",
    pass: "Question headings are answered in the first paragraph under them",
    fix: "Answer each question heading in the first sentence under it, and keep that first paragraph to 80 words or fewer. The limit is a working guide.",
    skip: (f) => (f.stats.question_headings ? null : NO_QUESTION_HEADINGS),
    test: (f) => {
      const late: Found[] = [];
      for (const section of f.sections) {
        const block = section.heading?.text.trimEnd().endsWith("?") ? section.blocks.find((candidate) => f.sentencesIn.has(candidate)) : undefined;
        const first = firstSentence(f, block);
        if (block && first && (block.words > 80 || first.text.trimEnd().endsWith("?"))) late.push({ block, text: first.text });
      }
      return cite(f, late, "question headings are answered late");
    },
  },
];

const VAGUE_ANCHOR = /^(?:click here|here|read more|learn more|more|this|this link|this article|this post|this page|link|source|website|check it out|see here|find out more)$/i;
const PLACEHOLDER_HREF = /^(?:#|todo|tbd|link|url|your-link|xxx|\.\.\.)$/i;
const PLACEHOLDER_HOST = /^(?:example\.(?:com|org|net)|yoursite\.com|yourdomain\.com|your-site\.com|domain\.com|website\.com)$/;

function sameWords(a: string, b: string): number {
  const left = keyWords(a);
  const right = new Set(keyWords(b));
  return left.length && right.size ? left.filter((word) => right.has(word)).length / Math.min(left.length, right.size) : 1;
}

const SEARCH_RULES: Rule[] = [
  {
    id: "title-missing",
    area: "search",
    impact: 5,
    effort: 1,
    title: "The post has no title",
    pass: "The post has a title",
    fix: "Add an H1 at the top, or pass title. Say what the post delivers in 60 characters or fewer.",
    test: (f) => (f.title ? null : "No title was passed, and the draft has no H1, title tag or front matter title."),
  },
  {
    id: "title-length",
    area: "search",
    impact: 2,
    effort: 1,
    title: "The title length is outside the working range",
    pass: "The title is 15 to 60 characters",
    fix: "Rewrite the title to between 15 and 60 characters with the main words first. Google sets no limit, but long titles are often cut short in results, so treat 60 as a guide.",
    skip: (f) => (f.title ? null : NO_TITLE),
    test: (f) => (f.title.length > 60 || (f.title.length < 15 && !NO_SPACES.test(f.title)) ? clip(`${quoted(f.title, 100)} is ${f.title.length} characters. It comes from ${f.titleFrom}.`, 240) : null),
  },
  {
    id: "title-query-missing",
    area: "search",
    impact: 4,
    effort: 1,
    title: "The title does not use the search query",
    pass: "The title uses the words of the query",
    fix: "Put the words of the query in the title, close to the start, in the order people type them.",
    skip: (f) => needsQuery(f) ?? (f.title ? null : NO_TITLE),
    test: (f) => {
      const missing = missingFrom(f, f.title);
      return missing.length ? clip(`Missing from ${quoted(f.title, 80)}: ${missing.slice(0, 6).map((word) => quoted(word, 30)).join(", ")}.`, 240) : null;
    },
  },
  {
    id: "title-h1-mismatch",
    area: "search",
    impact: 2,
    effort: 1,
    title: "The title and the H1 say different things",
    pass: "The title and the H1 agree",
    fix: "Make the H1 and the title tag describe the same thing. They may differ in wording, not in subject.",
    skip: (f) => (f.titleBlock && f.title && f.titleFrom !== "the first H1" ? null : { what: "Only one title was found", why: "The title and the H1 are compared when the draft has both." }),
    test: (f) => (f.titleBlock && sameWords(f.title, f.titleBlock.text) < 0.5 ? clip(`Title: ${quoted(f.title, 80)}. H1 on line ${f.titleBlock.line}: ${quoted(f.titleBlock.text, 80)}.`, 240) : null),
  },
  {
    id: "meta-description-length",
    area: "search",
    impact: 2,
    effort: 1,
    title: "The meta description length is outside the working range",
    pass: "The meta description is 70 to 170 characters",
    fix: "Write one or two sentences of about 120 to 160 characters that give the answer and say who the post is for. The range is a display guide, not a Google rule.",
    skip: (f) => (f.description ? null : NO_DESCRIPTION),
    test: (f) => (f.description.length < 70 || f.description.length > 170 ? clip(`The description is ${f.description.length} characters: ${quoted(f.description, 120)}`, 240) : null),
  },
  {
    id: "meta-description-repeats-title",
    area: "search",
    impact: 2,
    effort: 1,
    title: "The meta description repeats the title",
    pass: "The meta description adds to the title",
    fix: "Use the description for what the title has no room for: the answer in short and who the post is for.",
    skip: (f) => (f.description ? (f.title ? null : NO_TITLE) : NO_DESCRIPTION),
    // A short title such as a product name may well open a good description.
    test: (f) => (countWords(f.title) >= 4 && squash(f.description).toLowerCase().startsWith(squash(f.title).toLowerCase()) ? clip(`The description starts with the title: ${quoted(f.description, 120)}`, 240) : null),
  },
  {
    id: "meta-description-query-missing",
    area: "search",
    impact: 2,
    effort: 1,
    title: "The meta description does not use the search query",
    pass: "The meta description uses the words of the query",
    fix: "Use the words of the query once in the description, in a natural sentence.",
    skip: (f) => needsQuery(f) ?? (f.description ? null : NO_DESCRIPTION),
    test: (f) => {
      const missing = missingFrom(f, f.description);
      return missing.length ? clip(`Missing from the description: ${missing.slice(0, 6).map((word) => quoted(word, 30)).join(", ")}.`, 240) : null;
    },
  },
  {
    id: "keyword-stuffing",
    area: "search",
    impact: 4,
    effort: 3,
    title: "The search query is repeated too often",
    pass: "The query is not repeated to fill space",
    fix: "Keep the exact query in the title and the opening, then write normally. Replace the other repeats with the plain noun, or cut the sentence.",
    skip: needsQuery,
    test: (f) => {
      const phrase = squash(f.input.primary_query ?? "").toLowerCase();
      const text = f.text.toLowerCase();
      let count = 0;
      for (let at = text.indexOf(phrase); at >= 0; at = text.indexOf(phrase, at + phrase.length)) {
        // "ai" inside "rain" is not a repeat of the query.
        if (NO_SPACES.test(phrase) || !(WORD_CHAR.test(text[at - 1] ?? "") || WORD_CHAR.test(text[at + phrase.length] ?? ""))) count += 1;
      }
      const share = f.stats.words ? (count * countWords(phrase) * 100) / f.stats.words : 0;
      return count >= 5 && share > 3 ? `${quoted(phrase, 80)} appears ${count} times in ${f.stats.words} words, about ${round1(share)}% of the text.` : null;
    },
  },
  {
    id: "internal-links-missing",
    area: "search",
    impact: 3,
    effort: 2,
    title: "No internal links",
    pass: "The draft links to other pages on the same site",
    fix: "Add 2 to 4 links to related pages on your site where the text touches their subject, with link text that names the target page.",
    skip: (f) => (f.stats.words < 300 ? SHORT_DRAFT : !f.stats.links_internal && !f.ownHost && f.stats.links_external ? UNKNOWN_HOST : null),
    test: (f) => (f.stats.links_internal ? null : "No link in the draft points to another page on the same site."),
  },
  {
    id: "link-anchor-vague",
    area: "search",
    impact: 2,
    effort: 1,
    title: "Link text does not say where the link goes",
    pass: "Link text names its target",
    fix: "Rewrite each link so its text names the page it leads to. A reader, a screen reader and a search engine all read the link text alone.",
    skip: (f) => (f.links.length ? null : NO_LINKS),
    test: (f) =>
      cite(
        f,
        f.links.filter((entry) => VAGUE_ANCHOR.test(entry.link.text.trim())).map((entry) => ({ block: entry.block, text: `${entry.link.text.trim()} (${entry.link.href})`, match: entry.link.text.trim() })),
        "links with vague text",
      ),
  },
  {
    id: "link-placeholder",
    area: "search",
    impact: 4,
    effort: 1,
    title: "A link has a placeholder address",
    pass: "Every link has a real address",
    fix: "Replace each placeholder address with the real page, or remove the link.",
    check: "Open every link in the draft. Each one should load the page its text names.",
    skip: (f) => (f.links.length ? null : NO_LINKS),
    test: (f) =>
      cite(
        f,
        f.links
          .filter((entry) => !entry.link.href.trim() || PLACEHOLDER_HREF.test(entry.link.href.trim()) || PLACEHOLDER_HOST.test(hostOf(entry.link.href)))
          .map((entry) => ({ block: entry.block, text: `${entry.link.text.trim() || "link"} (${entry.link.href.trim() || "empty address"})` })),
        "links with placeholder addresses",
      ),
  },
  {
    id: "image-alt-missing",
    area: "search",
    impact: 3,
    effort: 1,
    title: "Images without alt text",
    pass: "Every image has alt text",
    fix: "Give each image an alt that says what it shows in one plain sentence, with any number a reader needs from it. In HTML, a purely decorative image takes an empty alt.",
    skip: (f) => (f.parsed.pictures.length ? null : NO_IMAGES),
    test: (f) => {
      const bare = f.parsed.pictures.filter((picture) => picture.alt === null);
      return bare.length ? clip(`${bare.length} of ${f.parsed.pictures.length} images have no alt text. First: ${bare[0].line ? `line ${bare[0].line}, ` : ""}${quoted(bare[0].src || "image", 100)}`, 240) : null;
    },
  },
];

/** Hits per thousand words. Rates are measured on 300 words at least, so one phrase in a short draft is not a flood. */
function perThousand(f: Facts, count: number): number {
  return f.stats.words ? (count * 1000) / Math.max(f.stats.words, 300) : 0;
}

/** Skips a rule unless the draft was read as one of these post types. */
function onlyFor(...formats: Format[]) {
  return (f: Facts): Skip | null => (f.format && formats.includes(f.format) ? null : otherFormat(f));
}

const needsFullPost = (f: Facts) => (f.stats.words < 300 ? SHORT_DRAFT : null);

/** Section headings a pattern matches, as evidence. */
function headingHits(f: Facts, pattern: RegExp): Found[] {
  return f.headings.filter((block) => pattern.test(block.text.slice(0, 200))).map((block) => ({ block, text: block.text }));
}

/** The first match of a pattern in the raw draft, with its line. For residue that hides in addresses and markup. Code is skipped: a post may show the residue on purpose. */
function rawHit(f: Facts, pattern: RegExp): { line: number; text: string } | null {
  const fenced = new Set<number>();
  for (const block of f.parsed.blocks) if (block.kind === "code") block.text.split("\n").forEach((_, i) => fenced.add(block.line + i).add(block.line + i + 1));
  const lines = f.draft.split("\n");
  for (let i = 0; i < lines.length; i += 1) {
    if (fenced.has(i + 1)) continue;
    const text = lines[i].includes("`") || lines[i].includes("<code") ? lines[i].replace(/`[^`]*`|<code\b[^>]*>[^<]*<\/code>/gi, " ") : lines[i];
    const match = pattern.exec(text);
    if (match) return { line: i + 1, text: match[0] };
  }
  return null;
}

/** One prose block and its neighbours, cut so one long paragraph cannot make the check slow. */
function around(f: Facts, at: number): string {
  return [f.prose[at - 1]?.text.slice(-300) ?? "", f.prose[at].text.slice(0, 2000), f.prose[at + 1]?.text.slice(0, 300) ?? ""].join(" ");
}

/** A machine-readable date: ISO 8601, a day or a day with a time. */
const ISO_DATE = /^\d{4}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01])(?:[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d{1,9})?)?\s?(?:Z|[+-]\d{2}:?\d{2})?)?$/;

function isIsoDate(value: string): boolean {
  if (!ISO_DATE.test(value)) return false;
  // The pattern lets 2026-02-31 through. The calendar rolls it over to March, which gives it away.
  const day = new Date(`${value.slice(0, 10)}T00:00:00Z`);
  return day.toISOString().slice(0, 10) === value.slice(0, 10);
}

const AUTHORITY =
  /(?<!\b(?:our|my|own|the|this|these|your)\s)\b(?:experts?|critics|observers|analysts|scientists|researchers|specialists|doctors|economists) (?:(?:widely|generally|often|all) )?(?:say|agree|argue|believe|suggest|recommend|estimate|predict|warn|note)\b|(?<!\b(?:our|my|own|the|this|these|your)\s)\b(?:studies|research|surveys|reports|statistics|science|data) (?:(?:has|have|clearly|consistently) )?(?:shows?|shown|suggests?|indicates?|proves?|proven|finds?|found|reveals?|confirms?|says?)\b|\bindustry reports\b|\bit is (?:widely|well|generally) (?:known|believed|accepted)\b|\bwidely regarded as\b/gi;
const SUPERLATIVE =
  /(?:\b(?:is|are|as|be|offers?|provides?|delivers?|has|have|with)|'s|\u2019s) (?:still |by far |simply )?(?:the|(?:the )?(?:world's|industry's|market's)) (?:(?:very|single|absolute) )?(?:best|fastest|cheapest|easiest|safest|smartest|simplest|greatest|largest|leading|number one|no\. ?1|most (?:powerful|advanced|reliable|popular|trusted|effective|innovative|accurate|secure|efficient|comprehensive)) (?!(?:way|ways|case|time|place|part|thing|practice|practices|fit|option|choice|choices|step|steps|one|ones|first|and|to|for)\b)[a-z]|#1\b|\bnumber one (?:in|for|choice)\b|\b(?:unrivaled|unrivalled|unparalleled|second to none)\b/gi;
const SPEAKER = /\b(?:said|says|wrote|writes|told|tells|explained|explains|noted|notes|argued|argues|put it|according to|quoted|replied|asked|posted|tweeted|describes?)\b/i;
/** A dash and a name at the end of a quote. */
const SIGNED = /[\u2013\u2014-]\s?\p{Lu}[\p{L}.' -]{1,60}(?:,.{0,80})?$/u;
/** A blockquote used as a callout box ("Good to know: ..."). Nobody is being quoted. */
const CALLOUT = /^(?:\[!|(?:good to know|note|tip|hint|warning|important|info|caution|tl;?dr|key takeaway|in short|update|disclaimer|disclosure)\b|[a-z][a-z' ]{1,30}:\s)/i;
const INLINE_QUOTE = /(?<![^\s(\[])["\u201c](?=\S)[^"\u201c\u201d\n]{49,399}[^\s"\u201c\u201d]["\u201d]/g;
const FIRST_HAND =
  /\b(?:we|i)(?:'ve|\u2019ve| have| had)?(?: \w{1,15})? (?:tested|tried|measured|timed|ran|built|used|found|saw|broke|fixed|switched|moved|counted|tracked|recorded|benchmarked|logged|learned|spent|paid|made|set up|cut|wrote|hit|noticed|compared|interviewed|asked|shipped)\b|\b(?:in|on|from) (?:our|my) (?:tests?|testing|data|logs?|case|experience|own|setup|servers?|team|work|laptop|kitchen|site|account|machine|project)\b|\b(?:our|my) (?:mistake|first attempt|results?|test|bill|numbers|measurements?|screenshots?|notes)\b/i;
const RESIDUE_URL = /utm_source=(?:chatgpt\.com|openai|copilot\.com|perplexity|gemini)|referrer=grok\.com|oaicite|contentReference\[|\bturn\d{1,3}(?:search|view|news|fetch)\d{1,3}\b|\u3010\d{1,3}\u2020/i;

const CREDIBILITY_RULES: Rule[] = [
  {
    id: "stat-unsourced",
    area: "credibility",
    impact: 4,
    effort: 3,
    title: "Figures without a source nearby",
    pass: "Every figure that needs a source has a link, a named source or your own measurement nearby. Prices and fees need none",
    fix: "For each figure, link the original source in the same sentence, say how you measured it, or cut it.",
    check: "Point at each figure in the draft and open its source. If you cannot, the figure goes.",
    skip: (f) => (f.figures.length ? null : { what: "The draft has no figures", why: "Sources are checked when the draft states percentages, money, multiples or large counts." }),
    test: (f) =>
      cite(
        f,
        f.figures.filter((figure) => !figure.sourced && !figure.ownPrice).map((figure) => ({ block: figure.sentence.block, text: figure.sentence.text, match: figure.text })),
        `of ${f.figures.length} figures have no source nearby`,
      ),
  },
  {
    id: "authority-unnamed",
    area: "credibility",
    impact: 4,
    effort: 2,
    title: "Claims rest on unnamed experts or studies",
    pass: "Studies and experts are named or linked",
    fix: "Name the study or the person and link it in the same sentence. If you cannot find it, delete the claim.",
    test: (f) => {
      const unnamed = f.sentences.filter((sentence) => !sentence.linked && !SOURCE_PHRASE.test(sentence.text.slice(0, 600)) && !NAMED_SOURCE.test(sentence.text.slice(0, 600)));
      const hits: Found[] = [];
      for (const sentence of unnamed) for (const match of sentence.text.slice(0, 600).matchAll(AUTHORITY)) hits.push({ block: sentence.block, text: sentence.text, match: match[0] });
      return cite(f, hits, "claims lean on an unnamed source");
    },
  },
  {
    id: "quote-unattributed",
    area: "credibility",
    impact: 3,
    effort: 2,
    title: "A quote does not say who said it",
    pass: "Every quote names its speaker or links its source",
    fix: "Add the speaker's name and role, or link the page the words come from. If nobody said it, remove the quotation marks.",
    test: (f) => {
      const bare: Found[] = [];
      for (const [i, block] of f.prose.entries()) {
        if (block.links.length || (block.kind === "quote" && CALLOUT.test(block.text))) continue;
        const said = block.kind === "quote" ? block.text : (block.text.match(INLINE_QUOTE)?.[0] ?? "");
        if (said && !SIGNED.test(block.text.slice(-160)) && !SPEAKER.test(around(f, i))) bare.push({ block, text: said });
      }
      return cite(f, bare, "quotes have no speaker or link");
    },
  },
  {
    id: "superlative-unproven",
    area: "credibility",
    impact: 3,
    effort: 2,
    title: "Superlatives without proof",
    pass: "Superlatives come with proof",
    fix: "Replace each superlative with the fact behind it: the number, the test and the source. Without one, say what the thing does.",
    test: (f) => {
      const hits: Found[] = [];
      for (const sentence of f.sentences) {
        if (isSourced(sentence)) continue;
        for (const match of sentence.text.slice(0, 2000).matchAll(SUPERLATIVE)) hits.push({ block: sentence.block, text: sentence.text, match: match[0] });
      }
      return cite(f, hits, "superlatives have no proof nearby");
    },
  },
  {
    id: "author-missing",
    area: "credibility",
    impact: 3,
    effort: 1,
    title: "No author is named",
    pass: "The draft names its author",
    fix: "Add a byline with a real name, linked to a page about the author. If the site template adds it, put author in the front matter so it can be checked.",
    test: (f) => (!f.author ? "No byline, author field or author markup was found in the draft." : /^(?:the |our )?(?:admin|administrator|editor|staff|team|author|user|guest)$/i.test(f.author) ? `The author is given as ${quoted(f.author, 40)}, which names nobody.` : null),
  },
  {
    id: "date-missing",
    area: "credibility",
    impact: 3,
    effort: 1,
    title: "No publish or update date",
    pass: "The draft carries a date",
    fix: "Show the publish date, and the update date when the content has changed. If the site template adds it, put date in the front matter so it can be checked.",
    test: (f) => (f.dated ? null : "No date line, date field or time element was found in the draft."),
  },
  {
    id: "date-invalid",
    area: "credibility",
    impact: 3,
    effort: 1,
    title: "A metadata date is not a valid ISO date, or the dates are out of order",
    pass: "Metadata dates are in ISO 8601 and in order",
    fix: "Write dates as YYYY-MM-DD, or with a time and timezone. The update date must be the same as or later than the publish date.",
    skip: (f) => (f.parsed.meta.published || f.parsed.meta.updated ? null : NO_MACHINE_DATE),
    test: (f) => {
      const { published, updated } = f.parsed.meta;
      const bad = [published, updated].find((value) => value && !isIsoDate(value));
      if (bad) return `${quoted(bad, 60)} is not a valid ISO 8601 date.`;
      return published && updated && updated.slice(0, 10) < published.slice(0, 10) ? `The update date ${quoted(updated, 40)} is before the publish date ${quoted(published, 40)}.` : null;
    },
  },
  {
    id: "external-links-missing",
    area: "credibility",
    impact: 4,
    effort: 2,
    title: "No links to outside sources",
    pass: "The draft links to outside sources",
    fix: "Link the primary source for the claims a reader would want to check: the study, the official docs or the dataset.",
    skip: needsFullPost,
    // Without a known host every full address counts as external, so zero here means there is none at all.
    test: (f) => (f.stats.links_external ? null : `No link to another site in ${f.stats.words} words.`),
  },
  {
    id: "source-not-linked",
    area: "credibility",
    impact: 2,
    effort: 1,
    title: "A named source is not linked",
    pass: "Named sources are linked",
    fix: "Link the page you took the claim from, on the name of the source.",
    test: (f) =>
      cite(
        f,
        f.prose.filter((block) => !block.links.length).flatMap((block) => (f.sentencesIn.get(block) ?? []).filter((sentence) => /\b[Aa]ccording to (?:the |an? )?\p{Lu}/u.test(sentence.text.slice(0, 600))).map((sentence) => ({ block, text: sentence.text }))),
        "named sources have no link",
      ),
  },
  {
    id: "first-hand-missing",
    area: "credibility",
    impact: 4,
    effort: 4,
    title: "Nothing in the post is first-hand",
    pass: "The post has first-hand detail",
    fix: "Add something only you can report: what you ran, what you measured, what broke and how you fixed it. Write it in the first person and only if it happened. Ask the author for it rather than making it up.",
    check: "Find the sentence nobody else could have written. If there is none, this is still open.",
    skip: (f) => (f.format === "glossary" || f.format === "news" ? otherFormat(f) : needsFullPost(f)),
    test: (f) => (f.sentences.some((sentence) => FIRST_HAND.test(sentence.text.slice(0, 600))) ? null : "No sentence says what the writer did, tested, measured or got wrong."),
  },
  {
    id: "own-material-missing",
    area: "credibility",
    impact: 3,
    effort: 4,
    title: "No material of its own to quote",
    pass: "The post has a table, code, an image or a sourced figure",
    fix: "Add one thing worth quoting: a table you filled in, a command and its output, a screenshot you took or a number you can trace.",
    skip: needsFullPost,
    test: (f) => (f.parsed.tables || f.parsed.pictures.length || f.stats.numbers_with_source_nearby || f.parsed.blocks.some((block) => block.kind === "code") ? null : "The draft has no table, code block, image or sourced figure."),
  },
  {
    id: "ai-link-residue",
    area: "credibility",
    impact: 5,
    effort: 1,
    title: "Citation residue from an AI chat is still in the draft",
    pass: "No AI citation residue is left in links or text",
    fix: "Delete the leftover citation marks and tracking parameters. Open each affected link, confirm the page exists and says what the draft claims, then paste its clean address.",
    test: (f) => {
      const hit = rawHit(f, RESIDUE_URL);
      return hit ? `Line ${hit.line}: ${quoted(hit.text, 80)}` : null;
    },
  },
];

const GENERIC_HEADING = /^(?:introduction|intro|conclusions?|overview|background|summary|final thoughts|closing thoughts|wrapping up|wrap[- ]up|key takeaways|takeaways|future outlook|the bottom line|in conclusion|in summary|details|more information|other considerations|miscellaneous)[.:!]?$/i;
const CLEVER_HEADING =
  /^(?:the (?:secrets? (?:to|of|behind)|magic|art of|beauty of|elephant in|road ahead|good, the bad|journey|truth about|power of|game[- ]changer)\b|unlock(?:ing)? (?:the|your) (?:power|potential|secrets?|full|true|value|growth)\b|unleash|beyond the (?:basics|hype|obvious|buzz)|embracing\b|buckle up|spoiler|plot twist|(?:so, )?what(?:'s|\u2019s| is) next\b|enter: |houston|let(?:'s|\u2019s) (?:dive|talk|dig|explore|get)\b)/i;
const CHOICE = /\b(?:pick|choose|go with|recommend|verdict|worth it|worth the|better (?:for|choice|fit)|best (?:for|choice|fit)|suits?|skip it|buy it|wins?)\b/i;
const CRITERIA = /\b(?:criteria|how (?:we|i) (?:chose|picked|tested|selected)|(?:we|i) (?:chose|picked|selected|judged|ranked|tested|compared|looked for|left out|dropped)|(?:chosen|picked|selected|judged|ranked) (?:by|on|for|because)|made the (?:list|cut))\b/i;
const CTA_TEXT = /^(?:try|start|get|book|sign up|subscribe|download|buy|join|request|contact|talk to|see (?:pricing|plans|a demo)|create|register|install|order|schedule)\b/i;

/** The item count a list title states. "Best apps for Windows 11" states none. */
const TITLE_COUNT = /^(?:the\s+)?(?:top\s+|best\s+)?(\d{1,2})\s|\b(?:top|best)\s(\d{1,2})\b|\b(\d{1,2})\s(?:[a-z-]{2,20}\s){0,2}(?:best|ways|tips|tools|ideas|examples|reasons|mistakes|things|lessons)\b/i;

/** How many items a list post shows: numbered headings when it has them, else the most used heading level or its list items. */
function listSize(f: Facts): { count: number; from: string } {
  const numbered = f.headings.filter((block) => /^(?:#\s?)?\d{1,3}[.):]?\s/.test(block.text)).length;
  if (numbered) return { count: numbered, from: "numbered headings" };
  const h2 = f.headings.filter((block) => block.level === 2).length;
  const h3 = f.headings.filter((block) => block.level === 3).length;
  const items = f.prose.filter((block) => block.kind === "item").length;
  return { count: Math.max(h2, h3, items), from: "headings or list items at one level" };
}

const STRUCTURE_RULES: Rule[] = [
  {
    id: "headings-missing",
    area: "structure",
    impact: 4,
    effort: 2,
    title: "No section headings",
    pass: "The post is split into sections",
    fix: "Add a heading for each main point, about one per 300 words. Each one says what its section covers.",
    skip: needsFullPost,
    test: (f) => (f.headings.length ? null : `${f.stats.words} words with no heading below the title.`),
  },
  {
    id: "h1-multiple",
    area: "structure",
    impact: 2,
    effort: 1,
    title: "More than one H1",
    pass: "The draft has one H1 at most",
    fix: "Keep the first H1 as the title and make the others H2. This is for readers and screen readers: Google does not require a single H1.",
    test: (f) => {
      const extra = f.headings.filter((block) => block.level === 1);
      return f.h1Count > 1 ? cite(f, extra.map((block) => ({ block, text: block.text })), "extra H1 headings") : null;
    },
  },
  {
    id: "heading-level-skipped",
    area: "structure",
    impact: 1,
    effort: 1,
    title: "Heading levels skip a step",
    pass: "Heading levels go down one step at a time",
    fix: "Use H2 for sections and H3 for parts of a section. Screen reader users move through a page by these levels.",
    skip: needsSections,
    test: (f) => {
      const skipped = f.headings.filter((block, i) => block.level > (i ? f.headings[i - 1].level : 1) + 1);
      return cite(f, skipped.map((block) => ({ block, text: `H${block.level}: ${block.text}` })), "headings skip a level");
    },
  },
  {
    id: "section-too-long",
    area: "structure",
    impact: 3,
    effort: 2,
    title: "A section runs too long without a subheading",
    pass: "No section runs past 350 words without a subheading",
    fix: "Split the section where its subject changes and give the second half its own heading. Around 300 words between headings is a good working limit.",
    skip: needsSections,
    test: (f) => {
      const long = f.sections.filter((section) => section.heading && section.words > 350);
      const worst = long.reduce<Section | null>((best, section) => (!best || section.words > best.words ? section : best), null);
      return worst?.heading ? clip(`${place(f, worst.heading)}: ${quoted(worst.heading.text, 80)} is ${worst.words} words with no subheading. ${long.length} section${long.length === 1 ? " is" : "s are"} over 350 words.`, 240) : null;
    },
  },
  {
    id: "section-empty",
    area: "structure",
    impact: 3,
    effort: 2,
    title: "A heading has nothing under it",
    pass: "Every heading has content under it",
    fix: "Write the section, or delete its heading.",
    skip: needsSections,
    test: (f) => {
      const empty = f.sections.filter((section, i) => section.heading && !section.blocks.length && !((f.sections[i + 1]?.heading?.level ?? 0) > section.heading.level));
      return cite(f, empty.flatMap((section) => (section.heading ? [{ block: section.heading, text: section.heading.text }] : [])), "headings have nothing under them");
    },
  },
  {
    id: "intro-too-long",
    area: "structure",
    impact: 2,
    effort: 2,
    title: "The introduction is too long",
    pass: "The first section starts within 200 words",
    fix: "Keep the direct answer above the first heading and move the rest of the introduction into the sections it belongs to.",
    skip: needsSections,
    test: (f) => (f.sections[0].words > 200 ? `${f.sections[0].words} words come before the first section heading.` : null),
  },
  {
    id: "headings-generic",
    area: "structure",
    impact: 3,
    effort: 1,
    title: "Generic headings",
    pass: "Headings say what their sections cover",
    fix: "Replace each generic heading with the point of its section, for example the question it answers.",
    skip: needsSections,
    test: (f) => cite(f, headingHits(f, GENERIC_HEADING), "generic headings"),
  },
  {
    id: "headings-repeated",
    area: "structure",
    impact: 1,
    effort: 1,
    title: "Two sections have the same heading",
    pass: "Every heading is different",
    fix: "Reword the repeated heading so each one names its own section, or merge the two sections.",
    skip: needsSections,
    test: (f) => {
      const seen = new Set<string>();
      const again: Found[] = [];
      // H3 and below may repeat on purpose, as in a list whose items share the same parts.
      for (const block of f.headings.filter((heading) => heading.level <= 2)) {
        const key = squash(block.text).toLowerCase();
        if (seen.has(key)) again.push({ block, text: block.text });
        seen.add(key);
      }
      return cite(f, again, "repeated headings");
    },
  },
  {
    id: "text-repeated",
    area: "structure",
    impact: 3,
    effort: 1,
    title: "The same paragraph appears more than once",
    pass: "No paragraph is repeated",
    fix: "Keep the paragraph where it does its job and delete the copies.",
    test: (f) => {
      const seen = new Set<string>();
      const again: Found[] = [];
      for (const block of f.paragraphs.filter((entry) => entry.words >= 12)) {
        const key = block.text.toLowerCase();
        if (seen.has(key)) again.push({ block, text: block.text });
        seen.add(key);
      }
      return cite(f, again, "repeated paragraphs");
    },
  },
  {
    id: "text-only",
    area: "structure",
    impact: 2,
    effort: 2,
    title: "A long post with nothing to scan",
    pass: "The post has lists, tables, images or code where a reader can scan",
    fix: "Turn one run of parallel items into a list, or one comparison into a table. Do it only where the content is already a list or a comparison.",
    skip: (f) => (f.stats.words < 800 ? { what: "The draft is under 800 words", why: "A short post can do without lists, tables and images." } : null),
    test: (f) => (f.parsed.lists || f.parsed.tables || f.parsed.pictures.length || f.parsed.blocks.some((block) => block.kind === "code") ? null : `${f.stats.words} words with no list, table, image or code block.`),
  },
  {
    id: "steps-not-numbered",
    area: "structure",
    impact: 4,
    effort: 2,
    title: "The how-to has no numbered steps",
    pass: "The steps are numbered",
    fix: "Number the steps, as a numbered list or as headings that start with Step 1, Step 2. One action per step, verb first.",
    skip: onlyFor("how_to"),
    test: (f) => (f.prose.filter((block) => block.ordered).length >= 2 || f.headings.filter((block) => /^(?:step\s+)?\d{1,2}\b/i.test(block.text)).length >= 2 ? null : "The draft was read as a how-to, but it has no numbered list and no numbered headings."),
  },
  {
    id: "success-check-missing",
    area: "structure",
    impact: 3,
    effort: 2,
    title: "The how-to never says how to check it worked",
    pass: "The how-to says how to check the result",
    fix: "After the last step, give one check and the result a reader should see when it worked.",
    skip: onlyFor("how_to"),
    test: (f) => (/\b(?:you should (?:now )?see|check (?:that|it|the|if|whether)|to check|verify|confirm|it worked|test (?:it|that|the)|expected (?:output|result))\b/i.test(`${f.text}\n${f.headings.map((block) => block.text).join("\n")}`) ? null : "No sentence tells the reader how to check the result."),
  },
  {
    id: "comparison-table-missing",
    area: "structure",
    impact: 3,
    effort: 2,
    title: "The comparison has no table",
    pass: "The comparison has a table",
    fix: "Add one table near the top with the same rows for every option, so readers can compare without reading the whole post.",
    skip: onlyFor("comparison"),
    test: (f) => (f.parsed.tables ? null : "The draft was read as a comparison, but it has no table."),
  },
  {
    id: "verdict-missing",
    area: "structure",
    impact: 4,
    effort: 2,
    title: "The post never gives a verdict",
    pass: "The post gives a verdict",
    fix: "Say who should pick which option and why, in one sentence per kind of reader.",
    skip: onlyFor("comparison", "review"),
    test: (f) => (CHOICE.test(f.text) ? null : "No sentence recommends an option or says who it is for."),
  },
  {
    id: "list-count-mismatch",
    area: "structure",
    impact: 3,
    effort: 1,
    title: "The number in the title does not match the list",
    pass: "The number in the title matches the list",
    fix: "Change the number in the title to the number of items in the post, or add the missing items.",
    skip: (f) => onlyFor("list")(f) ?? (TITLE_COUNT.test(f.title) ? null : { what: "The title has no item count", why: "The count is checked when a list title states a number." }),
    test: (f) => {
      const promised = Number(TITLE_COUNT.exec(f.title)?.slice(1).find(Boolean));
      const { count, from } = listSize(f);
      const wrong = from === "numbered headings" ? count !== promised : count < promised;
      return wrong ? `The title promises ${promised}. The draft has ${count} ${from}.` : null;
    },
  },
  {
    id: "list-criteria-missing",
    area: "structure",
    impact: 3,
    effort: 2,
    title: "The list never says how its items were chosen",
    pass: "The list says how its items were chosen",
    fix: "Add two or three sentences before the first item: the criteria, how you checked them and what you left out.",
    skip: onlyFor("list"),
    test: (f) => (CRITERIA.test(`${f.text}\n${f.headings.map((block) => block.text).join("\n")}`) ? null : "No sentence gives the criteria behind the list."),
  },
  {
    id: "case-study-numbers-missing",
    area: "structure",
    impact: 4,
    effort: 3,
    title: "The case study has no before and after numbers",
    pass: "The case study has before and after numbers",
    fix: "Give the same measure before and after, with dates and how it was measured. If the numbers cannot be published, say so.",
    skip: onlyFor("case_study"),
    test: (f) => (f.figures.length >= 2 || f.parsed.tables ? null : `The draft has ${f.figures.length} figure${f.figures.length === 1 ? "" : "s"} and no table.`),
  },
  {
    id: "news-date-missing",
    area: "structure",
    impact: 3,
    effort: 1,
    title: "The news does not say when it happened",
    pass: "The opening says when it happened",
    fix: "Put the date of the event in the first two sentences.",
    skip: onlyFor("news"),
    test: (f) => (NEWS_WHEN.test(f.text.slice(0, 900)) ? null : "The first paragraphs give no date for the event."),
  },
  {
    id: "objection-missing",
    area: "structure",
    impact: 3,
    effort: 3,
    title: "The argument never meets an objection",
    pass: "The argument answers an objection",
    fix: "State the strongest case against your claim, the way its best defender would, then answer it.",
    skip: onlyFor("opinion"),
    test: (f) => (/\b(?:objections?|critics|counter-?arguments?|the other side|some (?:people )?(?:argue|say|will say)|you (?:might|may|could) (?:say|argue|object)|to be fair|the case against|where (?:this|i) (?:fails|am wrong)|i could be wrong|admittedly)\b/i.test(`${f.text}\n${f.headings.map((block) => block.text).join("\n")}`) ? null : "No sentence raises a view against the claim."),
  },
  {
    id: "cta-missing",
    area: "structure",
    impact: 4,
    effort: 1,
    title: "No call to action",
    pass: "The post has a call to action",
    fix: "Add one link that starts with a verb and says what the reader gets, right after the section that solves their problem.",
    skip: (f) => (f.input.goal === "convert" ? null : NOT_CONVERT),
    test: (f) => (f.links.some((entry) => CTA_TEXT.test(entry.link.text.trim())) ? null : "No link text asks the reader to do anything."),
  },
  {
    id: "cta-too-many",
    area: "structure",
    impact: 2,
    effort: 1,
    title: "The post asks for several different things",
    pass: "The post makes one ask",
    fix: "Keep the one ask that fits where the reader is and turn the others into plain links or cut them. Repeating the same ask is fine.",
    skip: (f) => (f.input.goal === "convert" ? null : NOT_CONVERT),
    test: (f) => {
      const asks = f.links.filter((entry) => CTA_TEXT.test(entry.link.text.trim()));
      const targets = new Set(asks.map((entry) => entry.link.href));
      return targets.size > 2 ? cite(f, asks.map((entry) => ({ block: entry.block, text: entry.link.text, match: entry.link.text })), "asks in total") : null;
    },
  },
];

const NEWS_WHEN = new RegExp(`${DATE_TEXT.source}|\\b${MONTH} \\d{1,2}\\b|\\b\\d{1,2} ${MONTH}\\b|\\b${MONTH} \\d{4}\\b|\\b(?:today|yesterday)\\b|\\b(?:on|last|this) (?:Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day\\b`, "i");
const PASSIVE =
  /\b(?:is|are|was|were|be|been|being)\s(?:[a-z]{2,16}ly\s)?(?:[a-z]{2,16}ed|made|done|built|given|taken|seen|known|shown|written|sent|kept|held|found|set|put|run|chosen|driven|broken|sold|paid|told|thought|brought|caught|left|lost|led|read|drawn|grown)\b/i;
/** Words that end like a participle but describe a state, so "is" before one is not a passive. */
const NOT_PASSIVE = /\b(?:is|are|was|were|be|been|being)\s(?:[a-z]{2,16}ly\s)?(?:need|speed|indeed|red|tired|used to|supposed|interested|limited|based|located|excited|related|advanced|complicated)\b/i;
const WORDY =
  /\b(?:in order to|due to the fact that|utili[sz](?:e|es|ed|ing)|at this point in time|in the event that|for the purpose of|with regards? to|in terms of|has the ability to|have the ability to|a large number of|the majority of|prior to|subsequent to|in close proximity to|on a daily basis|commence|endeavou?r to|facilitat(?:e|es|ing)|aforementioned|synerg(?:y|ies|istic)|paradigm|actionable insights?|value-add|core competenc(?:y|ies)|best practices|low-hanging fruit|mission-critical)\b/gi;
const KNOWN_ACRONYMS = new Set(
  "API APIS URL URLS HTML CSS SQL PDF USA USD EUR GBP CEO CTO CFO FAQ FAQS HTTP HTTPS JSON XML YAML CPU GPU RAM SSD USB DIY CSV SEO PHP AWS GPS PNG JPG GIF SVG DVD WIFI NASA BBC SMS SIM LED DNS SSH SDK CLI IDE APP NOT AND THE BUT ALL YOU ONE NEW TWO NOW YES ANY TODO README ISO VAT NHS ATM PIN SELECT FROM WHERE TRUE FALSE NULL NEVER ALWAYS STOP ONLY MUST NOTE WARNING IMPORTANT".split(" "),
);

/** Capital-letter short forms used at least twice and never spelled out in brackets, before or after. */
function undefinedAcronyms(f: Facts): Found[] {
  const seen = new Map<string, number>();
  for (const match of f.text.matchAll(/\b[A-Z]{3,6}\b/g)) if (!KNOWN_ACRONYMS.has(match[0])) seen.set(match[0], (seen.get(match[0]) ?? 0) + 1);
  const spelled = new Set([...f.text.matchAll(/\(([A-Z]{3,6})s?\)|\b([A-Z]{3,6}) \(/g)].map((match) => match[1] ?? match[2]));
  const bare = [...seen].filter(([word, count]) => count >= 2 && !spelled.has(word)).slice(0, 5);
  return bare.flatMap(([word]) => scan(f, new RegExp(`\\b${word}\\b`, "g")).slice(0, 1));
}

const READABILITY_RULES: Rule[] = [
  {
    id: "sentences-long",
    area: "readability",
    impact: 3,
    effort: 3,
    title: "Too many long sentences",
    pass: "Three in ten sentences or fewer run past 20 words",
    fix: "Split sentences over 20 words at the point where a second idea starts. Start with the ones that hold two commas and an and.",
    skip: needsSentences,
    test: (f) => {
      const long = f.sentences.filter((sentence) => sentence.words > 20);
      if (long.length <= f.sentences.length * 0.3) return null;
      return clip(`${long.length} of ${f.sentences.length} sentences run past 20 words. First: ${place(f, long[0].block)}: ${quoted(long[0].text)}`, 240);
    },
  },
  {
    id: "sentence-very-long",
    area: "readability",
    impact: 2,
    effort: 1,
    title: "A sentence runs past 40 words",
    pass: "No sentence runs past 40 words",
    fix: "Break it into two or three sentences, one idea each.",
    test: (f) => cite(f, f.sentences.filter((sentence) => sentence.words > 40).map((sentence) => ({ block: sentence.block, text: `${sentence.words} words: ${sentence.text}` })), "sentences over 40 words"),
  },
  {
    id: "paragraphs-long",
    area: "readability",
    impact: 3,
    effort: 2,
    title: "Paragraphs over 150 words",
    pass: "No paragraph is over 150 words",
    fix: "Split each one where the idea changes, and start the new paragraph with its point.",
    test: (f) => cite(f, f.paragraphs.filter((block) => block.words > 150).map((block) => ({ block, text: `${block.words} words: ${block.text}` })), "paragraphs over 150 words"),
  },
  {
    id: "paragraphs-dense",
    area: "readability",
    impact: 2,
    effort: 2,
    title: "Many paragraphs hold more than five sentences",
    pass: "Most paragraphs hold five sentences or fewer",
    fix: "Keep one idea per paragraph, in five sentences or fewer.",
    test: (f) => {
      const dense = f.paragraphs.filter((block) => (f.sentencesIn.get(block)?.length ?? 0) > 5);
      return dense.length >= Math.max(2, f.paragraphs.length / 4) ? cite(f, dense.map((block) => ({ block, text: block.text })), "paragraphs hold more than five sentences") : null;
    },
  },
  {
    id: "passive-heavy",
    area: "readability",
    impact: 2,
    effort: 3,
    title: "A lot of passive voice (estimate)",
    pass: "Passive voice is rare (estimate)",
    fix: "Name who does the action and put them first: 'the script deletes the file', not 'the file is deleted'. Leave a passive where the actor does not matter.",
    skip: needsSentences,
    test: (f) => {
      const passive = f.sentences.filter((sentence) => PASSIVE.test(sentence.text.slice(0, 600)) && !NOT_PASSIVE.test(sentence.text.slice(0, 600)));
      const share = Math.round((passive.length * 100) / f.sentences.length);
      return share > 15 ? clip(`About ${share}% of sentences look passive, by a pattern estimate. First: ${place(f, passive[0].block)}: ${quoted(passive[0].text)}`, 240) : null;
    },
  },
  {
    id: "reading-ease-low",
    area: "readability",
    impact: 3,
    effort: 3,
    title: "Hard to read for this audience (estimate)",
    pass: "Reading ease is in range (estimate)",
    fix: "Use shorter words and shorter sentences. Replace the longest word in each hard sentence with the one you would say out loud.",
    skip: needsSentences,
    test: (f) => {
      const floor = f.specialist ? 30 : 50;
      return f.readingEase < floor ? `Flesch reading ease is about ${f.readingEase}, an estimate from sentence length and syllable counts. The floor used for ${f.specialist ? "a specialist" : "a general"} audience is ${floor}.` : null;
    },
  },
  {
    id: "acronyms-undefined",
    area: "readability",
    impact: 2,
    effort: 1,
    title: "Short forms are never spelled out",
    pass: "Short forms are spelled out",
    fix: "Write the full name once with the short form in brackets, or use a plain word instead.",
    skip: (f) => (f.specialist ? { what: "The audience is specialist", why: "Short forms are not flagged for readers who already know the field." } : null),
    test: (f) => cite(f, undefinedAcronyms(f), "short forms are never spelled out"),
  },
  {
    id: "wordy-phrases",
    area: "readability",
    impact: 2,
    effort: 1,
    title: "Wordy phrases and office jargon",
    pass: "Wording is plain",
    fix: "Use the short form: 'to' for 'in order to', 'because' for 'due to the fact that', 'use' for 'utilize'. Replace office jargon with what you mean.",
    test: (f) => {
      const hits = scan(f, WORDY);
      return hits.length >= 2 ? cite(f, hits, "wordy phrases") : null;
    },
  },
];

const STOCK_OPENER =
  /\bin today(?:'s|\u2019s) (?:\w{1,15}[- ]){0,3}(?:world|landscape|age|era|environment|marketplace|market|economy|society)\b|\bin this (?:day and age|(?:digital|modern|fast-paced) (?:world|age|era))\b|\bin the (?:ever[- ](?:evolving|changing)|fast[- ]paced|rapidly (?:evolving|changing))\b|\bin an (?:age|era|world) (?:where|of)\b|\bhave you ever (?:wondered|thought|found yourself)\b|\bpicture this\b|\bimagine a world\b|\bsince the dawn of\b|\bgone are the days\b|\bwelcome to (?:the|our) (?:ultimate|complete|world|guide)\b|\bwhether you(?:'re|\u2019re| are) an? [^.!?\n]{3,60}\bor an?\b/gi;
const STOCK_CLOSER = /^(?:in (?:conclusion|summary|closing|essence)|to (?:sum up|summari[sz]e|conclude|wrap up)|all in all|overall|ultimately|at the end of the day)\b/i;
const NOT_JUST =
  /\bnot (?:just|only|merely|simply) (?:about )?[^.!?\n]{1,90}(?:\bbut\b|[,;:\u2014] ?(?:it|they|this)(?:'s|\u2019s|'re|\u2019re| is| are)\b)|\b(?:isn(?:'|\u2019)t|aren(?:'|\u2019)t|is not|are not|(?:it|this)(?:'s|\u2019s) not) (?:just |only |merely |simply |about )[^.!?\n]{1,90}[.,;:\u2014] ?(?:it|they|this)(?:'s|\u2019s|'re|\u2019re| is| are)\b|\bno [a-z]{2,20}[,.] no [a-z]{2,20}[,.] just\b/gi;
const TRIAD = /\b[a-z][a-z'-]{2,19}, [a-z][a-z'-]{2,19},? and [a-z][a-z'-]{2,19}\b/gi;
const HEDGE_STACK =
  /\b(?:may|might|could|can) (?:potentially|possibly|perhaps|conceivably|arguably)\b|\b(?:perhaps|possibly|maybe) (?:may|might|could)\b|\b(?:seems?|appears?) to (?:suggest|indicate|imply)\b|\bit (?:could|might|may|can) be (?:argued|said)\b|\b(?:somewhat|fairly|relatively) (?:likely|possible)\b|\bgenerally (?:tends?|speaking)\b/gi;
const INTENSIFIER = /\b(?:very|really|truly|incredibly|extremely|absolutely|totally|literally|highly|remarkably|deeply|undoubtedly|certainly)\b/gi;
/** "Next-generation platform" sells something. "The next generation of bakers" is people, and next-generation sequencing is a method, so the words count only in front of a product. */
const HYPE =
  /\b(?:revolutionary|revolutioni[sz](?:e|es|ed|ing)|seamless(?:ly)?|game[- ]chang(?:er|ers|ing)|cutting[- ]edge|next-gen(?:eration)?(?= (?!(?:of|sequencing|is|are|will|and|or)\b)[a-z])|next gen(?:eration)?(?= (?:(?!of )[a-z-]{2,14} )?(?:platforms?|tools?|solutions?|software|technolog(?:y|ies)|tech|experiences?|apps?|ai|systems?|products?|services?|cloud|infrastructure|analytics|security|devices?|engines?|features?|hardware)\b)|world[- ]class|best[- ]in[- ]class|state[- ]of[- ]the[- ]art|groundbreaking|ground-breaking|award[- ]winning|trusted by|supercharge[sd]?|effortless(?:ly)?|mind-blowing|jaw-dropping|once[- ]in[- ]a[- ]lifetime|life[- ]changing|guaranteed results|skyrocket(?:s|ed|ing)?)\b/gi;
/** The words the research lists as overused in AI drafts, less the ones the hype and filler rules already cover. */
const AI_WORD =
  /\b(?:additionally|align(?:s|ed)? with|boasts|bolster(?:s|ed|ing)?|crucial|deep dive|delv(?:e|es|ed|ing)|foster(?:s|ed|ing)?|garner(?:s|ed|ing)?|interplay|intricate|landscape|meticulous(?:ly)?|pivotal|robust|showcas(?:e|es|ed|ing)|tapestry|testament|underscor(?:e|es|ed|ing)|vibrant|leverag(?:e|es|ed|ing)|multifaceted|stands as|serves as|indelible mark|deeply rooted|valuable insights|resonate(?:s|d)? with|nestled|renowned|diverse array|commitment to|exemplif(?:y|ies|ied)|realm|harness(?:es|ed|ing)?|illuminate[sd]?|shed(?:s|ding)? light on|streamlin(?:e|es|ed|ing)|transformative|plethora|embark(?:s|ed|ing)?|ever-evolving|navigat(?:e|ing) the complexit(?:y|ies)|treasure trove|unlock(?:s|ed|ing)?|unleash(?:es|ed|ing)?|elevat(?:e|es|ed|ing)|empower(?:s|ed|ing)?|holistic|paramount|paving the way)\b/gi;
const FILLER =
  /\bit(?:'s|\u2019s| is) (?:also )?(?:important|worth|crucial|essential|vital) (?:to )?(?:note|noting|remember|remembering|mention|mentioning|understand|consider)\b|\bwhen it comes to\b|\bat the end of the day\b|\bneedless to say\b|\bplays? an? (?:\w{2,12} )?role\b|\bthat being said\b|\bthe fact of the matter\b|\bit goes without saying\b|\bin the realm of\b|\bas we all know\b|\ba wide (?:range|variety|array) of\b|\blook no further\b|\bfirst and foremost\b|\blast but not least\b/gi;
const TAIL = /, (?:thereby |thus |ultimately |further )?(?:highlighting|underscoring|emphasi[sz]ing|ensuring|showcasing|reflecting|demonstrating|fostering|cementing|solidifying|reinforcing|contributing to|symboli[sz]ing|paving)\b/gi;
const TRANSITION = /^(?:moreover|furthermore|additionally|in addition|consequently|notably|importantly|interestingly|indeed)\b/i;
/**
 * Words a person does not write in a post of their own. The finding is critical
 * and caps the grade, so a phrase people also use ("I hope this helps some of
 * you", "here is a blog post about it") is not in this list.
 */
const CHAT_RESIDUE =
  /\bas an ai language model\b|\bas an ai (?:model|assistant), i\b|\bas of my (?:last|latest) (?:knowledge|training)\b|\bas of my (?:last|latest) update in (?:[a-z]{3,9} )?20\d\d\b|\bmy knowledge cut-?off\b|\b(?:certainly|sure|of course|absolutely)! (?:(?:here(?:'s|\u2019s| is| are)|below (?:is|are))\b|i(?:'d|\u2019d| would) be (?:happy|glad)\b|i can (?:help|write|do that)\b)|\bhere(?:'s|\u2019s| is) (?:(?:a|an|the|your) (?:revised|rewritten|polished|improved|[a-z]{2,12}-friendly) (?:(?:draft|version)(?: of (?:the|your) (?:post|article|blog|text|draft))?|blog post|article|post)|(?:a|an|the|your) (?:(?:updated|complete|full) )?(?:draft|version) of your (?:post|article|blog|text|draft)|your (?:(?:updated|complete|full) )?(?:blog post|article|draft))\b(?! (?:i|we|that|from|by|on|at|which|of|for)\b)|\bwould you like me to (?:adjust|revise|change|expand|shorten|rewrite|tweak|edit|make|refine|add|write|draft|create|generate|continue|turn|include|help)\b|\b(?:ignore|disregard) (?:all |any )?(?:the )?(?:previous|prior|above|earlier) (?:instructions?|prompts?|rules)\b|\bi (?:cannot|can(?:'|\u2019)t) browse the (?:internet|web)\b(?! (?:at|on|from|in|without|while|when)\b)/gi;
/** A chat's sign-off. It counts only in the last block and only as a whole sentence, because "I hope this helps you debug your oven" is a person talking. */
const CHAT_SIGN_OFF = /^i hope this helps(?: you)?[.!]*$/i;
/** An offer to change the text itself, which only the one who wrote it for someone else makes. */
const CHAT_OFFER =
  /\blet me know if you(?:'d|\u2019d| would)? (?:want|need|like)(?: (?:any|some|further|more|other))? (?:changes|edits|revisions|adjustments|tweaks)\b|\blet me know if you(?:'d|\u2019d| would)? (?:want|like|need) (?:me to (?:adjust|revise|change|expand|shorten|rewrite|tweak|edit|make|refine|add)|it (?:shorter|longer)|a (?:shorter|longer|different) (?:version|tone)(?! of (?!(?:the|this|your) (?:post|article|text|draft)\b)))\b/gi;
/** The line a chat puts above what it wrote. Only on the first line, and only when it ends in a colon. */
const CHAT_OPENER = /^here(?:'s|\u2019s| is) (?:a|an|the|your) (?:[a-z-]{2,14} ){0,3}(?:blog post|article|post|draft)\b[^.!?\n]{0,160}:$/i;

function chatLeftovers(f: Facts): Found[] {
  const found = [...scan(f, CHAT_RESIDUE), ...scan(f, CHAT_OFFER)];
  const first = f.prose[0];
  const last = f.prose[f.prose.length - 1];
  if (first && !first.links.length && CHAT_OPENER.test(first.text.slice(0, 240).trim())) found.push({ block: first, text: first.text, match: first.text });
  for (const sentence of last ? (f.sentencesIn.get(last) ?? []) : []) {
    if (CHAT_SIGN_OFF.test(sentence.text.slice(0, 40).trim()) && sentence.text.length <= 40 && !isMention(f, last, sentence.at)) found.push({ block: last, text: sentence.text, match: sentence.text });
  }
  return found;
}
const PLACEHOLDER =
  /(?<![\w/])\[(?:your|insert|add|name|company|link|source|citation|image|product|topic|date|the (?:first|next|last|[a-z]+ in a few words)|who it is|item name|first|second|third)\b[^\]\n]{0,60}\](?![\w/(]|\.\w)|\blorem ipsum\b|\b(?:TBD|TKTK|FIXME)\b|\bTODO:|\b20\d\d-XX-XX\b|\{\{[^}\n]{1,60}\}\}/gi;
const FAKE_SPECIFIC =
  /\b[Mm]eet [A-Z][a-z]{1,15}, (?:an?|the|who)\b|\b(?:[Ii]magine|[Cc]onsider|[Tt]ake|[Pp]icture) [A-Z][a-z]{1,15}, an? [a-z]|\b(?:[Aa]|[Oo]ne|[Aa]nother) (?:(?:recent|new|major|landmark|leading|\d{4}|Harvard|Stanford|MIT) ){1,2}(?:study|survey|report|poll)\b|\b(?:a|one) (?:(?:major|leading|well-known|global|large|mid-sized|popular|Fortune 500) ){1,2}(?:company|retailer|brand|bank|startup|firm|organi[sz]ation)\b/g;
const EMOJI_LEAD = /^(?:\p{Extended_Pictographic}|\p{Regional_Indicator})/u;

/** Spread of sentence lengths against their average. People land well above 0.3; a draft at one pace falls below it. */
function rhythm(f: Facts): number {
  const lengths = f.sentences.filter((sentence) => sentence.block.kind === "paragraph").map((sentence) => sentence.words);
  if (lengths.length < 12) return 1;
  const mean = lengths.reduce((sum, value) => sum + value, 0) / lengths.length;
  return Math.sqrt(lengths.reduce((sum, value) => sum + (value - mean) ** 2, 0) / lengths.length) / mean;
}

function isTitleCase(text: string): boolean {
  const long = text.split(/\s+/).slice(1).filter((word) => /^\p{L}{4,}/u.test(word));
  return long.length >= 2 && long.every((word) => /^\p{Lu}/u.test(word));
}

/** A phrase rule that fires on a rate: at least `min` hits, and more than `rate` per thousand words. */
function tooMany(f: Facts, pattern: RegExp, min: number, rate: number, unit: string): string | null {
  const hits = scan(f, pattern);
  return hits.length >= min && perThousand(f, hits.length) > rate ? cite(f, hits, unit) : null;
}

const VOICE_RULES: Rule[] = [
  {
    id: "stock-opener",
    area: "voice",
    impact: 4,
    effort: 1,
    title: "Stock scene-setting phrase",
    pass: "No stock scene-setting phrases",
    fix: "Delete the sentence. The next one usually says what you mean.",
    test: (f) => cite(f, scan(f, STOCK_OPENER), "stock scene-setting phrases"),
  },
  {
    id: "stock-closer",
    area: "voice",
    impact: 3,
    effort: 1,
    title: "The post ends by repeating itself",
    pass: "The ending does not recap",
    fix: "Cut the recap. End on the next step, a limit or a fact the reader has not seen yet.",
    test: (f) => cite(f, f.paragraphs.slice(-3).filter((block) => STOCK_CLOSER.test(block.text)).map((block) => ({ block, text: block.text }))),
  },
  {
    id: "not-just-but",
    area: "voice",
    impact: 3,
    effort: 2,
    title: "'Not just X, but Y' framing",
    pass: "'Not just X, but Y' framing is rare",
    fix: "Say what the thing is and drop the thing it is not.",
    test: (f) => tooMany(f, NOT_JUST, 1, 1, "'not just X, but Y' framings"),
  },
  {
    id: "threes-everywhere",
    area: "voice",
    impact: 2,
    effort: 2,
    title: "Lists of three everywhere",
    pass: "Lists of three are not a habit",
    fix: "Keep the items that carry information. Often one of the three is a synonym of another.",
    test: (f) => tooMany(f, TRIAD, 3, 4, "lists of three words"),
  },
  {
    id: "em-dashes",
    area: "voice",
    impact: 2,
    effort: 1,
    title: "Em dashes as a habit",
    pass: "Em dashes are rare",
    fix: "Replace most of them with a comma, a colon or a full stop. On their own they prove nothing, but many readers take them as a sign of an unedited draft.",
    test: (f) => {
      const hits = scan(f, /\u2014|\s(?:\u2013|--)\s/g).map(({ block, text }) => ({ block, text }));
      return hits.length >= 3 && perThousand(f, hits.length) > 3 ? cite(f, hits, "em dashes") : null;
    },
  },
  {
    id: "hedge-stack",
    area: "voice",
    impact: 3,
    effort: 1,
    title: "Hedges stacked on hedges",
    pass: "Claims are not double hedged",
    fix: "Keep one hedge at most, and say what the doubt depends on.",
    test: (f) => cite(f, scan(f, HEDGE_STACK), "stacked hedges"),
  },
  {
    id: "empty-intensifiers",
    area: "voice",
    impact: 2,
    effort: 1,
    title: "Empty intensifiers",
    pass: "Intensifiers are rare",
    fix: "Delete the word, or replace it with the fact that made you want it.",
    test: (f) => tooMany(f, INTENSIFIER, 3, 4, "intensifiers"),
  },
  {
    id: "hype-words",
    area: "voice",
    impact: 3,
    effort: 1,
    title: "Hype words",
    pass: "No hype words",
    fix: "Replace each one with what the thing does, in numbers or plain verbs.",
    test: (f) => cite(f, scan(f, HYPE), "hype words"),
  },
  {
    id: "ai-vocabulary",
    area: "voice",
    impact: 3,
    effort: 2,
    title: "Many words that AI drafts overuse",
    pass: "Few words that AI drafts overuse",
    fix: "Swap them for the plain word you would say out loud. One is fine: the pile is what reads as unedited. This is a style signal, not proof of who wrote it.",
    test: (f) => {
      const hits = scan(f, AI_WORD);
      return hits.length >= 3 && perThousand(f, hits.length) >= 3 ? cite(f, hits, `such words, about ${round1(perThousand(f, hits.length))} per 1,000 words`) : null;
    },
  },
  {
    id: "filler-phrases",
    area: "voice",
    impact: 3,
    effort: 1,
    title: "Filler phrases",
    pass: "Filler phrases are rare",
    fix: "Delete the phrase and start with what follows it.",
    test: (f) => tooMany(f, FILLER, 2, 1, "filler phrases"),
  },
  {
    id: "participle-tails",
    area: "voice",
    impact: 3,
    effort: 2,
    title: "Sentences that trail off into a comment",
    pass: "Sentences end on their point",
    fix: "Cut the tail after the comma. If it holds a real consequence, give it its own sentence with proof.",
    test: (f) => tooMany(f, TAIL, 2, 2, "trailing comments"),
  },
  {
    id: "transition-openers",
    area: "voice",
    impact: 2,
    effort: 1,
    title: "Formal connectors open sentence after sentence",
    pass: "Sentences do not lean on formal connectors",
    fix: "Delete the connector. If the link between two sentences is not clear without it, reorder them.",
    test: (f) => {
      const hits = f.sentences.flatMap((sentence) => {
        const match = TRANSITION.exec(sentence.text);
        return match ? [{ block: sentence.block, text: sentence.text, match: match[0] }] : [];
      });
      return hits.length >= 3 && perThousand(f, hits.length) > 2 ? cite(f, hits, "sentences open with a formal connector") : null;
    },
  },
  {
    id: "uniform-rhythm",
    area: "voice",
    impact: 2,
    effort: 3,
    title: "Sentences are nearly all the same length",
    pass: "Sentence length varies",
    fix: "Vary it on purpose: follow a long sentence with a short one, and join two that belong together.",
    skip: (f) => (f.sentences.filter((sentence) => sentence.block.kind === "paragraph").length >= 12 ? null : FEW_SENTENCES),
    test: (f) => {
      const spread = rhythm(f);
      return spread < 0.3 ? `Sentences average ${f.stats.avg_sentence_words} words and vary by only about ${Math.round(spread * 100)}% around that.` : null;
    },
  },
  {
    id: "headings-clever",
    area: "voice",
    impact: 2,
    effort: 1,
    title: "Headings that are clever instead of clear",
    pass: "Headings are plain",
    fix: "Say what the section covers in the words a reader would search for. A reader who scans only headings should know what the post says.",
    skip: needsSections,
    test: (f) => cite(f, headingHits(f, CLEVER_HEADING), "headings tease instead of telling"),
  },
  {
    id: "headings-title-case",
    area: "voice",
    impact: 1,
    effort: 1,
    title: "Headings In Title Case",
    pass: "Headings are in sentence case",
    fix: "Capitalise only the first word and proper names, unless your style guide says otherwise.",
    skip: needsSections,
    test: (f) => {
      const hits = f.headings.filter((block) => isTitleCase(block.text));
      return hits.length >= 3 && hits.length > f.headings.length / 2 ? cite(f, hits.map((block) => ({ block, text: block.text })), "headings in title case") : null;
    },
  },
  {
    id: "emoji-markers",
    area: "voice",
    impact: 2,
    effort: 1,
    title: "Emoji used as heading or bullet markers",
    pass: "Headings and list items do not start with an emoji",
    fix: "Remove the emoji. Screen readers read each one out before the text.",
    test: (f) => cite(f, f.parsed.blocks.filter((block) => (block.kind === "heading" || block.kind === "item") && EMOJI_LEAD.test(block.text)).map((block) => ({ block, text: block.text })), "headings or list items start with an emoji"),
  },
  {
    id: "fake-specifics",
    area: "voice",
    impact: 4,
    effort: 2,
    title: "Specifics nobody can check",
    pass: "Examples and studies can be checked",
    fix: "Use a real person, company or study with a name and a link. If the example is made up, say so, or use your own.",
    test: (f) => {
      const hits: Found[] = [];
      for (const sentence of f.sentences) if (!sentence.linked) for (const match of sentence.text.slice(0, 2000).matchAll(FAKE_SPECIFIC)) hits.push({ block: sentence.block, text: sentence.text, match: match[0] });
      return cite(f, hits, "specifics that cannot be checked");
    },
  },
  {
    id: "chat-residue",
    area: "voice",
    impact: 5,
    effort: 1,
    title: "Text addressed to or from an AI chat is still in the draft",
    pass: "No text from an AI chat is left in the draft",
    fix: "Delete the sentence, then read the draft from the top once more for others like it.",
    test: (f) => cite(f, chatLeftovers(f), "leftovers from an AI chat"),
  },
  {
    id: "placeholder-text",
    area: "voice",
    impact: 5,
    effort: 1,
    title: "Placeholder text is still in the draft",
    pass: "No placeholder text is left in the draft",
    fix: "Fill in each placeholder with the real detail, or cut the sentence.",
    test: (f) => {
      // A post that hands out a template is meant to show slots.
      if (/\btemplates?\b/i.test(f.title)) return null;
      const inHeadings = [f.titleBlock, ...f.headings].flatMap((block) => (block && block.text.search(PLACEHOLDER) >= 0 && !isMention(f, block, block.text.search(PLACEHOLDER)) ? [{ block, text: block.text }] : []));
      return cite(f, [...scan(f, PLACEHOLDER), ...inHeadings], "placeholders");
    },
  },
];

/* -------------------------------------------------------------------------- */
/* grade_post: scoring                                                         */
/* -------------------------------------------------------------------------- */

const RULES: Rule[] = [...ANSWER_RULES, ...SEARCH_RULES, ...CREDIBILITY_RULES, ...STRUCTURE_RULES, ...READABILITY_RULES, ...VOICE_RULES];

/** Rules that read structure, links and numbers instead of English wording. They are the ones that run on a draft in another language. */
const ANY_LANGUAGE = new Set(
  "opening-missing opening-too-long opening-question query-not-in-opening title-missing title-length title-query-missing title-h1-mismatch meta-description-length meta-description-repeats-title meta-description-query-missing keyword-stuffing internal-links-missing link-placeholder image-alt-missing date-invalid external-links-missing ai-link-residue headings-missing h1-multiple heading-level-skipped section-too-long section-empty intro-too-long headings-repeated text-repeated text-only comparison-table-missing sentences-long sentence-very-long paragraphs-long paragraphs-dense em-dashes uniform-rhythm emoji-markers placeholder-text own-material-missing".split(" "),
);
const NOT_ENGLISH: Skip = { what: "The draft does not read as English", why: "Checks on wording, bylines and first-hand detail know English only. Have a fluent reader judge those." };
const ENGLISH = new Set("the and to it are you your with that this from be when can what how".split(" "));

/** A rough language test: English prose uses the words above all the time, other languages share only a few of them. A draft too short to tell counts as English. */
function readsAsEnglish(f: Facts): boolean {
  const words = f.text.slice(0, 6000).toLowerCase().split(/[^\p{L}\p{M}]+/u).filter(Boolean);
  if (words.length < 40) return !NO_SPACES.test(f.text.slice(0, 6000));
  return words.filter((word) => ENGLISH.has(word)).length / words.length >= 0.07;
}

/** Exposed so the site and docs can quote the real number. */
export const GRADE_POST_RULE_COUNT = RULES.length;

type Finding = GradePostOutput["findings"][number];

const AREA_WEIGHTS: Record<Area, number> = { answer: 0.22, credibility: 0.22, search: 0.16, voice: 0.16, structure: 0.13, readability: 0.11 };
const AREA_NAMES: Record<Area, string> = { answer: "answering first", search: "search basics", credibility: "credibility", structure: "structure", readability: "readability", voice: "voice" };
/** A draft with a critical finding is not ready to publish, so its overall score stops in the C band whatever else is right. */
const CRITICAL_CAP = 75;

function severityOf(impact: number): Finding["severity"] {
  if (impact >= 5) return "critical";
  if (impact === 4) return "high";
  return impact === 3 ? "medium" : "low";
}

/** Quadratic in impact, the scale audit_page uses: one missing answer costs more than three small slips. */
function areaScore(findings: Finding[], area: Area): number {
  const penalty = findings.filter((finding) => finding.area === area).reduce((sum, finding) => sum + finding.impact ** 2 * 1.6, 0);
  return Math.max(0, Math.round(100 - penalty));
}

function gradeOf(score: number): GradePostOutput["grade"] {
  if (score >= 90) return "A";
  if (score >= 80) return "B";
  if (score >= 70) return "C";
  return score >= 60 ? "D" : "F";
}

function summarise(grade: GradePostOutput["grade"], scores: GradePostOutput["scores"], findings: Finding[], first: string): string {
  const areas = Object.keys(AREA_WEIGHTS) as Area[];
  const weakest = areas.reduce((low, area) => (scores[area] < scores[low] ? area : low), areas[0]);
  const urgent = findings.filter((finding) => finding.severity === "critical" || finding.severity === "high").length;
  const weak = scores[weakest] < 100 ? `, weakest on ${AREA_NAMES[weakest]} (${scores[weakest]})` : "";
  const start = `The draft grades ${grade} at ${scores.overall} of 100${weak}.`;
  if (!findings.length) return `${start} No rule that could run found a problem.`;
  return `${start} It has ${findings.length} finding${findings.length === 1 ? "" : "s"}, ${urgent} of them critical or high: start with "${first}".`;
}

export function gradePost(raw: GradePostInput): GradePostOutput {
  const input = GradePostInput.parse(raw);
  const f = readFacts(input);

  const findings: Finding[] = [];
  const passed: string[] = [];
  const skipped = new Map<string, GradePostOutput["not_checked"][number]>();
  const english = readsAsEnglish(f);
  for (const rule of RULES) {
    const skip = english || ANY_LANGUAGE.has(rule.id) ? rule.skip?.(f) : NOT_ENGLISH;
    if (skip) {
      const group = skipped.get(skip.what) ?? { ...skip, rules: [] };
      group.rules.push(rule.id);
      skipped.set(skip.what, group);
      continue;
    }
    const evidence = rule.test(f);
    if (evidence) findings.push({ id: rule.id, area: rule.area, severity: severityOf(rule.impact), title: rule.title, evidence: clip(evidence, 240), fix: rule.fix, impact: rule.impact, effort: rule.effort });
    else passed.push(rule.pass);
  }
  findings.sort((a, b) => b.impact - a.impact || a.effort - b.effort || (a.id < b.id ? -1 : 1));

  const scores = { answer: 0, search: 0, credibility: 0, structure: 0, readability: 0, voice: 0, overall: 0 };
  const areas = Object.keys(AREA_WEIGHTS) as Area[];
  for (const area of areas) scores[area] = areaScore(findings, area);
  const weighted = Math.round(areas.reduce((sum, area) => sum + scores[area] * AREA_WEIGHTS[area], 0));
  // With no readable text nearly every rule passes for lack of anything to find, so there is nothing to give points for.
  scores.overall = !f.stats.words ? 0 : findings.some((finding) => finding.severity === "critical") ? Math.min(CRITICAL_CAP, weighted) : weighted;
  const grade = gradeOf(scores.overall);

  // Critical findings block publishing, so they lead. After them, the most effect for the least work.
  const worth = (finding: Finding) => (finding.severity === "critical" ? 100 : 0) + finding.impact * 2.2 - finding.effort;
  const checks = new Map(RULES.map((rule) => [rule.id, rule.check]));
  const fixFirst = [...findings]
    .sort((a, b) => worth(b) - worth(a))
    .slice(0, 5)
    .map(({ id, title, fix }) => {
      const byEye = checks.get(id);
      return { id, title, fix, check: `${byEye ? `${byEye} Then grade` : "Grade"} the new draft: ${id} must be gone from findings.` };
    });

  const done = (grade === "A" || grade === "B") && !findings.some((finding) => finding.severity === "critical" || finding.severity === "high");
  return {
    scores,
    grade,
    summary: summarise(grade, scores, findings, fixFirst[0]?.title ?? ""),
    findings,
    passed,
    not_checked: [...skipped.values()],
    fix_first: fixFirst,
    stats: f.stats,
    stop_rule: "Stop at grade A or B with no critical or high finding. Stop too when a finding needs a fact only the author has: ask for it, never make it up. Do not chase 100: a fix that makes the post worse to read is not a fix.",
    next: `${english ? "" : "The draft does not read as English prose, so the wording checks did not run and the grade covers structure, links and length only. "}${f.stats.words < 300 ? "It is under 300 words, so the checks that need a full post did not run and the grade says less. " : ""}${done
      ? "The draft is ready for a human read. Check every link and number by hand, then call make_seo_files for the JSON-LD and head tags."
      : "Make the fix_first changes yourself in the draft, in order. Then call grade_post again with the same title, meta_description, primary_query and format, and compare the scores."}`,
  };
}

/* -------------------------------------------------------------------------- */
/* Registration                                                                */
/* -------------------------------------------------------------------------- */

export const PLAN_POST_TITLE = "Plan a blog post before writing it";

export const PLAN_POST_DESCRIPTION =
  "Use before writing any blog post, article, tutorial, comparison, announcement or changelog post. Returns the brief you write from: the post format and why it fits, five working titles of 60 characters or fewer, a slug, the spec for a 40 to 60 word direct answer at the top, an outline where each section has its job, the question it answers, the proof it needs and a word budget, reader questions to confirm in real search results, research steps, what only the author can add, link, image and schema rules, one call to action, AI-writing patterns to avoid and pass or fail checks. Then do the research steps, write the post yourself section by section, and call grade_post on the draft. It is a plan, not a draft: it holds no facts about the topic and does not promise rankings.";

export const PLAN_POST_EXAMPLE: PlanPostInput = {
  topic: "How to set up a Postgres read replica",
  audience: "backend developers who run one database",
  goal: "answer",
  primary_query: "postgres read replica setup",
};

export const GRADE_POST_TITLE = "Grade a blog post draft and say what to fix";

export const GRADE_POST_DESCRIPTION =
  "Use on any blog post or article draft before it is published, and again after each round of edits. Send the draft as markdown or HTML, with the title, meta description and primary_query if you have them. Returns scores out of 100 for answer, search, credibility, structure, readability and voice, a grade A to F, findings that quote the draft with a line number and say exactly what to change, the five fixes to make first with how to check each one, counts (words, long sentences, links, figures with and without a source) and what could not be checked. Then make the fixes yourself, grade again and stop when stop_rule is met. Rules are fixed and repeatable. It flags unsourced numbers, unnamed experts, stock phrases and leftover AI chat text, but it cannot tell whether a claim is true.";

export const GRADE_POST_EXAMPLE: GradePostInput = {
  title: "How to set up a Postgres read replica",
  primary_query: "postgres read replica setup",
  format: "how_to",
  audience: "backend developers",
  draft: `---
author: Ada Okafor
date: 2026-03-02
---

# How to set up a Postgres read replica

A Postgres read replica setup takes four steps: turn on replication on the primary, create a replication user, copy the data with pg_basebackup and start the second server. The replica then follows the primary and answers read queries. You need two servers on the same major version.

## What you need first

You need two servers on the same Postgres major version and a network path between them. We ran these steps on version 16 with two small Debian machines.

## Steps

1. Set wal_level to replica on the primary and restart it.
2. Create a user with the REPLICATION role.
3. Run pg_basebackup on the second server with the -R flag, which writes the [standby settings](https://www.postgresql.org/docs/16/app-pgbasebackup.html) for you.
4. Start the second server.

## How to check it worked

Query pg_stat_replication on the primary. You should see one row with the state streaming. In our first attempt the row was missing, because the firewall blocked port 5432.

## What to do next

Point one read-only report at the replica and watch the lag for a day. Our notes on [measuring replication lag](/blog/replication-lag) show the query we use.`,
};
