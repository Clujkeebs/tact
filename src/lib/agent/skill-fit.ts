import { readSkillQuery, saidBy, scoreSkillText, SKILLS, type SkillText } from "./skills";

/** Words that follow "never" or "don't" when something is broken, not when it is off limits. */
const BROKEN = "(?:know|work|have|get|see|understand|load|open|show|start|run|save|send|sync|match|connect|add|arrive[ds]?|expires?)";
const LIMITS: RegExp[] = [
  // "don't touch auth, billing or the api", "without popups", "never on friday", "leave the footer alone"
  new RegExp(`\\b(?:don['’]?t|do not|never|without|no need (?:for|to))\\b(?! ${BROKEN}\\b)[^,.;!?\\n]*(?:,(?: [^\\s,.;!?]+){1,3}(?=,| or | nor ))*(?:,?(?: [^\\s,.;!?]+){0,3} (?:or|nor) [^,.;!?\\n]*)?`, "gi"),
  /\bleave (?:the |my |our )?[^,.;!?\n]{2,40}? (?:alone|as (?:it is|is|they are))\b/gi,
  // "no hats, sunglasses or busy walls" as a condition, not "no idea why" or "no one can log in"
  /(?:^|[,.;(]|\b(?:and|but|with)) *(?:no|not|nothing)\b(?! (?:one|longer|idea|sound|results?|response|sure|working|loading)\b)[^,.;!?\n]*(?:,(?: [^\s,.;!?]+){1,3}(?=,| or ))*(?:,?(?: [^\s,.;!?]+){0,3} or [^,.;!?\n]*)?/gi,
];

/** The request without what it says to leave alone: "do not touch auth, add the export button" is not about auth. */
export function withoutLimits(request: string): string {
  const rest = LIMITS.reduce((text, limit) => text.replace(limit, " "), request);
  return rest.trim().length >= 8 ? rest : request;
}

let SAID: Map<string, number> | undefined;
/** A word most skills say tells little about any of them. */
function rarity(term: string): number {
  SAID ??= saidBy();
  return Math.log((SKILLS.length + 1) / ((SAID.get(term) ?? 0) + 1));
}

const sameWord = (a: string, b: string) => a === b || (Math.min(a.length, b.length) >= 4 && (a.startsWith(b) || b.startsWith(a)));

const longest = (terms: string[]) => Math.max(0, ...terms.map(rarity));
const plainTerms = (text: string) => readSkillQuery(text).terms.filter((term) => term.weight === 1 && !term.idiom).map((term) => term.term);
const sum = (terms: string[]) => terms.reduce((total, term) => total + rarity(term), 0);

/**
 * How likely a skill is about what a request is about, from 0 to 1. A search score only counts shared words, so
 * "our snowflake bill doubled" found a skill on household utility bills. This asks how much of what each says the
 * other says too, with rare words counting for more. The weights were fitted on 1174 request and skill pairs
 * judged by readers who saw no scores (tests/skill-fit.test.ts holds the cases that started it).
 */
export function skillFit(request: string, skill: SkillText, about: { best?: boolean; general?: boolean } = {}): number {
  const query = readSkillQuery(request);
  const asked = query.terms.filter((term) => term.weight === 1 && !term.idiom).map((term) => term.term);
  const title = plainTerms(skill.title);
  const when = plainTerms(skill.when);
  const inWhen = when.filter((word) => asked.some((term) => sameWord(word, term)));
  const said = asked.filter((term) => [...title, ...when].some((word) => sameWord(word, term)));
  const named = (skill.id.split(".").pop() ?? "").split("-").filter((word) => word.length > 2);
  const inName = named.filter((word) => query.terms.some((term) => sameWord(word, term.term))).length;
  const points =
    1.03 * (sum(inWhen) / (sum(when) || 1)) +
    0.9 * (sum(said) / (sum(asked) || 1)) +
    1.63 * (inName / (named.length || 1)) +
    0.95 * (scoreSkillText(query, skill).phrase ? 1 : 0) +
    0.87 * (longest(inWhen) / 8.5) +
    0.51 * (title.some((word) => asked.some((term) => sameWord(word, term))) ? 0 : 1) +
    -0.61 * (Math.min(asked.length, 15) / 15) +
    0.48 * (about.best ? 1 : 0) +
    -0.54 * (about.general ? 1 : 0) +
    -2.33;
  return 1 / (1 + Math.exp(-points));
}
/** At this a skill fits: three in five were right on pairs held back from the fitting. Below it nothing is sent. */
export const SKILL_FITS = 0.4;

/** Something people look at. A check "against the live site" is about the thing checked. */
const LOOKED_AT =
  /\b(?:pages?|sites?|websites?|web ?shop|storefront|homepage|landing|screens?|ui|ux|design|layout|look(?:s|ing)?|hero|nav(?:bar|igation)?|menu|header|footer|sidebar|buttons?|cta|forms?|css|colou?rs?|fonts?|contrast|spacing|mobile|dashboard|app|checkout|convert\w*|conversions?|sign-?ups?|bounce|clutter\w*|visual\w*|headline|banner|popups?|modal)\b/i;
/** Work under the screen: its design skills have nothing to say about it. */
const UNDER_THE_SCREEN =
  /\b(?:ci|pipeline|quer(?:y|ies)|sql|database|db|tests?|backend|server|api|bundle|build time|lint|types?|memory|cache|speed(?: up)?|slow\w*|faster|load(?:s|ing)? time|latency|seo|rank(?:ing)?s?|google|essay|story|email|letter|speech|cv|resume|spreadsheet|doc(?:ument)?|prompt)\b/i;

/** Whether improving this is design work, so the design skills every page starts from belong in the reply. */
export function isScreenWork(request: string): boolean {
  const about = withoutLimits(request).replace(/\bagainst\b[^,.;!?\n]*/gi, " ");
  return LOOKED_AT.test(about) && !UNDER_THE_SCREEN.test(about);
}

/** Whether the request rules out what a skill is named for: "review the code, not the tests" and review.tests-in-diff. */
export function ruledOut(request: string, skillId: string): boolean {
  const kept = readSkillQuery(withoutLimits(request)).terms.map((term) => term.term);
  const gone = readSkillQuery(request).terms.map((term) => term.term).filter((term) => !kept.includes(term));
  const named = plainTerms((skillId.split(".").pop() ?? "").replaceAll("-", " "));
  return named.some((word) => gone.some((term) => sameWord(word, term)));
}

const NOT_CODE =
  /\b(?:my|our|the|a|this)\b(?: [\w'-]+){0,2} (?:pitch|letter|essay|cv|resume|résumé|speech|talk|story|poem|toast|bio|proposal|deck|slides|menu wording|email|newsletter|grades?|sleep|posture|diet|french|spanish|german|english|relationship|marathon time|running pace|credit score|spending|budget|commute|morning|cooking|recipe|garden|handwriting)\b(?! (?:score|page|screen|form|editor|app|component|endpoint|template|field|parser|sender|queue|service|widget|builder|generator|table|tracker|api|planner|scaler|import|export|flow|module|card))/i;
const NAMES_CODE = /\b(?:code|component|endpoint|api|function|script|template|render\w*|parser|bug|repo|class|module|query|css|html|tests?|deliver\w*|bounce)\b|\.[a-z]{2,4}\b/i;

/** "Improve my sales pitch", said while working on a project, is still not a change to its code. */
export const isAwayFromCode = (request: string): boolean => NOT_CODE.test(request) && !NAMES_CODE.test(request);

/** Languages and frameworks a skill can be written for. "JavaScript" is not Java, and React or Node is too common to rule anything out. */
const STACKS: [RegExp, RegExp][] = [
  [/\b(?:python|pythonic|django|flask|fastapi|pytest|pandas|asyncio)\b/i, /\b(?:python|py|django|flask|fastapi|pytest|pandas|asyncio|pip|poetry|uvicorn|celery|jupyter|notebook)\b|\.py\b/i],
  [/\b(?:rust|cargo|tokio)\b/i, /\b(?:rust|cargo|tokio|crates?)\b|\.rs\b/i],
  [/\b(?:golang|go concurrency|go (?:patterns|testing|services?))\b/i, /\b(?:golang|go|goroutines?|gin)\b|\.go\b/i],
  [/\b(?:java|spring(?: boot)?|kotlin|android|jetpack)\b/i, /\b(?:java|spring|kotlin|android|jetpack|gradle|maven|jvm)\b|\.(?:java|kt)\b/i],
  [/\b(?:swift|swiftui|ios|xcode)\b/i, /\b(?:swift|swiftui|ios|iphone|ipad|xcode|app store|macos)\b/i],
  [/\b(?:ruby|rails|rspec)\b/i, /\b(?:ruby|rails|rspec|gem|sidekiq)\b|\.rb\b/i],
  [/\b(?:php|laravel|symfony)\b/i, /\b(?:php|laravel|symfony|composer|wordpress|eloquent)\b/i],
  [/\b(?:c#|csharp|dotnet|\.net|blazor)/i, /\b(?:csharp|dotnet|blazor|asp|nuget|unity)\b|c#|\.net\b|\.cs\b/i],
  [/\b(?:elixir|phoenix)\b/i, /\b(?:elixir|phoenix|ecto|mix)\b/i],
  [/\b(?:angular|rxjs)\b/i, /\b(?:angular|rxjs)\b/i],
  [/\b(?:flutter|dart)\b/i, /\b(?:flutter|dart)\b/i],
];

/** Whether a skill is written for a language or framework that nothing said so far is about: a Python guide for "use async/await". */
export function otherStack(skill: Pick<SkillText, "id" | "title">, said: string): boolean {
  const named = `${skill.id.replace(/[._-]/g, " ")} ${skill.title}`;
  return STACKS.some(([written, mentioned]) => written.test(named) && !mentioned.test(said));
}

/** Skills whose subject shares an everyday word with other work: "check the copy" is about words, not about a Copy button. */
const SUBJECT_SAID: Record<string, RegExp> = {
  "craft.copy-save-feedback": /\b(?:buttons?|clipboard|copied|copy (?:link|code|icon)|click\w*|toasts?|saved|autosave)\b/i,
};
export const saysSubject = (skillId: string, request: string): boolean => !Object.hasOwn(SUBJECT_SAID, skillId) || SUBJECT_SAID[skillId].test(request);
