import { everydayPiece } from "./skill-domains";
import { pageIsTheWork, settlePageKind } from "./page-work";
import { settleRefactor } from "./refactor-work";
import { settleWork, workSort } from "./work-sort";
import { fitMetric, namedTarget, slowPage } from "./metric-fit";
import { designIntent } from "../prompts/design-directions";
/**
 * Intake: every request is read into a contract before any work starts.
 *
 * People talk to agents in shorthand ("lock in and cook", "make it pop",
 * "continue") and in long voice rants. The agent should not guess what they
 * meant, and should never ask what a word means. Intake reads the request
 * against what Tact already knows (the projects with recent runs, the
 * project's key numbers, the user's own words for things) and returns:
 *
 * - real_goal: the job in one clean sentence
 * - project: which project it is about, picked from memory when not named
 * - kind and modes: the kind of work, and how to run it (loop, lock in, optimize, quick, design)
 * - success_metric: the number or check that says it worked
 * - constraints, only_user_can, assumptions: one line each
 *
 * Deterministic and pure: no model call. The keyword classifier is the
 * fallback for whatever the contract does not settle.
 */
import { cleanRequest, improvementGoal, wantsDraft, wantsPromptRewrite } from "../prompts/optimize";
import { wantsSpeed } from "../prompts/speed";
import { checkInFor, isCheckIn } from "./checkin";
import { LONG_REQUEST_CHARS, dictatedGoal, isJobList, readSpoken, repairSpeech, spokenGoal, type Dictation, testsFirst, STOP_FIX } from "./dictation";
import { memoriesInScope, words as topicWords, type Memory } from "./memory";
import { taskReviews } from "./task-reviews";
import { onlyStates, tellsNotOrders, tellsOfABug } from "./bug-report";
import { CODE_KINDS, classifyGoal, withoutApology, type MissionKind } from "./mission";
import { isTune } from "./profile";

export const MODES = ["loop", "lock_in", "optimize", "quick", "design", "check_in", "tune", "plan_only", "ask_first", "full_auto", "answer", "ideas", "see", "watch", "swarm", "budget"] as const;
export type Mode = (typeof MODES)[number];

interface Word {
  says: RegExp;
  mode: Mode;
  means: string;
}

/** What the user's shorthand means. A word here is never asked about: the assumption is stated in one line. */
export const DEFAULT_VOCAB: Word[] = [
  { says: /\b(continue|cook(ing)?|keep going|keep cooking|grind|carry on|go go go|send it|work (?:till|until) you can'?t(?: anymore)?|don'?t stop|never stop)\b|^(\w+ ){0,3}work$|^work\b(?! on| with| for| in)/, mode: "loop", means: "autonomous loop, top move first, no stops" },
  { says: /\b(look at (?:the |this |my )?(?:image|picture|photo|screenshot|screen|design|mockup)|screenshot|\.(?:png|jpe?g|webp|gif)\b|what(?:'s| is) (?:in|on) (?:the|this) (?:image|picture|screen))/, mode: "see", means: "look at the image yourself before answering" },
  { says: /\b(watch (?:this|the|my) (?:video|clip|recording|loom)|(?:this|the|my) video|youtube\.com|youtu\.be|loom\.com|\.(?:mp4|mov|webm)\b|screen recording|tiktok\.com)/, mode: "watch", means: "watch the video: transcript plus frames" },
  { says: /\b(swarm|sub[ -]?agents|(?:\d+|two|three|four|five|six|multiple|several|many) agents|agent (?:army|team)|clone army|in parallel)\b/, mode: "swarm", means: "split into parallel agents, capped, each with its own check" },
  { says: /\b(overspend\w*|spending too much|burn(?:ing|ed)? (?:through )?(?:tokens|credits|usage|money)|usage limit|token(?:s)? (?:cost|bill)|too expensive|on a budget)\b/, mode: "budget", means: "watch spend: estimate first, stop branches that are not moving" },
  { says: /\b(ideas?|brainstorm|what (?:else )?(?:could|should) (?:we|i) (?:add|build|do|try)|how (?:can|could) (?:we|i) (?:make|grow|get|stand out|be unique|win))\b/, mode: "ideas", means: "ideas: many concrete options, ranked, one bold" },
  // "Approved" has to end its clause: "Approved orders should show a green badge" is work, and "I approved the invoice" is news.
  { says: /\b(?<!\b(?:when|after|before|once|if|until|unless|that|and) )i app?roved?(?: (?:all|both|everything|it|them|this|these|(?:all )?(?:of )?(?:the|these|those|your) (?:drafts?|posts?)))?(?=[.,!;]|$| (?:so|now|and) )|^(?:(?:ok|okay|yes|yep|yeah|great|perfect|nice|good|cool|looks (?:good|great)|lgtm|all|it.?s|they.?re|they are|it is|everything(?: is|.s)?|the drafts are)[,.! ]+)*app?roved(?: (?:all|both|everything|them|it))?(?=[.,!;]|$| (?:so|now|and|send|post) )|\b(?:you have my (?:yes|ok|approval)|yes to (?:all|everything|the drafts?)|go ahead and (?:post|submit|send))\b/, mode: "loop", means: "approval: send or submit the drafted items that were waiting on the user's yes, then keep going" },
  { says: /\b(plan only|just (?:plan|a plan)|only plan|don'?t (?:change|touch|edit) anything|no changes|dry run|read[- ]only)\b/, mode: "plan_only", means: "plan only: read and propose, change nothing" },
  { says: /\b(ask (?:me )?(?:first|before (?:you )?(?:change|edit|writ|delet|push|deploy)\w*)|check with me (?:first|before)|confirm (?:with me )?before)\b/, mode: "ask_first", means: "ask before each change that writes, deletes, pushes or deploys" },
  { says: /\b(full auto|yolo|don'?t ask(?: me)?(?: anything)?|no questions|fully autonomous|just do (?:it|everything))\b/, mode: "full_auto", means: "full auto: no questions except what only the user can give" },
  { says: /\block(ed)? in\b/, mode: "lock_in", means: "this project only, finish what is open" },
  { says: /\b(optimi[sz]e|make (it|this|\w+(?: \w+){0,3}) (\d+x )?better|(make|making) (it|this) (actually )?(good|great|amazing|the (best|greatest))|\d+x|level (it )?up|improve|(more|higher) (people|users|signups|conversions?|sales|customers)( to)?( actually)? (subscribe|sign up|buy|convert)|(doesn't|does not|won't) convert|convert (better|more))\b/, mode: "optimize", means: "measured: a number moves, before and after" },
  { says: /\b(be quick|quickly|asap|in a hurry|no time|real quick)\b/, mode: "quick", means: "time limit, same quality bar" },
  { says: /\b(make (it|this) pop|look(s)? (sick|fire|clean|crisp|insane)|glow ?up|make it (sexy|beautiful|gorgeous))\b/, mode: "design", means: "design pass, done at audit grade B or better" },
];

/** A user's own word, saved with remember as `"phrase" means what`, e.g. "ship it" means deploy to production. */
const OWN_WORD = /^["“']?([^"”']{2,40})["”']?\s+(?:means|=)\s+(.{3,200})$/i;

export function userVocab(memories: Memory[]): { phrase: string; means: string }[] {
  return memories
    .filter((memory) => memory.kind === "preference" || memory.kind === "rule" || memory.kind === "fact")
    .map((memory) => OWN_WORD.exec(memory.text.trim()))
    .filter((match): match is RegExpExecArray => Boolean(match))
    .map((match) => ({ phrase: match[1].trim().toLowerCase(), means: match[2].trim().replace(/\.$/, "") }));
}

/** A project's key number, saved as a fact: `Key number: <name> = <value>` (finish saves these). */
const KEY_NUMBER = /^key number:\s*(.+?)(?:\s*=\s*(.+))?$/i;

export function keyNumbers(memories: Memory[], project: string): { name: string; value?: string }[] {
  return memories
    .filter((memory) => memory.kind === "fact" && memory.scope === project)
    .map((memory) => KEY_NUMBER.exec(memory.text.trim()))
    .filter((match): match is RegExpExecArray => Boolean(match))
    .map((match) => ({ name: match[1].trim(), ...(match[2] ? { value: match[2].trim() } : {}) }));
}

interface RunLike {
  goal: string;
  kind: string;
  scope: string;
  started_at: string;
  finished_at?: string;
  outcome?: string;
  summary?: string;
}

/** The start of a sentence or clause, or after another opener: where "okay", "yeah" and "anyway" only clear the throat. */
const OPENS = String.raw`(?<=(?:^|[,.;:!?\n(])\s*|\b(?:so|but|well|oh|um+|uh+|erm|yeah|ok|okay|alright|right|basically|honestly) )`;

/**
 * Words that say nothing about the task. Most of them also have a real use ("a like button", "Cancel to Okay", "what
 * kind of insurance", "just the header"), so each is dropped only where it can be nothing else: when in doubt it stays.
 */
const FILLER = new RegExp(
  [
    String.raw`\b(?:um+|uh+|erm|basically|literally|(?<!\bno,? )actually(?! no\b)|really|what i mean is|you know what i mean|that's basically it|you figure it out|let'?s try this|let'?s try again|so yeah|okay so|ok so)\b`,
    String.raw`(?<=[,.;:!?]\s*)like(?=\s*,)`,
    String.raw`(?<=\b(?:want|need|make|do|get|have|add|put|build|create|write|use|got|be|maybe|just|for|in|with|by|about|takes?|costs?) )like(?= (?:an?|some|\d+|really|super|more|maybe|one|two|three|four|five|ten)\b)`,
    String.raw`(?<=\b(?:to|under|over|around|every|after|taking|takes|took|its|it's|is|does|eats|wait|waits|at|only) )like(?= (?:\d+|an? (?:minute|hour|day|week|month|year)|(?:one|two|three|four|five|six|seven|eight|nine|ten|twelve|fifteen|twenty|thirty|forty|fifty|half)\b))`,
    String.raw`(?<=\bso )like(?= )`,
    String.raw`(?<=\b(?:is|are|was|were|it's|its|be|looks?|feels?) )like(?= (?:so|too|way|super|really|totally|completely|all|not|huge|big|tiny|small|slow|fast|broken|bad|good|great|weird|hidden|gone|half)\b)`,
    String.raw`\blike(?= (?:\d+|one|two|three|four|five|six|seven|eight|nine|ten|twenty|thirty|forty|fifty) ?(?:%|percent|per cent|seconds?|secs?|minutes?|mins?|hours?|days?|weeks?|months?|years?|times|gigs?|people)(?!\w))`,
    String.raw`(?<=\b(?:can|could) you |\bthen )like(?= (?!an?\b|the\b|this\b|that\b|it\b|my\b|our\b|and\b|or\b)\w)`,
    String.raw`(?<!\b(?:if|what|that|do|did|as|who|how|let|because|sure|customers?|them|him|her|everything|anything|all|people|someone|anyone) )\byou know\b(?! (?:if|what|how|where|who|when|why|which)\b)`,
    String.raw`(?<!\b(?:what|how|who|where|which|than|as|when|why|if|like|because|says?|that) )\bi (?:think|guess|mean)\b`,
    String.raw`(?<!\b(?:what|which|every|each|any|some|this|that|the|an?|these|those|one|two|all|same|other|only|no|new|right|wrong|different|best) )\b(?:kind|sort) of\b`,
    String.raw`\b(?:kinda|sorta)\b`,
    String.raw`\bor something(?=\s*(?:[,.;:!?)]|$)| (?:and|but|so|then|because|also|to|if)\b)`,
    String.raw`\bor whatever(?! (?:is|are|was|were|works?|fits?|suits?|looks?|feels?|makes?|breaks?|fails?|comes|else|it|they|we|i|you|u|the|your|my)\b)`,
    String.raw`(?<=^\s*|,\s*)whatever(?=\s*(?:[,.;!?]|$))`,
    String.raw`\bjust\b(?! (?:the|this|that|these|those|one|two|three|my|our|your|\d+)\b)`,
    String.raw`\bpretty much\b(?! (?:the same|identical|all|every|finished|done|ready|empty|complete)\b)`,
    OPENS + String.raw`(?:okay|alright|yeah|honestly|anyway|here we go|let'?s do this)\b(?! (?:button|message|status|icon|label|banner|and|or)\b)`,
  ].join("|"),
  "g",
);

const words = (text: string) => text.split(/\s+/).filter(Boolean);
const countWords = (text: string) => words(text).length;
const spaced = (project: string) => project.replace(/[-_./]+/g, " ").trim();

/** The projects Tact knows, most active first: recent runs, then anything saved for a project. */
export function knownProjects(runs: RunLike[], memories: Memory[], now: Date): { name: string; runs: number; open: number; last: string }[] {
  const table = new Map<string, { name: string; runs: number; open: number; last: string }>();
  for (const run of runs) {
    if (!run.scope || run.scope === "global" || isCheckIn(run.goal)) continue;
    const entry = table.get(run.scope) ?? { name: run.scope, runs: 0, open: 0, last: run.started_at };
    entry.runs += 1;
    if (!run.finished_at) entry.open += 1;
    if (run.started_at > entry.last) entry.last = run.started_at;
    table.set(run.scope, entry);
  }
  for (const memory of memories) {
    if (memory.scope === "global" || table.has(memory.scope)) continue;
    table.set(memory.scope, { name: memory.scope, runs: 0, open: 0, last: memory.created_at });
  }
  const fortnight = now.getTime() - 14 * 24 * 60 * 60 * 1000;
  const score = (entry: { runs: number; open: number; last: string }) =>
    (Date.parse(entry.last) >= fortnight ? 10 : 0) + entry.open * 2 + entry.runs + Date.parse(entry.last) / 1e13;
  return [...table.values()].sort((a, b) => score(b) - score(a));
}

/** A project named in the request, by its words in order ("tcg speed shipper" is tcg-speed-shipper). */
export function namedProject(text: string, projects: string[]): string | undefined {
  const flat = ` ${text.replace(/[^a-z0-9$]+/g, " ")} `;
  return projects
    .filter((name) => spaced(name).length >= 3)
    .sort((a, b) => b.length - a.length)
    .find((name) => flat.includes(` ${spaced(name)} `) || flat.includes(` ${name.replace(/[-_./]+/g, "")} `));
}

/** Words for a kind of job that the keyword classifier reads as something else. */
const SPEC_JOB = /\b(master prompt|mega prompt|system prompt|meta prompt|a prompt (for|to|that)|prompt to (put|paste|use)|spec(ification)?|prd|requirements doc(ument)?|design doc|technical brief|project brief)\b/;
const PAGE_HINT = /\b(page|landing|site|website|homepage|hero|url|https?:\/\/|ui|screen|dashboard)\b/;

const ONLY_USER = [
  { when: /\b(launch|create|deploy|mint)\b[^.]{0,30}\b(coin|token|memecoin)\b|\b(memecoin|meme coin|coin launch|token launch)\b/, line: "Connect the launch wallet in your own browser and approve the launch fee (never share a seed phrase)" },
  { when: /\b(post|tweet|announce|publish|outreach|dm|email|marketing|promot\w*|launch)\b/, line: "Say yes to each public post or message before it goes out" },
  { when: /\b(ads?|spend|budget|buy|pay|paid)\b/, line: "Set the most that may be spent" },
  { when: /\b(trad(e|ing)|swap|buy|sell)\b[^.]{0,30}\b(crypto|coins?|tokens?|stocks?|sol|eth|btc)\b/, line: "Approve each trade and set the per-trade and daily loss limits" },
  { when: /\b(domain|dns)\b/, line: "Change the DNS record at your registrar" },
];

/** A value to set, or a bill to pay, is not a number the work is measured by. */
const SETTING = /\b(?:limits?|thresholds?|prices?|fees?|timeouts?|rent|salary|minimum|maximum|discount|pool|ttl|retention|interval|cap|replicas|workers|size|width|height|padding|margin|radius|opacity|version|video|clip|quantity)\s*$/;

/** What a request can time with no project named. "The drive takes 40 minutes" is not one. */
const SOFTWARE_TIME = /\b(?:page|site|website|app|api|build|deploy|quer(?:y|ies)|checkout|dashboard|search|tests?|script|import|export|server)\b/;

/** The number the user named, with where it stands and where it should go. */
export function statedMetric(text: string, inProject = false): string | undefined {
  const amount = "(?:(?:under|below|over|above) )?[$€£]?\\d+(?:[.,:]\\d+)*(?: ?(?:%|ms|milliseconds?|seconds?|secs?|s|minutes?|mins?|hours?|hrs?|days?|k|stars?)(?![a-z]))?";
  const name = (words: string) => words.replace(/^(?:the|my|our|a)\s+/, "").replace(/[,.;:]+$/, "").replace(/ (?:down|up)$/, "").trim();
  const moved = new RegExp(`\\b(?:raise|lower|cut|reduce|increase|get|bring|grow|improve|drop|push|move the needle on)\\s+((?:my|our|the)\\s+[^.;,]{2,50}?)\\s+from (${amount}) (?:down |up )?to (${amount})`).exec(text);
  // "The kids from 3 to 5" is a time of day. A bare small number is one only for a rating or a score.
  const clock = moved && [moved[2], moved[3]].every((value) => /^\d{1,2}$/.test(value) && Number(value) <= 12) && !/\b(?:rating|score|reviews?|stars?|nps|grade|rank\w*|position|users|customers|sales|errors?|steps?|clicks?)\b/.test(moved[1]);
  if (moved && !clock && !SETTING.test(moved[1])) return `${name(moved[1])}, from ${moved[2]} to ${moved[3]}`;
  const went = new RegExp(`(?:^|[.;,] )([a-z][a-z ]{2,40}?) (?:went|dropped|fell|rose|climbed|grew) from (${amount}) to (${amount})`).exec(text);
  if (went && !SETTING.test(went[1])) return `${name(went[1])}, now ${went[3]} (was ${went[2]})`;
  const takes = new RegExp(`\\b([a-z][a-z ]{1,40}?) (?:takes?|cost|costs|is taking) (${amount})((?: per| to) \\w+)?`).exec(text);
  const target = new RegExp(`\\b(?:get|bring|cut|keep|make) (?:it|that|them) (?:down )?(?:to |under |below )+(${amount})|\\btarget(?: is)? (${amount})|\\b(?:should be|needs? to be|want it) (${amount})`).exec(text);
  const bare = target?.[1] ?? target?.[2] ?? target?.[3];
  // "It is 4 seconds now, get it under 1.5": the target is in the same unit.
  const unit = bare && /\d$/.test(bare) ? / ?(?:ms|milliseconds|seconds|secs?|minutes|mins?|hours|hrs?)$/.exec(new RegExp(`${amount} now`).exec(text)?.[0].replace(/ now$/, "") ?? "")?.[0] ?? "" : "";
  const goal = bare && bare + unit;
  const faster = /\b(?:faster|quicker|slow|speed|cache|cheaper|less|under|below)\b/.test(text);
  if (takes && !/^ (?:less|more|longer|shorter|faster|slower|earlier|later)\b/.test(text.slice(takes.index + takes[0].length)) && !/^(?:it|that|this|they|them)$/.test(name(takes[1])) && (inProject || SOFTWARE_TIME.test(takes[1])) && (goal || (faster && /\d ?(?:ms|s|sec|min|hour)/.test(takes[2])))) return `${name(takes[1])}${takes[3] ? (/^ to\b/.test(takes[3]) ? `${takes[3].slice(3)} time` : ` ${/\d ?(?:%|[$€£])|[$€£]/.test(takes[2]) || /\bcosts?\b/.test(takes[0]) ? "cost" : "time"}${takes[3]}`) : " time"}, now ${takes[2]}${goal ? `, target ${goal}` : ""}`;
  const now = new RegExp(`\\bmake (?:the |my |our )?([a-z ]{2,40}?) (?:faster|quicker|cheaper)\\b[^.]{0,20}?(${amount}) now`).exec(text);
  if (now) return `${name(now[1])} time, now ${now[2]}${goal ? `, target ${goal}` : ""}`;
  const lost = new RegExp(`\\b(?:reduce|cut|lower) ([a-z ]{3,40}?),? (?:we|i) (?:lose|have|get) (${amount})([^.;,]{0,30})`).exec(text);
  return lost ? `${name(lost[1])}, now ${lost[2]}${lost[3].trimEnd()}` : undefined;
}

/** Words a metric's name shares with half of all requests. */
const EVERYDAY_METRIC_WORD = /^(?:live|users?|messages?|pages?|sites?|websites?|numbers?|counts?|totals?|works?|working|checks?|checked|new|now|requests?|prompts?|code|things?|days?|weeks?|months?|steps?|parts?|tools?|existing|current|listed|lists?|servers?|results?|times?|files?|names?|words?|lines?)$/;

function metricFor(text: string, kind: MissionKind, modes: Mode[], page: boolean, saved: { name: string; value?: string }[], project?: string): { metric: string; assumed?: string } {
  // A project's key number fits the work it measures: a writing job ("write a post") is held to a
  // reach number (signups, visits) only, and a code number (tests, build, errors) never bars a goal.
  const writing = ["research", "launch", "marketing", "docs", "copy", "brand"].includes(kind);
  // Public writing can move a reach number the request does not name. A message to one person, a document or research cannot.
  const publicPiece = ["launch", "marketing"].includes(kind) || /\b(?:post|tweet|thread|ad|ads|announcement|newsletter|landing|campaign|tagline|headline)\b/i.test(text);
  const toSomeone = /\b(?:send|write|draft|text|message|dm|email|reply)\b.{0,30}\b(?:message|text|dm|email|reply|note)?\s*to (?:my |our |him\b|her\b|them\b|a (?:friend|customer|client|colleague))/i.test(text) || /\b(?:message|text|dm)\b/i.test(text);
  // A run can save a measurement for a single experiment. Prefer a match
  // to this task, breaking ties in the existing newest-first order.
  const projectWords = new Set(topicWords(project ?? ""));
  const terms = new Set(topicWords(text).filter((word) => !projectWords.has(word) && !/^(improve|optimize|app|project|please|time|last)$/.test(word)));
  // A shared surface ("checkout") cannot turn a conversion rate into a timing.
  const dimensions = [
    { request: /\b(speed|faster|slow|latency|load time)\b/i, metric: /\b(time|seconds|ms|latency|speed|duration|p95|p99)\b/i },
    { request: /\b(convert\w*|conversion|subscribe\w*|signups?)\b/i, metric: /\b(conversions?|signups?|sign ups?|subscribers?)\b/i },
    { request: /\b(revenue|sales|mrr|profit)\b/i, metric: /\b(revenue|sales|mrr|profit)\b/i },
  ];
  const dimension = dimensions.find(({ request }) => request.test(text))?.metric;
  const growth = /\b(signups?|sign ups?|visits?|visitors|followers|users|customers|revenue|mrr|sales|conversion|clicks|upvotes|subscribers)\b/i;
  const continuing = /^(?:optimi[sz]e|improve|keep improving) (?:it|this)(?: more)?[.! ]*$/i.test(text);
  let fits: (typeof saved)[number] | undefined;
  let best = 0;
  for (const entry of saved) {
    if (writing && !growth.test(entry.name)) continue;
    if (kind === "goal" && /\b(tests?|lint|build|errors?|types?)\b/i.test(entry.name)) continue;
    if (dimension && !dimension.test(entry.name)) continue;
    const named = [...new Set(topicWords(entry.name))];
    const hits = named.filter((word) => terms.has(word)).length;
    // "Setup" in a long request does not make "team preview configuration fields on setup" its number.
    // Nor does one everyday word: "the live site" is not about "misreads of the user's message, live".
    const telling = named.filter((word) => terms.has(word) && !EVERYDAY_METRIC_WORD.test(word)).length;
    // A long name was written for one experiment, so it has to be about the same thing, not touch it at one word.
    const matches = hits * 3 >= named.length && telling >= (named.length > 3 ? 2 : 1) && (hits >= 2 || named.length <= 2) ? hits : 0;
    const general = /^(?:(?:passing|failing|failed|total|open) )?(?:tests?|defects?|bugs?|errors?)$/i.test(entry.name);
    // A reach number is a short name for a count ("signups", "weekly visits"), not a sentence that mentions one
    // ("signup forms that can leak the email into the URL").
    const reach = writing && publicPiece && !toSomeone && growth.test(entry.name) && countWords(entry.name) <= 5 && !/\b(?:that|which|can|leak\w*|forms?|fail\w*|broken|missing)\b/i.test(entry.name);
    // A count of tests or errors stands for any work on the code, and for nothing else.
    const onCode = general && !page && (kind === "improve" || modes.includes("optimize") || (CODE_KINDS as readonly string[]).includes(kind));
    if (!matches && !dimension && !reach && !continuing && !onCode) continue;
    const score = matches + 1;
    if (score > best) {
      fits = entry;
      best = score;
    }
  }
  const stated = statedMetric(text, Boolean(project));
  if (stated && !["bugfix", "feature"].includes(kind)) return { metric: stated };
  if (fits) return { metric: `${fits.name}${fits.value ? ` (now ${fits.value})` : ""}` };
  if (modes.includes("optimize") && /\b(convert\w*|conversion|subscribe\w*|signups?)\b/.test(text)) {
    if (fitMetric("visit-to-signup conversion rate", text, kind)) return { metric: "visit-to-signup conversion rate", assumed: "Metric: visit-to-signup conversion rate; measure it first, set up tracking if none." };
  }
  const target = ["bugfix", "feature"].includes(kind) ? undefined : namedTarget(text);
  if (target) return { metric: target };
  const graded = pageIsTheWork(text, kind);
  const slow = slowPage(text) && !/\b(?:build|create|new|design|make (?:me |us )?an?)\b/.test(text);
  if (slow && ["build", "improve", "redesign"].includes(kind)) return { metric: "page load time, median of 5 runs, in seconds" };
  if (graded && (modes.includes("design") || (kind === "improve" && page) || kind === "redesign")) return { metric: "audit_page grade, B or better" };
  const guess: [RegExp, string][] = [
    [/^(?=.*\b(?:slow\w*|speed|faster|quicker|sluggish|laggy|forever|too long)\b)(?=.*\b(?:page|site|website|homepage|dashboard)\b)/, "page load time, median of 5 runs, in seconds"],
    [/\b(convert\w*|conversion|subscribe\w*|signups?|sign ups?)\b/, "visit-to-signup conversion rate"],
    [/\b(speed|fast(er)?|slow\w*|sluggish|laggy|takes? (?:forever|ages|too long|so long)|latency|load\w*|ship(per|ping)?|quick(er)?(?! questions?\b))\b/, "time to finish the main task, median of 5 runs, in seconds"],
    [/\b(memecoin|coin|token)\b/, "holders and 24h volume after launch"],
    [/\b(users?|customers?|growth|followers|audience)\b/, "weekly active users"],
    [/\b(revenue|money|sales|mrr|profit)\b/, "revenue per week"],
    [/\b(bugs?|errors?|crash\w*)\b/, "errors per day in the logs"],
  ];
  const hit = guess.find(([pattern]) => pattern.test(text));
  // "Fix the spelling across the site": no page to grade, and no number was named.
  if (kind === "improve" && page && !hit && !modes.includes("optimize")) return { metric: "" };
  if (modes.includes("optimize") || kind === "improve") {
    const metric = fitMetric(hit?.[1] ?? (!page && project ? "problems a repeatable check finds (failing tests, evals or defects), counted before and after" : "the one number the user cares most about for this project"), text, kind, project);
    if (metric) return { metric, assumed: `Metric: ${metric}; no matching number saved, so measure it first.` };
    return { metric, ...(modes.includes("optimize") ? { assumed: "No number was named: pick the one this work should move, say which, and measure it before and after." } : {}) };
  }
  const byKind: Partial<Record<MissionKind, string>> = {
    bugfix: "the failing case passes and stays fixed",
    feature: "it works end to end and the tests pass",
    test: "the suite passes and covers the new case",
    docs: "every section is filled from the user's words and a reader can act on it without asking",
    build: graded ? "audit_page grade, B or better" : "",
    launch: hit?.[1] ?? "launch-day visits and signups",
    marketing: hit?.[1] ?? "signups from each channel",
    goal: hit?.[1] ?? "the number the user set",
  };
  return { metric: fitMetric(byKind[kind] ?? "", text, kind) };
}

const NUMBER_WORDS: Record<string, string> = { one: "1", two: "2", three: "3", four: "4", five: "5", six: "6", seven: "7", eight: "8", nine: "9", ten: "10", twenty: "20", fifty: "50" };
/** A part that sets a limit rather than a goal. */
const LIMIT_START = /^((?:please|pls|plz) )?((?:don'?t|do not)(?! (?:forget|know|understand|have|get it|seem|think|care|remember|realize|want|like|need|work)\b)|never(?! (?:mind|got|asked|had)\b)|without|keep(?! (?:going|cooking|working|getting)\b)|only|no (?!not\b|wait\b|problem|worries|idea\b|one\b|thanks|longer|thats?\b|that'?s\b|need\b|rush\b|matter\b|actually\b|just\b|\d|(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|\w+teen|twenty|thirty|forty|fifty|hundred)\b(?! of\b)|big deal|\S*[_/]|[\w-]+ first$|(?:make|let|lets|use|put|change|set|by|in|to|on|at|for|with|from|sorry|hold|hang|scrap|forget)\b|(?:it|its|i|we|you|he|she|they|the|a|an|this)\b|(?!\w*(?:ing|s)\b)\w+ (?:it|him|her|them|me|the|a|an|my|our)\b)\w+|not (?!sure|working|a |the |in |on |only|yet\b|really|enough|just\b)\w+$|max(?:imum)? \d+|\d+ [\w-]+ (?:max(?:imum)?|tops|or (?:less|fewer))$|use only|leave .*\b(?:alone|as (?:it )?is)$|[\w &]{2,40} only$|at most|i (don'?t|do not) want (you )?to|(?:the |my |our )?[\w ]{2,40} (?:is|are|works?) (?:\w+ )?(?:(?:fine|good|ok|okay),? )?(?:don'?t|do not|never) (?:touch|change|edit|move) (?:it|them|that))\b/;

/** "Book tuesday, no wednesday": the second takes the place of the first. */
const swapsSort = (part: string, plain: string): boolean => {
  const said = /^no ([\w ]+)$/.exec(part)?.[1];
  const sort = said && SORTS.find((words) => said.replace(words, "") === "");
  return Boolean(sort && [...plain.slice(0, plain.indexOf(part)).matchAll(sort)].length);
};

/** What went wrong, said with a "no" or an "only": "no errors in the console", "works locally only". */
const SYMPTOM = /^(?!(?:please )?(?:only|use|keep)\b).{0,200}\b(?:is|are|was|were|bugs?|errors?|issues?|broken|happens|works?|fail\w*|breaks?|crash\w*|occurs|loads?|shows?|appears?|does|goes|gets)\b.* only$|^no (?:\w+ )?(?:errors?|logs?|output|response|warnings?|message)\b|^no \w+ (?:either|in the (?:response|console|logs?|network tab))\b|^(?:it )?(?:happens|works?|fails?|breaks?|crashes|occurs|loads?|shows?|appears)\b.* only$/;
/** "No results show up", "no receipt goes out": a sentence with its own verb says what happens. */
const NO_HAPPENS = /^no (?:[\w-]+ ){1,4}?(?:shows?|goes|go|comes?|appears?|arrives?|loads?|works?|gets?|is|are|was|were|happens?|runs?|can|cant|could|will|plays?|opens?|saves?|has|have)\b|^no no\b/;
/** "Lots of clicks but no calls", or a message that only says what is missing. */
const lacksOnly = (plain: string): boolean =>
  /\bno [^.,;]{1,60}[.,;]?\s+(?:(?:and|so|please|can you|just) )*(?:add|fix|create|write|make|handle|implement)(?: (?:it|them|one|some|that|this))?\s*(?:$|[.,;])/.test(plain) || (/^[^.!?]*\bno \w/.test(plain) && !/\b(?:without|until|unless) (?:my|i|me|asking)\b/.test(plain) && /\bno \w.{0,300}(?:[.,;] |\b(?:please|and|you|then) )(?:add|build|create|make|implement|include|set up|put in) (?:them|those|these|all (?:three|of them|four)|both)\s*(?:$|[.,;!?])/.test(plain)) || /^no (?!more\b|longer\b|other\b)(?:[\w-]+ ){1,2}(?:on|in|from|at|for) (?:the|my|our) [\w ]+$/.test(plain) || (!ORDER.test(plain) && /\b(?:get(?:s|ting)?|got|have|has|had|having)\b[^.,;]{2,60}\bbut no \w+$/.test(plain) && !/\b(?:want|need|give|find)\b/.test(plain));
/** In a report of a failure, with no order in front, these describe it too. */
const REPORTED = /^not \w+$|^only (?:on|in|when|if|after|for|sometimes)\b|^no \w+$/;
const STATES = /^[^,.]{0,80}\b(?:shows?|opens?|loads?|fails?|returns?|goes|works|says|jumps?|disappears?|freezes|gets?)\b/;
const ORDER = /^(?:please |just |also |then |can you |could you |tact,? )*(?:fix|add|build|make|create|write|change|update|refactor|clean|move|rename|deploy|remove|delete|do|get|give|translate|rewrite|reword|shorten|improve|redesign|speed|ship|run|test|migrate|upgrade|replace|convert|implement|merge|push|plan|cook|draft|summari[sz]e|explain|show|find|help|set|put|use|try|design|install|configure|send|book|grow|cut|reduce|lower|raise|increase|split|extract|port|generate|simplify|optimi[sz]e|review|check|describe|solve|turn|edit|answer|tell|teach|learn|lose|clear|reset|restore|roll|squash|rebase|publish|launch|promote|finish|continue|sort|organi[sz]e|restyle|style|resize|crop|record|paint|repair|debug)\b/;

const VALUE = /(?:[$€£]?\d[\d.,:]*(?:%|[a-z]{1,3}\b)?|\b(?:one|two|three|four|five|six|seven|eight|nine|ten|first|second|third|fourth|fifth|\w+(?:teen|teenth|ty|tieth))\b)/;

/** Where the last sentence or clause starts. A mark inside "2.1.0" or "utils.ts" ends nothing. */
function lastStart(text: string, marks: string): number {
  for (let at = text.length - 2; at >= 0; at -= 1) if (marks.includes(text[at]) && /\s/.test(text[at + 1])) return at + 1;
  return 0;
}

const COUNT = "(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty|forty|fifty|sixty|ninety|(?:[$£€]\\s?)?\\d+(?:[.,]\\d+)*(?:%|(?!s\\b)[a-z]{1,3}\\b)?)";
const WEEKDAY = "(?:(?:mon|tues|wednes|thurs|fri|satur|sun)day|today|tomorrow|tonight)";
/** What may follow the corrected value for it to be a value and not the start of a new clause. */
const ENDS = "(?=\\s*(?:[.!?,;](?:\\s|$)|$)|\\s+(?:and|but|then|for|please|by|on|in|at|to|from|per|with)\\b)";
const NUMBER_AGAIN = new RegExp(`(?<![\\w$£€]|\\d[.,])(?<old>${COUNT})(?<unit> [a-z]{2,})?, (?<mark>no,? (?:sorry|i mean|make (?:that|it))|no|sorry|i mean|i meant|actually|make that),? (?<value>${COUNT})(?:(?<same>\\k<unit>)(?<= [a-z]{2,})\\b|(?<other> [a-z]{2,})?${ENDS})`, "gi");
const DAY_AGAIN = new RegExp(`\\b${WEEKDAY}, (?:no,? (?:sorry|i mean|make (?:that|it))|sorry|i mean|i meant|make that),? (${WEEKDAY})${ENDS}`, "gi");

/**
 * "In two days, no three days", "to 40 people, sorry, 50 people": a value said again at once, like for like. Only the new
 * one is left. "Friday, no monday" can mean both days as said, so a bare "no" between days keeps every word.
 */
export function sayAgain(text: string): string {
  return text
    .replace(NUMBER_AGAIN, (all: string, ...found: unknown[]) => {
      const { old, unit, value, same, other } = found.at(-1) as Record<string, string | undefined>;
      if (old!.toLowerCase() === value!.toLowerCase()) return all;
      // "Two columns, no 3 borders" names another thing, so nothing is taken back.
      if (unit && other) return all;
      const sign = /^[$£€]/.exec(old!)?.[0];
      // "800px, actually 1200" is still in pixels. "2am, sorry, 16 jan" is a date after a time, so it stays as said.
      const size = /^\d+(%|[a-z]+)$/i.exec(old!)?.[1] ?? "";
      const bare = /^\d+$/.test(value!);
      if (size && bare && other) return all;
      const kept = `${sign && /^\d/.test(value!) ? sign : ""}${value}${bare ? size : ""}`;
      return `${kept}${same ?? other ?? unit ?? ""}`;
    })
    .replace(DAY_AGAIN, "$1");
}

/**
 * Spoken self-corrections, as in dictation. The new value takes the place of the old one: "the button green, no wait,
 * blue" is "the button blue". When what follows is a whole new ask the old one goes; when it cannot be lined up, every word stays.
 */
export function applyCorrections(text: string): string {
  const marker = /[,.;]?\s{0,3}\b(?:scratch that|(?:no,? )?scrap that|no wait|wait no|actually no|strike that|(?<=[,.;]\s{0,2})no,? actually(?! no\b))\b[,.;]?\s*(?:actually (?!no\b))?/i;
  let out = "";
  let rest = sayAgain(text);
  let corrected = 0;
  // Nobody corrects themselves this often in one message. Past that it is not speech, and is left as it is.
  for (let found = marker.exec(rest); found && corrected < 30; found = marker.exec(rest)) {
    corrected += 1;
    const before = out + rest.slice(0, found.index);
    let after = rest.slice(found.index + found[0].length);
    // "We are hiring. no wait make it thursday": the sentence before is closed, so nothing in it lines up.
    const closed = /^[.;]/.test(found[0]);
    const start = closed ? before.length : lastStart(before, ".;!?");
    const clause = before.slice(start);
    const [right] = /^(?:(?:make|change|set) (?:it|that)(?: to)? |it'?s )?((?:[^,.;!?]|[,.;!?](?=\S))*?)(?=\s+(?:of(?! (?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec))|and|but|then|for|because)\b|[,.;!?](?:\s|$)|$)/i.exec(after) ?? [""];
    const value = right.replace(/^(?:(?:make|change|set) (?:it|that)(?: to)? |it'?s )/i, "");
    const swapped = value && value.split(/\s+/).length <= (/ of /.test(value) ? 4 : 3) ? swapValue(clause, value) : undefined;
    const opens = (said: string) => said.trim().replace(/^(?:(?:just|please)\s+)+/i, "").split(/\s+/)[0].toLowerCase();
    // "Buy 20 shares, no wait, dont buy anything" takes the order back. "Delete the page, no wait, dont delete it" still needs what "it" is.
    const stopped = /^((?:please )?(?:don'?t|do not|never) (\w+)) ?(it|them|that|this|those|these)?\b/i.exec(after);
    const object = clause.trim().split(/\s+/).slice(1).join(" ").replace(/,+$/, "");
    const takenBack = stopped !== null && stopped[2].toLowerCase() === opens(clause);
    if (takenBack && stopped[3] && !/^\s*(?:on|off|up|down|out|back|in|away)\b/.test(after.slice(stopped[0].length)) && object && object.split(" ").length <= 6 && !/^(?:not|and|or)\b/.test(object)) after = `${stopped[1]} ${object}${after.slice(stopped[0].length)}`;
    const restarts =
      /scratch|strike|scrap/i.test(found[0]) ||
      takenBack ||
      /^(?:just |please )*(?:leave|keep|only)\b/i.test(after) ||
      /^(?:please )?(?:don'?t|do not|never) \w+ (?:it|them|that)\b/i.test(after) ||
      (opens(after) !== "" && opens(clause) === opens(after));
    if (swapped !== undefined) {
      out = before.slice(0, start) + swapped;
      rest = after.slice(right.length);
    } else if (restarts) {
      // The clause is said again from its start.
      out = before.slice(0, lastStart(before.replace(/[,.;]?\s*$/, ""), ".,;!?"));
      if (out && !/\s$/.test(out)) out += " ";
      rest = after;
    } else if (!clause.trim() || /^(?:please )?(?:don'?t|do not|never|stop)\b/i.test(after)) {
      // "No wait, dont deploy": the marker goes and the stop stands on its own.
      out = clause.trim() ? `${before}, ` : closed ? `${before}${found[0][0]} ` : before;
      rest = after;
    } else {
      out = `${before}${found[0].replace(/\s*$/, "")} `;
      rest = after;
    }
  }
  return out + rest;
}

const MONTH = "(?:jan(?:uary)?|feb(?:ruary)?|march|april|may|june|july|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";
/** Words that stand in for one another. A correction only takes the place of its own sort. */
const SORTS = [
  // A day and its month are one value.
  `(?:(?:\\d{1,2}(?:st|nd|rd|th)?|first|second|third|fourth|fifth|\\w+teenth|\\w+tieth) (?:of )?${MONTH}|${MONTH} \\d{1,2}(?:st|nd|rd|th)?)`,
  "(?:(?:dark|light|bright|pale|deep) )?(?:black|white|red|green|blue|yellow|orange|purple|pink|gr[ae]y|brown|teal|navy|gold|silver|beige|turquoise)",
  "(?:bigger|smaller|larger|wider|narrower|taller|shorter|longer|thicker|thinner|darker|lighter|bolder|higher|lower|faster|slower)",
  "(?:small|medium|large|huge|tiny)",
  "(?:left|right|top|bottom|center|centre|middle)",
  "(?:(?:mon|tues|wednes|thurs|fri|satur|sun)day|today|tomorrow|tonight)",
].map((words) => new RegExp(`\\b${words}\\b`, "gi"));
/** A path or a file: /v2/orders, src/api, utils.ts. */
const FILE = /(?<![\w./-])(?:[\w.-]*(?:\/[\w.-]+)+|[\w-]+\.[a-z]{1,4})(?![\w/])/gi;
/** A name in code: order_items. */
const IDENTIFIER = /\b[a-z0-9]+(?:_[a-z0-9]+)+\b/gi;

/** The clause with its last value replaced, or undefined when nothing in it is the same sort of thing. */
function swapValue(clause: string, value: string): string | undefined {
  if (/^(?:do|don'?t|not|just|add|remove|delete|put|use|fix|hide|show|no)\b/i.test(value)) return undefined;
  for (const sort of [...SORTS, FILE, IDENTIFIER]) {
    if (value.replace(/^the /i, "").replace(sort, "") !== "") continue;
    const old = [...clause.matchAll(sort)].pop();
    if (old) return clause.slice(0, old.index).replace(/^the /i.test(value) ? /\bthe $/i : /^(?!)/, "") + value + clause.slice(old.index + old[0].length);
  }
  const words = value.split(/\s+/);
  // "To anna, no wait, to maria": the same small word, said again with the right end.
  if (words.length === 2 && /^(?:in|to|at|on|by|from|for|with)$/i.test(words[0])) {
    const end = new RegExp(`\\b${words[0]} [^\\s,]+[\\s,]*$`, "i");
    return end.test(clause) ? clause.replace(end, () => value) : undefined;
  }
  // "Node 20, no wait, node 22".
  if (words.length === 2 && /^[a-z]+$/i.test(words[0]) && /^v?\d[\d.]*$/.test(words[1])) {
    const named = new RegExp(`\\b${words[0]} v?\\d[\\d.]*(?=\\b)`, "i");
    if (named.test(clause)) return clause.replace(named, () => value);
  }
  const last = words[words.length - 1].toLowerCase().replace(/s$/, "");
  const noun = VALUE.test(value) && words.length > 1 ? new RegExp(`(?:\\b(?:a|an|the) )?${VALUE.source} ${last.replace(/[^a-z0-9]/g, "")}s?\\b(?![\\s\\S]*${VALUE.source} ${last.replace(/[^a-z0-9]/g, "")})`, "i") : null;
  if (noun?.test(clause)) return clause.replace(noun, () => value);
  if (VALUE.test(value)) {
    const old = [...clause.matchAll(new RegExp(`(?:\\bthe )?${VALUE.source}`, "gi"))].pop();
    return old && (words.length <= 2 || /^\S+ (?:a|an|per|each) \w+$/.test(value)) ? clause.slice(0, old.index) + value + clause.slice(old.index + old[0].length).replace(words.length > 2 ? /^ (?:a|an|per|each) \w+/ : /^(?!)/, "") : undefined;
  }
  // "Google oauth, actually no github oauth", "slack notifications, no wait, discord ones".
  if (words.length === 2) {
    const end = /([\w-]+) ([\w-]+)[\s,]*$/.exec(clause);
    if (end && (end[2] === words[1] || words[1] === "ones")) return `${clause.slice(0, end.index)}${words[0]} ${end[2]}`;
  }
  // Any other word is the new end of "sort by price" or "call it foo", and of nothing else.
  return words.length === 1 && /\b(?:by|to|as|in|for|with|called|named|it|use|on|at|from|of) [^\s,]+[\s,]*$/i.test(clause) ? clause.replace(/[^\s,]+[\s,]*$/, () => value) : undefined;
}

function plainText(request: string): string {
  return applyCorrections(request
    .toLowerCase()
    .replace(/[‘’]/g, "'"))
    // "Dont touch the html just fix the bug" is a limit and an order.
    .replace(/\b(don'?t|do not|never|without) ([^.,;!?\n]{2,80}?) just (?=\w)/g, "$1 $2, just ")
    .replace(FILLER, " ")
    .replace(/\b(one|two|three|four|five|six|seven|eight|nine|ten|twenty|fifty) ?(percent|%)/g, (_, word: string) => `${NUMBER_WORDS[word]}%`)
    .replace(/(\d+) percent\b/g, "$1%")
    .replace(/\s+/g, " ")
    .trim();
}

const partsOf = (plain: string) =>
  plain
    .split(/(?<=[.!?])\s+|(?<!;);\s+|\s+(?:and also|also|and then|and|because|so)\s+|(?<!\b(?:any|every)(?:thing|where|one|body| \w+)|\b(?:all|nothing|none|no one))\s+but\s+|\s+but\s+(?!(?:a|an|the|my|our|for)\b)|,\s+/)
    .map((part) => part.replace(/^[,.;\s]+|[,.;\s]+$/g, ""))
    .filter(Boolean);

/** Remarks about the conversation itself, not asks: "i see you have done some work". */
const NOISE = /\block (?:the )?(?:tf |fuck )?in\b|\bwork harder\b/g;
const META = /^(?:i see|i saw|i noticed|nice|great|thanks|thank you|good job|looks good|you have done|you did)\b/;
/** A short fragment that only names a thing: "blogs", "referal things", "ads". */
const FRAGMENT_MAX = 2;

/**
 * The asks of a long request, without filler, remarks or limits, in at most
 * `max` words. Every ask keeps at least its first words, so a request with five
 * asks never comes back as one of them; short list items ("blogs, ads") are
 * kept together as one list.
 */
export function compress(request: string, max = 30): string {
  const plain = plainText(request);
  if (countWords(plain) <= max) return plain.replace(/^[,.\s]+|[,\s]+$/g, "");
  const VAGUE = /\b(maybe|at some point|probably|not right now|i don't know|or something|i guess|thinking about)\b/;
  const raw = partsOf(plain.replace(NOISE, " ")).map((part) => part.replace(LEAD_IN, "").replace(/^(the thing is|the problem is|i really want|i want|i'd like|i need)\s+/, "").trim());
  // Join runs of one- and two-word fragments into a single list item.
  const parts: string[] = [];
  let list: string[] = [];
  const flush = () => {
    if (list.length === 1 && parts.length > 0) parts[parts.length - 1] += `, ${list[0]}`;
    else if (list.length > 0) parts.push(list.join(", "));
    list = [];
  };
  for (const part of raw) {
    if (!part || /^(?:pl\w{0,3}e|pl[sz]|ok)$/.test(part) || META.test(part) || LIMIT_START.test(part) || VAGUE.test(part)) continue;
    if (countWords(part) <= FRAGMENT_MAX) list.push(part);
    else {
      flush();
      parts.push(part);
    }
  }
  flush();
  if (parts.length === 0) return words(plain).slice(0, max).join(" ");
  // A request with many asks gets a larger budget, up to 60 words; every ask keeps
  // its first six words and a list of short items is never cut.
  const budget = Math.min(45, Math.max(max, parts.length * 7));
  const total = parts.reduce((sum, part) => sum + countWords(part), 0);
  const ASK = /\b(want|need|make|more|higher|increase|fix|build|add|convert|subscribe|goal|should|faster|better|work on|list|look at|figure out|use|see|market|scale|improve|launch|research|find|write|ship|grow)\b/;
  const isList = (part: string) => part.includes(", ") && part.split(", ").every((item) => countWords(item) <= FRAGMENT_MAX);
  const trimmed = parts.map((part, index) => ({
    index,
    text: isList(part) ? part : words(part).slice(0, Math.max(6, Math.floor((countWords(part) / total) * budget))).join(" "),
    ask: isList(part) || ASK.test(part) || /\d/.test(part),
  }));
  // Asks first, then the rest in order, until the budget is spent; order is restored after.
  const picked: typeof trimmed = [];
  let used = 0;
  for (const entry of [...trimmed.filter((e) => e.ask), ...trimmed.filter((e) => !e.ask)]) {
    const size = countWords(entry.text);
    // Context that is not an ask only fills what is left of the normal budget.
    if ((used + size > (entry.ask ? budget : max)) && picked.length > 0) continue;
    picked.push(entry);
    used += size;
  }
  return picked.sort((x, y) => x.index - y.index).map((entry) => entry.text).join("; ");
}

// A speaker can name several features in one breath. In a list like
// "all this stuff about ... and ...", cutting each clause at word six
// drops the nouns. Recover short topic phrases from across the recording.
function spokenTopics(text: string): string[] {
  if (countWords(text) < 40 || !/\b(stuff|you know|i feel like|um+|uh+)\b/.test(text)) return [];
  const phrases = plainText(text)
    .replace(/\bre[ -]?(?:p )?prompt(ing)?\b/g, "re-prompt$1")
    .replace(/\bbuilt-in\/(?=[a-z])/g, "built-in ")
    .replace(/\b(?:i feel like|i feel|it seems|feel like|do you know|what it is|is all right|it should|it can|where it|all this|we want|we need|i want|should be|almost|the same|running in|different ways|good for everything|let's see|using)\b/g, ",")
    .split(/[,;!?:]|\.\s+|\s+(?:and|or|while|also|about|into|the|stuff|like|where|so)\s+/)
    .map(part => part.trim().replace(/^(?:(?:the|and|a|an|like|also|about|other|just|keeps|really|better|what|right|improve|help on|on|it|is|we|do|optimizing)\s+)+/, "")
      .replace(/\s+(?:now|it|is|where|can|to|and|or|just|a|the)[. ]*$/, "").replace(/[. ]+$/, ""))
    .filter(part => part && !/^(going|how you can do)$|\b(?:in|for|to|of|with) (?:one|two|three|a|the)$|\bexecute$/.test(part) && !LIMIT_START.test(part) && !/\b(?:never|not|without|don't|maybe|eventually|later|instead)\b/.test(part))
    .filter(part => countWords(part) <= 5 && (topicWords(part).length >= 2 || /\b\w+ing$/.test(part)));
  // What was only the way in: "i've been thinking", "my friend said".
  const topics = [...new Set(phrases)].filter(p => !/^(?:i've been thinking|my \w+ (?:said|says|told me))$/.test(p)).filter(p => !phrases.some(q => q !== p && ` ${q} `.includes(` ${p} `)));
  return topics.length >= 5 ? topics.slice(0, 10) : [];
}

export function answerPrompt(question: string): string {
  const focus = /\b(vs\.?|versus|or|compare|better|difference)\b/i.test(question)
    ? "Give the deciding tradeoff for this situation and when the choice would change."
    : /\bwhy\b/i.test(question)
      ? "Explain the cause and one way to check it."
      : /\bhow (do|can|would|should) i\b/i.test(question)
        ? "Give the shortest working example and its expected result."
        : "Use one concrete example if it clarifies the answer.";
  return `Answer directly in the first sentence. ${focus} Check units and assumptions for calculations. Verify current, uncertain or disputed claims against authoritative sources when available. State uncertainty or unavailable checks and never invent citations.`;
}

const IMAGE_ASK = /\b(?:make|create|generate|add|draw|design|need|want|get|new|replace)\b(?:\s+\S+){0,4}?\s+(images?|pictures?|illustrations?|photos?|artwork|hero (?:image|shot)|product shots?|banners?|thumbnails?|mascot|drawings?)\b/;

// Keep explicit external-action limits in their original wording. Splitting on
// "and"/"or" can turn the second prohibited action into a positive job.
const STOPS = /\b(?:do not|don['’]?t|never|must not|should not|without|only after|until|unless|before|approval|drafts? only|not yet|nothing|nobody|no one|only)\b/i;
/** A whole sentence is kept for its stop order. From its first stop on, every part must stand word for word on a line of its own before the sentence may go. */
function withoutRepeats(sentences: string[], limits: string[]): string[] {
  const plain = (line: string) => line.toLowerCase().replace(/[‘’]/g, "'").replace(/[.!]+$/, "").trim();
  const own = new Set(limits.map(plain));
  const said = (sentence: string) => plain(sentence).split(/,\s+|\s+(?=(?:and|but) )/).map((part) => part.replace(/^(?:and|but) /, ""));
  const covered = (sentence: string) => {
    // "Tidy the page, no schema or api changes": the limit at its end stands on a line of its own.
    const whole = plain(sentence);
    if ([...own].some((line) => countWords(line) > 3 && whole.endsWith(line) && !STOPS.test(whole.slice(0, -line.length)) && !/\bno\b/.test(whole.slice(0, -line.length)))) return true;
    const parts = said(sentence);
    const first = parts.findIndex((part) => STOPS.test(part));
    return first >= 0 && parts.slice(first).every((part) => own.has(part));
  };
  return [...sentences.filter((sentence) => own.has(plain(sentence)) || !covered(sentence)), ...limits];
}

const LIMITS_MAX = 8;
/** Too many limits to list: a wish ("no emojis") goes before an order to stop or to ask. */
/**
 * What the calling agent says the user ruled out, added to what the rules above found. People word this in endless ways,
 * and the agent has read the message. It can only add a limit, and only in words the user wrote.
 */
export function withRuledOut(limits: string[], said: readonly string[] | undefined, request: string): string[] {
  const bare = (text: string) => ` ${text.toLowerCase().replace(/[‘’]/g, "'").replace(/[^\p{L}\p{N}']+/gu, " ").trim()} `;
  const heard = bare(request);
  const have = bare(limits.join(" | "));
  const fresh = [...new Map((said ?? []).map((line) => [bare(line), line.trim().replace(/[.,;!]+$/, "")])).entries()]
    .filter(([plain]) => plain.trim().length > 1 && heard.includes(plain) && !have.includes(plain))
    .map(([, line]) => line);
  return fresh.length ? capLimits([...fresh.map((line) => `Ruled out by the user: ${line}`), ...limits]) : limits;
}

function capLimits(lines: string[]): string[] {
  if (lines.length <= LIMITS_MAX) return lines;
  const orders = lines.filter((line) => line.startsWith("Ruled out by the user:") || STOPS.test(line) || GATE.test(line.toLowerCase()));
  const kept = new Set([...orders, ...lines.filter((line) => !orders.includes(line))].slice(0, LIMITS_MAX));
  return lines.filter((line) => kept.has(line));
}

/** The user, their yes, or being asked: a limit that names one of these is never a description. */
const USERS_WORD = /\b(?:me|my|i|we|us|our|approv\w*|permission|sign[- ]?off|ok|okay|review|asking|checking)\b/i;

const sameLine = (line: string) => line.toLowerCase().replace(/[‘’]/g, "'").replace(/[.!\s]+$/, "");

function externalActionLimits(request: string): string[] {
  const action = /\b(?:ads?|campaigns?|send|publish|post|schedule|submit|spend|pay|buy|deploy|merge|push|delete|launch|activate|enable|email)\b/i;
  const limit = /\b(?:do not|don['’]t(?! forget\b(?!.{0,120}\b(?:ask|check|before)\b))|never(?! (?:got|asked|arriv\w*|receiv\w*|had)\b)(?<!\b(?:i|we|they|you|it|people|\w{1,20}s) never(?= get\b))|must not|should not|without|only after|until|unless|before (?:i|we) (?:approve|confirm|review)|approval required|drafts? only|not yet)\b/i;
  return request.split(/(?<=[.!?])\s+|[;\r\n]+/)
    .map((clause) => clause.trim().replace(/^(?:(?:no|wait|actually)[\s,]+)+(?=(?:do not|don['’]?t|never)\b)/i, ""))
    .filter((clause) => (action.test(clause) && limit.test(clause)) || NO_WITHOUT_YES.test(pauseBeforeBan(clause.toLowerCase())))
    // "Admins can delete orders without confirming" says how it is now. Anything the user must be asked about stays.
    .filter((clause) => limit.test(clause.replace(/\bwithout\b/gi, " ")) || USERS_WORD.test(clause) || !/^(?:the|an?|(?!(?:is|does|was|lets|always)\b)\w+s(?: can)?) /i.test(clause) || ORDER.test(clause.toLowerCase()) || /\b(?:must|should|needs? to|has to|have to)\b/i.test(clause));
}

/** "Use only red, white and blue" is one limit. What follows an "and" stays apart when it is an order or a new sentence. */
const joinLists = (plain: string): string =>
  plain.replace(/\b(use only|only (?:use|touch|change|edit)|only) ((?:[\w./-]+ ){0,4}?[\w./-]+(?:, (?!and\b)[\w./-]+)*),? and (?=([^.,;!?]*))/g, (whole, start: string, list: string, next: string) =>
    ORDER.test(next) || /^(?:it|they|we|i|you|then|also|no|not|don'?t|do not|never|keep|only|must|has|leave|this|that|there)\b/.test(next) || (start === "only" && next.split(" ").length > 2) ? whole : `${start} ${list.replace(/, /g, ";; ")} & `);

/** Stands in for a comma inside one limit, so that the comma does not end it. */
const HELD = "\uE000";
const WORD = String.raw`(?:\.?[\w'’&$/#@-]+(?:\.[\w-]+)*)`;
/** What opens a list of things that must not happen, or must be asked about first. */
const BAN = [
  String.raw`(?<=^|[.!?;:,]\s*|\b(?:and|but|with|also|so|then|please|important|rules?) )no (?!one\b)(?:(?:other |more |further )?(?:changes?|edits?|updates?|tweaks?|jokes?|mentions?) (?:to|of|in|on|about) )?`,
  String.raw`\b(?:do not|don['’]?t|never)(?: (?:ever|you|even|please))? (?!forget\b|worry\b|know\b|think\b|have\b|like\b|care\b|want\b|need\b|work\b|show up\b)(?:touch|change|edit|mention|translate|add|use|send|delete|remove|move|rename|include|email|modify|alter|update|post|share|install|buy|call|text|contact|discount|merge|deploy|push|trade|transfer|publish|make|write|show|charge|run|put|give|tell|spend|ship|commit|book|order|invite|cancel|close|refund|import|export|log|store|print|reply|schedule|submit|pay) (?:to |up )?`,
  String.raw`\b(?:do not|don['’]?t|never) (?=\w+, \w+(?:, \w+)*,? or )`,
  String.raw`\bwithout (?:touching|changing|editing|mentioning|using|adding|deleting|removing|breaking|moving|renaming|storing|sending|sharing) `,
  String.raw`\b(?:ask|check with|show|tell|message) me (?:first )?before (?:(?:you|changing|touching|editing|deleting|sending|any|making|doing) )?`,
  String.raw`\b(?:stop|pause|freeze) all `,
  String.raw`\b(?:nothing|nobody|no one) (?=(?:goes|gets|is|ships|leaves)\b)`,
  String.raw`\bi (?:do not|don['’]?t) want (?:you to (?:touch|change|edit|send|delete|use) )?`,
].join("|");
const BAN_LIST = new RegExp(`(${BAN})(${WORD}(?: ${WORD}){0,4}?(?:, (?!and |or |nor |no |not |but )${WORD}(?: ${WORD}){0,3}?)*)(,?) (or|nor|and) (?=(${WORD}(?: ${WORD}){0,2}))`, "gi");
/** An item that is wanted, counted or a sentence of its own, so it is not on the list of bans. */
const NOT_BANNED = /^(?:an?|one|two|three|four|five|six|some|\d[\w.]*|it|they|we|i|you|he|she|then|also|don['’]?t|do|never|no|not|keep|only|just|please|this|that|there|either|ask|check|at|if|when|because|so|maybe|instead)\b|\b(?:on|off|at least|please|instead)$/i;
/** "Actually icons are fine" takes icons off the list before it. */
const ALLOWED = /[.,;!]\s+(?:(?:actually|wait|but)[ ,]+)*(?:the )?([\w-]{3,}) (?:is|are) (?:fine|ok|okay|allowed)\b/i;

/** "No pricing, billing or offer changes without my yes" bans every item on the list, so the commas in it do not end the limit. */
function joinBans(plain: string): string {
  return plain
    // "No dairy, or gluten": the last one said after a pause.
    .replace(new RegExp(`(?<=^|[.!?;:,]\\s*)(no (?!one\\b|not\\b)[\\w-]+), or ([\\w-]+)(?=\\s*(?:[.,;!?]|$))`, "gi"), (whole, ban: string, item: string) => (NOT_BANNED.test(item) || ORDER.test(item) ? whole : `${ban} or ${item}`))
    .replace(BAN_LIST, (whole, ban: string, list: string, pause: string, link: string, next: string, at: number) => {
      const items = list.split(", ");
      if (!pause && items.length < 2) return whole;
      const verbs = /^(?:do|don|never|ask|check|show|tell|message)/i.test(ban);
      // "Dont touch the header, fix the footer and ship it": a job after the ban ends the list. "Never trade, transfer or withdraw" is one.
      const job = (item: string) => NOT_BANNED.test(item) || (!/^\S+[./_]\w/.test(item) && ORDER.test(item.toLowerCase()) && (item.includes(" ") || link === "and" || !verbs));
      if (items.slice(1).some(job) || (link === "and" ? job(next) || /^no/i.test(ban) : NOT_BANNED.test(next) || (ORDER.test(next.toLowerCase()) && !verbs && !/^(?:stop|pause|freeze|nothing|nobody|no one)/i.test(ban)))) return whole;
      const allowed = ALLOWED.exec(plain.slice(at))?.[1].toLowerCase().replace(/s$/, "");
      const kept = allowed ? items.filter((item) => item.toLowerCase().replace(/s$/, "") !== allowed) : items;
      if (!kept.length) return whole;
      return `${ban}${kept.join(`${HELD} `)} ${link} `;
    });
}
/** Dictated without a comma: "tidy my drive no deleting or sharing without asking me". */
const pauseBeforeBan = (plain: string): string =>
  plain.replace(/(?<![.,;:!?])(?<!\b(?:is|are|was|were|has|have|had|got|there|theres|there's|with|and|but|or|so|also|please|then|say|says|said|if|of|a|the|its|it's|by|in|at|to|for|makes?|see|sees|shows?|gets?|i|we|you|they|he|she|it)) no (?=(?!one\b|longer\b|matter\b|more\b)[^.,;!?]{0,160}\b(?:without|until|unless) (?:my|i|we|me|asking|checking)\b)/g, ", no ");
/** "No emails to customers until I say so": nothing on it may happen before the yes, whatever the action is called. */
const NO_WITHOUT_YES = /(?:^|[,:]\s+|\b(?:and|but|with|also|so|then|please|important) )no (?!one\b|matter\b|problem\b|way\b)[^.!?]{0,240}\b(?:without|until|unless)\b[^.!?]{0,240}\b(?:me|my|i|we|our|(?<!\b(?:manager|manager['’]s|parental|parent|staff|admin|doctor|management|supervisor) )approv\w*|permission|sign[- ]?off|asking|(?:owner|boss|client|team)(?:['’]?s)? (?:yes|ok|okay|say[- ]so|approv\w*|says|agrees|confirms))\b/i;

/** The user wanting something done, whatever the verb: "bump node", "how do i rename this", "can we swap it". "Admins can delete orders" is how it is now. */
function asksFor(part: string): boolean {
  if (/^(?:so |ok |hey |please )*(?:(?:can|could|should) (?:we|i|you)|how (?:do|can|could|should|would) (?:i|we|you)|(?:i|we)(?: want|'d like| would like| need| have|'m trying|'re trying)(?: to)?|let'?s|help me|is there (?:a|any) way to)\b/.test(part)) return true;
  const [first = "", second = ""] = part.split(" ");
  return !/^(?:the|an?|my|our|your|this|that|these|those|it|its|he|she|they|you|i|we|there|why|what|who|when|where|which|how|is|are|does|do|did|can|could|if|because|since|some|all|every|no|not)$|(?<!s)s$/.test(first) && !/^(?:can|could|will|would|is|are|was|were|should|may|never|always|gets?|does)$|^(?:load|save|work|fail|close|run|submit|open|start|crash|send|return|exit|finish|pass|log|go|render|update|delete)e?s$/.test(second);
}

/** "Make a page without a form" says how to make it. "A filter for tasks without a date" says which tasks. */
function splitWithout(part: string): string[] {
  const at = / without (?!a (?:doubt|problem|word)\b)\w/.exec(part);
  if (!at) return [part];
  const before = part.slice(0, at.index);
  const doing = /^ without \w+ing\b/.test(part.slice(at.index));
  const making = /^(?:(?:please|just|also|then|can you|could you) )*(?:make|build|create|design|write|cook|bake|give|plan|move|upgrade|migrate|deploy|refresh|clean)\b/.test(before) || /^ without (?:any )?(?:downtime|data loss|breaking|javascript|js)\b/.test(part.slice(at.index));
  return doing || (making && !/\b(?:for|that|which|who|when|where|if|rule|test|must|should|cannot|rejects?|blocks?)\b/.test(before)) ? [before, part.slice(at.index + 1)] : [part];
}

/** The user wants to be asked, or the work held, before something happens. Kept in their words, wherever it stands in the message. */
const GATE = /^(?:(?:but|and|please|pls|so|also) )*((?:dont forget to |don't forget to )?(?:ask|check with|show|tell|call|message) me (?:first|before)\b.*|(?:ask|check) (?:first|before)\b.*|(?:get|wait for|wait until you have) my (?:ok|okay|approval|go[- ]ahead|sign[- ]?off|yes|confirmation)\b.*|hold (?:off|the|it|this|that)\b.* until (?:i|we)\b.*|(?:nothing|nobody|no one) (?:goes|gets|is|ships|leaves)\b.* (?:until|without|unless)\b.*|(?:stop|pause|freeze) all\b.* until (?:i|we)\b.*|i (?:do not|don'?t) want\b.* (?:without|until|unless) (?:my|i|we|me|asking|checking)\b.*|under no circumstances\b.*|read[- ]only\b.*)$/;
const RISKY = /^(?:please )?(?:send|publish|post|delete|remove|drop|wipe|clear|deploy|merge|push|ship|buy|book|order|pay|spend|email|text|call|message|launch|cancel|refund|submit|schedule|share|overwrite|replace|reset)\b/;
const gatesOf = (plain: string): string[] =>
  plain
    .split(/[.,;!?\n]+\s*|\s+(?=(?:but|and) (?:please )?(?:ask|check|show|tell|call|message|wait|hold|get my|read[- ]only)\b)/)
    .flatMap((part) => GATE.exec(part.trim())?.[1] ?? [])
    // "Ask me before you drop a table and then move the reports": moving them needs no yes. A risky step after it stays under the yes.
    .map((gate) => gate.replace(/\s+and (?:then|also) (\w.*)$/, (tail, next: string) => ((ORDER.test(next) || asksFor(next)) && !RISKY.test(next) ? "" : tail)));

/** One thing, or a list of them, as said: "auth, billing and migrations". */
const THING = String.raw`${WORD}(?: ${WORD}){0,3}?`;
const NEXT = String.raw`(?!(?:and|or|no|not|but|then|also|just|only|please|don'?t|do not|never)\b)`;
const THINGS = String.raw`(?:${THING}(?:, ${NEXT}${THING})*,? (?:and|or) ${THING}|${WORD}(?:, ${NEXT}${WORD})+|${THING})`;
const ACTS = "add|build|change|check|clean|create|do|fix|focus|improve|just|make|move|only|redo|refactor|rewrite|speed|test|tidy|update|work|write";
/** Ways to rule a part out that hold no "don't": the words said for it, and what follows ends the sentence or starts the job. */
const HANDS_OFF = [
  new RegExp(String.raw`(?<=^|[.!?;\n]\s*|,\s*(?:but |and )?|\b(?:but|and|while|since|because) )(${THINGS} (?:is|are|stays?|remains?) (?:strictly |completely |totally )?(?:off[- ]limits|out of bounds|out of scope|as (?:it )?is|untouched))(?=\s*(?:[.,;!?\n]|$|\b(?:so|and|but|while|for now|please)\b))`, "gi"),
  new RegExp(String.raw`(?<=^|[.!?;,\n]\s*|\b(?:but|and|please|just|also) )(leave ${THINGS} (?:alone|untouched|unchanged|as (?:it is|is|they are|they were)))(?=\s*(?:[.,;!?\n]|$|\b(?:and|but|while|for now|please|when)\b))`, "gi"),
  new RegExp(String.raw`(?<=^|[.!?;,\n]\s*|\b(?:but|and|please) )((?:keep (?:your |ur )?)?hands off ${THINGS}|(?:stay|steer|keep) (?:away from|out of|clear of) ${THINGS})(?=\s*(?:[.,;!?\n]|$|\b(?:while|for now|please|when)\b|and (?:${ACTS})\b))`, "gi"),
  new RegExp(String.raw`(?<=^|[.!?;,\n]\s*|\b(?:but|and|please) )(nothing (?:on|about|in|to do with|related to|to|with|involving|containing) ${THINGS}(?: (?:without|until|unless) [^.,;!?\n]+)?)(?=\s*(?:[.,;!?\n]|$|\b(?:because|since)\b))`, "gi"),
];
function handsOff(text: string): string[] {
  // "Write a page on leaving kids home alone" and "there is nothing on the dashboard" rule nothing out.
  return HANDS_OFF.flatMap((find) => [...text.matchAll(find)].map((match) => match[1].trim()))
    // "Fix the login bug, tidy the nav and billing is off limits", "stay away from payments and speed up search": the orders around it are jobs.
    .map((line) => {
      const parts = line.split(/(,? and |, )/);
      while (parts.length > 2 && (ORDER.test(parts[0].toLowerCase()) || asksFor(parts[0].toLowerCase())) && parts[0].includes(" ") && !/^(?:leave|keep|stay|steer|hands|nothing)\b/i.test(parts[0])) parts.splice(0, 2);
      if (/^(?:keep|stay|steer|hands|nothing)\b/i.test(line)) while (parts.length > 2 && parts.at(-1)!.includes(" ") && ORDER.test(parts.at(-1)!.toLowerCase())) parts.splice(-2, 2);
      return parts.join("");
    })
    .filter((line) => countWords(line) <= 24 && !/^(?:it|this|that|they|he|she|which|what|there|everyone|nobody) (?:is|are)\b|^leave (?:me|us|him|her|it) alone\b/i.test(line));
}

/** Other ways to say "let this be". The sentence that holds one is kept whole, because the thing and the ruling can be far apart: "the workflow is someone else's, so steer clear of it". */
const LET_BE = new RegExp([
  String.raw`\b(?:must|should|has to|have to|needs? to|ha(?:s|ve) got to|(?:is|are) to) (?:all )?(?:remain|stay|be left|be kept|be preserved|survive)\b(?! (?:visible|open|fixed|sticky|on top|logged|signed|connected|active|in sync)\b)`,
  String.raw`\b(?:is|are) not to be (?:touched|moved|changed|edited|used|removed|mentioned|included)\b`,
  String.raw`\b(?:is|are|both|all) (?:\w+ )?(?:off the table|not up for (?:discussion|grabs|debate)|a no[- ]go(?: \w+)?|no[- ]go|sacred|frozen,? (?:so|leave|do)|out of bounds|not part of this|staying(?: put| as| where)?|forbidden|not on offer|fine (?:the way|as)|perfect (?:the way|as))\b`,
  String.raw`(?<!\bso (?:that )?(?:the |it )?(?:\w+ )?)\bstays? (?:put|exactly|where (?:it|they)|the way)\b`,
  String.raw`\b(?:leave|let) (?:it|them|that|those|this) (?:be|alone|out|as)\b|\bleave (?:that|this|the) (?:one|bit|part) (?:out|alone|be)\b|\bkeep (?:it|that|them|this|those) out of (?:it|this|there)\b`,
  String.raw`\b(?:steer clear|stay well (?:away|clear)|refrain from|resist the urge|(?:keep|get) your (?:hands|paws|fingers) off|hands[- ]off$)\b`,
  String.raw`\bavoid (?:any mention|mentioning|touching|changing|editing|using|the)\b`,
  String.raw`\bis(?:n't| not) going anywhere\b`,
  String.raw`(?:^|\b(?:and|but|you can|please|(?<!\b(?:don'?t|not|never) )just|then) )(?:omit|ignore|skip|leave (?:out|off)|pass over|forget about|preserve|steer away from|stop short of) (?!(?:ahead|to|this message|that|those)\b)\w`,
  String.raw`\bno need to (?:touch|change|cover|include|update|add|redo|edit|translate|test)\b`,
  String.raw`\b(?:is|are|'s|'re) (?:excluded|non[- ]negotiable|out of scope|a topic to avoid|to be kept (?:clear|as)|private so)\b`,
  String.raw`\bcan(?:'t|not) (?:move|be (?:moved|changed|touched))\b|\bstays? (?:how|on (?:its|the) current)\b|\bstaying the way\b`,
  String.raw`\b(?:keeps?|keeping) (?:its|their|those|these|them|it|the [\w ]{2,30}?) (?:current|existing|unchanged|the same|as is|as they are|as it is|intact|in \p{Lu}\w+)\b`,
  String.raw`(?<!in case )\b(?:(?:so|that) (?:it |that )?gets?|can be|should be) left (?:out|off|as is)\b|\b(?:let|leave) (?:the|my|our) [\w ]{2,30} (?:be|stand)\b|\blet it stand\b|\bgive (?:the|my) [\w ]{2,30} a miss\b`,
  String.raw`\bshould (?:look|work|read|behave|stay) exactly as\b`,
  String.raw`\b(?:i'd|i would) rather [^.]{2,60} (?:wasn't|weren't|didn't|not)\b|\b(?:but|also) refrains? from\b|\bthat refrains? from\b`,
  String.raw`\b(?:is|are) (?:final|locked|frozen|untouchable|hands off)(?=\s*(?:$|[,(]))|\bignore (?:it|them|that) completely\b|= hands off\b|\bthat one (?:lives|stays)\b`,
  String.raw`^(?:the|my|our) (?:\w+ ){1,4}stays?(?=$|,)|\b(?:is|are) (?:perfect|fine|good|done), (?:so )?(?:let|leave)\b`,
  String.raw`\bhold off (?:on|with) (?!(?:that|this|it) (?:until|till)\b)\w`,
  String.raw`\bleave (?:the|my|our|his|her|their|any|all|both) [\w'’ -]{2,50}? (?:out|off|blank|in place|(?:where|how|the way|as) (?:it|they|i|we)\b)|\bleave (?:it|them|that|those|these|this) (?:off|blank|in place|(?:where|how|the way) (?:it|they|i|we)\b)|\bleave (?:that|this|the) (?:bit|part|section|one) (?:as|how|the way)\b`,
  String.raw`(?:^|\b(?:but|and|please|also)\s|,\s)avoid \w+ing\b`,
  String.raw`\bexempt (?:the|my|our)\b|\bbut (?:the|my|our) [\w ]{2,30} stays? the same$|^[\p{L} ]{3,40} stay in \p{Lu}\w+$`,
  String.raw`\bleave (?:the|my|our|all|any) [\w ]{2,40} in \p{L}+$`,
  String.raw`\b(?:is|are)(?:n't|n’t| not) (?:a )?part of (?:this|it|the (?:job|task|change|work))\b|\b(?:is|are)(?:n't|n’t| not) (?:included|in scope), (?:just|only)\b`,
  String.raw`\b(?:i'd|i’d|i would) rather you (?:stayed|left|kept|skipped|avoided)\b`,
  String.raw`\bcan (?:stay|remain) (?:as|in|on|where|how|the way|put)\b|\bbut [^,.]{2,40} stays? in$`,
].join("|"), "iu");
/** "Bump everything except react and react-dom": what is left out of an order. */
const SPARED = /\b(?:(except(?: for)?|exception:|apart from|other than(?= (?:the|my|our|those)\b)|excluding|skipping|(?<=\b(?:everything|everyone|everywhere|anything|anyone|all|any|every) (?:\w+ )?)other than|anything but(?= (?:a|an|the|my|our)\b)|(?<=\b(?:everywhere|everything|all|files|pages|ones), )minus|(?<=\w\w,? )minus(?= (?:the|my|our)\b)|anywhere but|(?<=\b(?:any|every) \w+ |\b(?:everything|everywhere|everyone|anyone|all) )but(?= (?:a|an|the|my|our|for)\b)|bar(?= the\b)|but not|skip(?= (?:the|my|our|any|anything)\b)) (?!\/)((?:[^.;!?\n]|\.(?=\w)){2,120})|(leave [^.,;!?\n]{2,60} (?:alone|untouched|as is)\b))/i;
/** "React, next and typescript, that one has to stay on 18": the list, not the remark after it. */
function listOnly(said: string): string {
  const items = said.split(/, /);
  let end = 1;
  for (let at = 1; at < items.length; at += 1) {
    if (countWords(items[at]) > 5 || ORDER.test(items[at].toLowerCase()) || /^(?:that|it|they|this|and then|then|please|no|don'?t|never|we|i|still|so|\w+ can)\b/i.test(items[at])) break;
    if (/\b(?:and|or) /.test(items[at]) || at === items.length - 1) end = at + 1;
  }
  return items.slice(0, end).join(", ").replace(/ (?:since|because|as (?:we|they|it)|which|and (?:also\b|it\b)|and (?:then )?(?=(?:send|make|add|fix|tell|run|push|deploy)\b)).*$/i, "");
}
const ASKS_OR_TELLS = /\?$|\b(?:when|whenever|(?<!even )if|after|every time) (?:i|you|users?|someone|people|a|the)\b|\b(?:keeps?|kept|even though|bug|error|why|supposed to|said|says|told|asked|(?:write|tell|read|make up)\b.{0,30} (?:story|poem)|about a|about the time|used to)\b/i;
function letBe(text: string): string[] {
  const out: string[] = [];
  for (const raw of text.split(/(?<=[.!?;])(?<!\b(?:Dr|Mr|Mrs|Ms|St|vs|etc|e\.g|i\.e)\.)\s+|\n+/)) {
    const sentence = raw.trim().replace(/[.!;]+$/, "");
    if (!sentence || countWords(sentence) > 40 || ASKS_OR_TELLS.test(sentence)) continue;
    const spared = SPARED.exec(sentence);
    const lower = sentence.toLowerCase();
    // "Nobody except the owner can change the plan" says who may, and "accepts qi but not za" what happens.
    const told = spared?.[1] === "but" && /\b(?:has|have|is|are|was|were|can|should|does|do)\b/i.test(spared[2]);
    if (spared && !told && !/\b(?:nobody|no one|none|nothing|accepts?|works?|loads?|shows?|happens?|looks?|can see|sees|says|fails?|breaks?|rejects?|returns?|pick|choose|select)\b|^(?:every|any)(?:one|body)\b/i.test(sentence.slice(0, spared.index)) && (ORDER.test(lower) || asksFor(lower) || /^(?:exception:|you can)/.test(lower))) out.push(spared[3] ?? `${spared[1].replace(/^but$/i, "except").replace(/^but /i, "").replace(/:$/, "")} ${/^skip/i.test(spared[1]) ? spared[2].split(",")[0].replace(/ and (?=\w+ (?:to|the|it|my)\b).*$/, "") : listOnly(spared[2])}`);
    const intact = /\bwithout (?:touching|changing|editing|breaking|mentioning) ([^.;!?\n]{2,120})/i.exec(sentence);
    if (intact && /, /.test(intact[1]) && !/\b(?:my|i|we|asking|checking)\b.{0,20}(?:yes|ok|approv|me)\b/i.test(sentence)) {
      const said = intact[0].slice(0, intact[0].length - intact[1].length) + listOnly(intact[1]);
      out.push(said);
      continue;
    }
    if (!LET_BE.test(sentence) || /\bif (?:it|its|it's|they|not|that)\b.*\bleave (?:it|them)\b/i.test(sentence)) continue;
    // An order in front of it is a job, not a part of the limit.
    const parts = sentence.split(/,\s+(?!(?:so|that|it|they|this|treat|let|leave it|leave them|both|all)\b)|\s+(?=but )/);
    while (parts.length > 1 && (ORDER.test(parts[0].toLowerCase()) || asksFor(parts[0].toLowerCase())) && !LET_BE.test(parts[0])) parts.shift();
    // "Hold off on the migration, add the index first": so is an order after it.
    const after = parts.findIndex((part, at) => at > 0 && LET_BE.test(parts[at - 1]) && !LET_BE.test(part) && !/^(?:keep|leave|let|and leave|and keep|no|just leave)\b/i.test(part) && ORDER.test(part.toLowerCase()));
    if (after > 0) parts.splice(after);
    const line = parts.join(", ").replace(/^(?:(?:but|and|while|also|actually|oh|so|um|uh) )+/i, "").trim();
    // "Refrain from editing the generated files and regenerate the client": the second half is a job.
    const [kept, ...rest] = line.split(/ and (?=\w)/);
    const jobs = rest.findIndex((part) => (ORDER.test(part.toLowerCase()) || /^re\w+ the\b/i.test(part)) && !LET_BE.test(part));
    const before = !LET_BE.test(kept) && ORDER.test(kept.toLowerCase()) && rest.length > 0 && LET_BE.test(rest.join(" and "));
    const limit = before ? rest.join(" and ") : jobs >= 0 && LET_BE.test(kept) ? [kept, ...rest.slice(0, jobs)].join(" and ") : line;
    if (countWords(limit) >= 3 || /^leave/i.test(limit)) out.push(limit);
  }
  return out.map((line) => words(line).slice(0, 30).join(" "));
}

export function constraintsOf(text: string, modes: Mode[], project: string, kind: MissionKind): string[] {
  const plain = joinBans(pauseBeforeBan(plainText(text)));
  const lacking = lacksOnly(plain.trim().replace(/[.!]+$/, ""));
  const report = !ORDER.test(plain) && !(/^no /.test(plain) && plain.split(/[.!?]+\s+/).slice(1).some((line) => (ORDER.test(line) || asksFor(line)) && countWords(line) > 3)) && (kind === "bugfix" || STATES.test(plain));
  // "The page shows an error. Only on staging please." The last sentence stands apart from the report, so it is an order.
  const apart = new Set(plain.split(/[.!?]+\s+/).slice(1).map((line) => line.replace(/[.!?\s]+$/, "")));
  // "Add tom, no tim, its tim baker" puts tim in the place of tom.
  const mistaken = new Set([...plain.matchAll(/\bno ([\w-]*[^\Ws]),? (?:its|it's|hes|he's|shes|she's|he|she|theyre|they're)\b/g)].map((match) => `no ${match[1]}`));
  const out = partsOf(joinLists(plain).replace(/\b(\w+) and (\w+) only\b/g, "$1 & $2 only").replace(/\bkeep it (\w+) and (\w+)(?=\s*(?:[.,;!?]|$))/g, (whole, one: string, two: string) => (ORDER.test(two) ? whole : `keep it ${one} & ${two}`)).replace(/\bkeep it (short|simple|brief)\s*:.*$/, "keep it $1"))
    .map((part) => part.replace(/^(?:(?:and|but|so|also) )+/, ""))
    .flatMap((part) => part.split(/\s+(?=(?:not) (?:prod|production|main|staging|black|white)\b)/))
    .map((part) => part.replace(/^(?:make|keep) it (?=(?:max(?:imum)? )?\d)/, ""))
    // "Rewrite it without changing the api" limits an order. "Dont push without asking me" is one limit, and "the page loads without css" is none.
    .flatMap((part) => (LIMIT_START.test(part) ? [part] : ORDER.test(part) ? splitWithout(part) : asksFor(part) || /\b(?:make|let|get|keep|have) (?:it|them|this|that|these|those)\b.{1,60} without \w+ing\b/.test(part) ? part.split(/\s+(?=without \w+ing\b)/) : [part]))
    // "Rewrite it in french only" is the order itself.
    .filter((part) => LIMIT_START.test(part) && !SYMPTOM.test(part) && !NO_HAPPENS.test(part) && !(lacking && /^no /.test(part)) && !(/ only$/.test(part) && !/^use /.test(part) && ORDER.test(part)) && !(report && REPORTED.test(part) && !apart.has(part)) && !mistaken.has(part) && !swapsSort(part, plain))
    .map((part) => part.replace(/^(please )?i (don'?t|do not) want (you )?to /, "don't ").replace(/\)$/, "").replace(/\s+(?:(?<!\b(?:until|unless|before|after|things?|stuff|ones?|what) )(?:i|we)|it took|(?<!^(?:please |pls )?(?:don'?t|do not|never|no) .*)(?:which|that)|while you|(?<!\b(?:don'?t|do not|never)(?: just)? )(?:just|tell me))\s.*$/, "").replace(/(?<!\b(?:my|your|our|the|an|say|says|give)) +(go|yeah|ok|okay)$/, ""))
    .filter((part) => countWords(part) >= 2)
    .map((part) => words(part.replace(/ & /g, " and ").replace(/;;/g, ",")).slice(0, part.includes(HELD) || /^no /.test(part) ? 24 : 14).join(" "));
  for (const gate of gatesOf(plain).reverse()) {
    const line = words(gate).slice(0, 24).join(" ");
    if (!out.some((other) => other.includes(line))) out.unshift(line);
  }
  for (const line of [...handsOff(plainText(text)), ...letBe(text)]) {
    const plainLine = line.toLowerCase();
    // A part of the same words is not said twice.
    for (let at = out.length - 1; at >= 0; at -= 1) if (plainLine.includes(out[at].toLowerCase())) out.splice(at, 1);
    if (!out.some((other) => other.toLowerCase().includes(plainLine))) out.unshift(line);
  }
  if (modes.includes("lock_in") && project !== "global") out.unshift(`Only ${project} until what is open there is finished`);
  if (modes.includes("quick")) out.push("Time-boxed: smallest change that meets the bar");
  // Pictures come from an image tool, never drawn by hand in SVG, canvas or CSS. Logos and icons are vector work and stay exempt.
  if (IMAGE_ASK.test(plain)) out.unshift("Images only from an image-generation or stock tool, never hand-drawn as SVG, canvas or CSS art; if none is connected, say so and find one");
  return capLimits([...new Set(out.map((line) => line.replaceAll(HELD, ",")).map((line) => line.charAt(0).toUpperCase() + line.slice(1)))]);
}

export interface Contract {
  design_task?: "research" | "proposals";
  real_goal: string;
  project: string;
  kind: MissionKind;
  modes: Mode[];
  /** Empty when no number or check fits the request: start then leaves it out. */
  success_metric: string;
  constraints: string[];
  only_user_can: string[];
  assumptions: string[];
  /** The request as written, kept when the contract had to shorten it. */
  original?: string;
  /** Several asks in one message, as a job list. */
  jobs?: string[];
  /** A long message read sentence by sentence: its asks, scope notes, definitions and how to work. */
  dictated?: Dictation;
  /** A long message with one or two asks, read the same way: the asks whole and what else was said. */
  spoken?: Dictation;
  /** Standing instructions said inside the request; start saves them as rules. */
  rules?: string[];
  /** The user saying the last result was wrong; start keeps it as a lesson. */
  feedback?: string[];
  /** Plans said with a day, kept as facts: "Decided: Move launch to saturday (2026-12-19)". */
  decisions?: string[];
  /**
   * Product, site or app names in the request, each with what a saved fact says it
   * is, or, when nothing is saved, an order to look it up before describing it.
   */
  names?: { name: string; known?: string; check?: string }[];
  /** The topic the user is new to; the answer is one way, step by step. */
  new_to?: string;
  /** The topic the user says they know well; the answer skips the basics. */
  expert_at?: string;
  /** A spending limit the user stated ("my budget is $50 a day"); saved and applied to long jobs. */
  budget?: string;
  /** Ideas and notes to keep ("idea: ..."); start saves them as facts. */
  notes?: string[];
  /** The user is fed up with earlier answers: shouting, swearing or "i said". */
  frustrated?: string;
  /** The request named Tact as the tool ("use Tact MCP to build X"): real_goal is the job itself, and the brief states that, not the sentence around it. */
  via_tact?: boolean;
  /** How sure intake is of its reading: high with nothing assumed, low when it had to guess the job or the project. */
  sure: "high" | "medium" | "low";
  /** The request carried no job of its own ("work", "continue"): run the project's opportunity list. */
  continues?: { goal: string; kind: string };
  /** Page work: optimize runs on audit_page; anything else on the project's key number. */
  page: boolean;
}

export interface IntakeContext {
  project?: string;
  kind?: MissionKind;
  memories: Memory[];
  runs: RunLike[];
  now: Date;
}

/**
 * Voice typing hears "Tact" as "tac", "tack", "tagged" or "tax": read those as Tact
 * where they stand for it (at the start, or before "mcp"), and say so once.
 */
const VOICE: { heard: RegExp; as: string }[] = [
  { heard: /\b(?:tagged|tac|tack|tak|tax|tacked|tact's)\s*(?:m\.?\s?c\.?\s?p|mcp|empty|n c p)\b/g, as: "tact mcp" },
  // "tack" and "tagged" are words too: only with the comma of an address ("tack, fix this").
  { heard: /^(?:(?:hey|ok|okay|yo)\s+)?(?:tac\b(?=[,:]?\s)|(?:tack|tak|tagged)\b(?=[,:]\s))/, as: "tact" },
  { heard: /\b(?:use|ask|with|in|run|open|tell)\s+(?:tac|tack)\b/g, as: "$USE tact" },
  // "tagged" is what voice typing writes most, and a real word: "use tagged to fix this", never "photos with tagged people".
  { heard: /\b(?:use|using|ask|with|run|open|tell|call|let|improve|about)\s+tagged(?=\s*(?:[.,!?;:]|$)|\s+(?:to|and|for|on|first|again|now|please|with|about|what|if|how|do|is|handle)\b)/g, as: "$USE tact" },
  { heard: /^(?:(?:hey|ok|okay|yo)\s+)?tagged(?=\s+(?:can|could|please|check in|improve|fix|build|make|write|find|help|do|is (?:mid|not working|broken|down|shit|bad|ass|trash)|does(?: not|n't) work)\b)/, as: "tact" },
  // "Task is mid": a complaint about Tact that voice typing heard as "task".
  { heard: /^task(?= is (?:just |still |so |really )?(?:mid|shit|buns|trash|garbage|bad|ass|broken|not (?:good|working|it))\b)/, as: "tact" },
];

export function fixVoice(text: string): { text: string; fixed: boolean } {
  let out = text;
  for (const { heard, as } of VOICE) {
    out = out.replace(heard, (match) => (as.startsWith("$USE") ? `${match.split(/\s+/)[0]} tact` : as));
  }
  return { text: out, fixed: out !== text };
}

/** "Do it again", "same again": the last job, run once more. */
/** A one-word go-ahead or git verb: it continues the conversation, so it is read from the last job, never asked about. */
export const SHORT_REPLY = /^(?:(?:ok(?:ay)?|yes|yeah|yep|sure|tact|now|please|and|so|then)[\s,.!]*)*(yes|yeah|yep|yup|ok(?:ay)?|sure|do it|go ahead|approved?|sounds good|push(?: it)?|ship it|deploy(?: it)?|merge(?: it)?|commit(?: it)?)[\s.!]*$/;

const SHORT_WORDS = ["push", "yes", "yeah", "sure", "okay", "ship", "deploy", "merge", "commit", "approve", "approved"];

/** One typed word with its letters swapped or one letter off ("puhs", "psuh", "yse") read as the word meant. */
function fixShortTypo(text: string): string {
  const word = text.trim().replace(/[.!]+$/, "");
  if (!/^[a-z]{3,8}$/.test(word) || SHORT_REPLY.test(word)) return text;
  const sorted = (w: string) => [...w].sort().join("");
  const oneOff = (a: string, b: string) => {
    if (Math.abs(a.length - b.length) > 1 || a.length < 4) return false;
    let i = 0;
    while (i < a.length && a[i] === b[i]) i++;
    return a.slice(i + 1) === b.slice(i + 1) || a.slice(i + 1) === b.slice(i) || a.slice(i) === b.slice(i + 1);
  };
  return SHORT_WORDS.find((known) => sorted(known) === sorted(word) || oneOff(word, known)) ?? text;
}

/** The go-ahead or git word a short reply means, typos included, or null. */
export function shortReplyOf(text: string): string | null {
  const match = SHORT_REPLY.exec(fixShortTypo(text.trim().toLowerCase()));
  return match ? match[1] : null;
}

const AGAIN = /^(?:(?:ok(?:ay)?|now|please|tact|just|and)\s+)*(?:do (?:it|that|this|the last one) again|again|same again|one more time|repeat (?:it|that|the last one|the last job))(?:\s+(?:please|now|tact))*$/;

/** How people lead into an ask without starting on the verb: "we're going to move…", "let's fix…", "to improve…". */
const LEAD_IN = /^(?:(?:please|also|then|and|so|now|ok(?:ay)?|yes|yeah|yep|sure|to|let'?s try again|try again|we(?:'re| are) (?:going to|gonna)|we(?:'re)? gonna|we need to|we should|let'?s|i (?:want|need) (?:you )?to|you need to|can you|could you|go)[,\s]+)+/i;

const ACTION = /^(?:please\s+|also\s+|then\s+|and\s+)*(fix|add|make|build|write|update|remove|delete|deploy|ship|change|create|set up|setup|test|check|move|rename|improve|launch|send|email|post|draft|research|find|clean up|refactor|optimi[sz]e|design|redesign|connect|install|migrate|document|review|audit|schedule|submit|publish|book)\b/i;

/** A message cut into its asks, each without its lead-in ("we're going to", "yes", "let's") or a nod to Tact itself. */
function pieces(request: string): string[] {
  return testsFirst(request)
    .split(/(?<=[.!?;])\s+|(?:\s+(?:and also|also|and then|then)\s+|,\s+(?:and\s+)?)(?=(?:fix|add|make|build|write|update|remove|deploy|ship|change|create|test|check|improve|launch|send|post|draft|research|refactor|design|connect|submit|publish|schedule|move)\b)/i)
    .map((part) => part.trim().replace(/[.!?;,]+$/, "").replace(/[‘’]/g, "'").replace(LEAD_IN, "").replace(/\s+(?:with|using) tact$/i, ""))
    .filter(Boolean);
}

/** More orders that open a sentence. Words that are as often a name ("export", "import") need what they act on right after. */
const MORE_ACTION = /^(?:rewrite|redo|rebuild|compress|translate|replace|convert|upgrade|debug|investigate|rotate|generate|revert|implement|integrate|configure|enable|disable|resize|restyle|(?:merge|export|import|speed up|sort out)(?= (?:the|a|an|my|our|all|every|these|this|both)\b))\b/i;
const isOrder = (part: string) => ACTION.test(part) || MORE_ACTION.test(part) || STOP_FIX.test(part);

/** An ask keeps every word up to this many. Only a longer one is shortened, and then by whole clauses, which can cost it its point. */
const JOB_WORDS = 45;

/** An order that names nothing: "fix that", "check it", "update them on the site". What it is about was said just before. */
const POINTS_BACK = /^(?:please |also |then |and )*[a-z]+(?: up| out)? (?:it|that|this|those|these|them|both)\b/i;

/** Something said to be wrong, in the words people use. */
const TROUBLE = /\b(?:wrong|broken?|broke|dead|down|blurry|ugly|slow|missing|stuck|crash\w*|fail\w*|errors?|bug(?:gy|s)?|overlap\w*|flicker\w*|undefined|nan|[45]\d\d|does ?n[o']?t (?:work|load|show|open|save|send|do)|(?:do|does|did|is|are|wo|ca)n'?t|nothing (?:happens|shows|loads)|does nothing|returns nothing)\b/i;

/**
 * The orders in a message. A problem told just before one stays with it, so "the menu overlaps the logo, fix that,
 * and make the footer sticky" does not come back as "fix that".
 */
function withReports(parts: string[]): string[] {
  return parts.flatMap((part, index) => {
    if (!isOrder(part) || part.split(/\s+/).length < 2) return [];
    const told = parts[index - 1];
    if (!told || isOrder(told) || countWords(told) < 3 || countWords(told) > 25 || LIMIT_START.test(told.toLowerCase())) return [part];
    return POINTS_BACK.test(part) || TROUBLE.test(told) ? [`${told}, ${part}`] : [part];
  });
}

/**
 * Several asks in one message become a job list: a numbered or bulleted list,
 * or sentences that each start with a verb ("Fix the login. Add dark mode.").
 * One ask comes back empty.
 */
export function splitAsks(request: string): string[] {
  const listed = request
    .split(/\r?\n/)
    .map((line) => /^\s*(?:\d+[.)]|[-*•])\s+(.{4,})$/.exec(line)?.[1]?.trim())
    .filter((line): line is string => Boolean(line));
  const asks = listed.length >= 2 ? listed : withReports(pieces(request));
  if (asks.length < 2) return [];
  return asks.slice(0, 7).map((ask) => compress(ask.toLowerCase(), JOB_WORDS)).map((ask) => ask.charAt(0).toUpperCase() + ask.slice(1));
}

/** Words that look like names but are ordinary requests. */
const NOT_NAMES = new Set(["seo", "aeo", "geo", "all", "new", "more", "the", "app", "design", "scaling", "security", "these", "those", "some", "any", "other", "my", "our", "your", "type", "cool", "good", "better", "best", "free", "paid", "pro", "team", "core", "basic", "brain", "second brain", "second", "app type", "mission", "built-in"]);
/**
 * Ordinary words for what software does. "Blog writing features" and "setup features" name a
 * kind of feature, not a product to look up; "grokbot features" does.
 */
const GENERIC_WORDS = new Set(
  ("key keys main core big major important blog blogs post posts setup context website websites web site sites page pages prompt prompts search payment payments login auth chat voice video videos image images email emails analytics dashboard admin mobile social export import profile profiles checkout cart account accounts content deal deals crypto agent agents memory skill skills tool tools user users page store shop file files data code test tests report reports calendar map maps form forms table tables chart charts graph list lists feed comment comments review reviews invoice invoices order orders product products catalog inventory customer customers support ticket tickets help docs guide guides tutorial course quiz game games level score badge reward referral affiliate coupon discount subscription plan plans trial upgrade security privacy backup sync offline dark light theme themes color colors font fonts logo brand layout template templates component components widget plugin plugins extension integration integrations api webhook sdk cli bot bots model models speech text audio music photo photos camera location weather news finance budget expense health fitness travel delivery local rule rules goal goals task tasks project projects workflow workflows automation feature features level access role roles group groups link links share invite invites notification notifications alert alerts reminder reminders note notes draft drafts document documents folder folders tag tags filter filters sort history log logs audit backup editor preview demo sandbox trading shopping startup business enterprise marketing sales growth launch landing copy story stories quality speed performance accessibility comprehension activeness proactive design designs system systems agentic browser desktop terminal server servers client clients database cache queue storage upload download").split(" "),
);
/** Verbs and small words that sit in front of "features" in ordinary speech: "keep features", "not remove features". */
const COMMON_WORDS = new Set(
  ("keep keeps kept keeping remove removes removed cut cuts drop drops hide hides show shows move moves want wants need needs like likes love loves hate hates have has had get gets got give gives make makes made build builds built ship ships shipped fix fixes test tests change changes break breaks lose loses miss use uses used add adds put puts pick picks choose chooses see sees think thinks know knows say says said ask asks call calls look looks try tries stop stops start starts do does did done not never no yes only just also even still again too very much many few most least every each both either such same different which what who whose where when why how you your they them their she her him his its our ours mine one two three first second last next old other others another what's would should could can will shall may might must are was were been being and but for with from into onto over under about than then there here now today ideas idea thing things stuff people users nobody anyone everyone someone something nothing everything anything really maybe actually honestly right wrong true false real sure okay well good great nice bad best worst better worse worth fun big small little huge tiny simple easy hard fast slow quick extra missing hidden unused broken working useful useless popular existing current future possible unique killer").split(" "),
);
const GENERIC_SHAPE = /(?:ing|tion|sion|ment|ness|ity|ance|ence|ship|ics)$/;
/** A word that names what the work is about ("webhook"), not one every request can hold ("app", "test", "start"). */
export const namesSubject = (word: string) => !COMMON_WORDS.has(word) && !EVERYDAY.has(word) && !VAGUE_TOPIC.test(word) && word.length > 3;
/** Words nearly every job on a product says. "Webhook" and "checkout" are not here: a lesson about one is about it. */
const EVERYDAY = new Set("code file files test tests testing build built page pages site website user users customer customers product products project projects data error errors fail failed fails failing problem problems issue issues bug bugs message messages text write writes writing send sends sending check checks checked checking read reads local server version running runs live real task tasks request requests reply answer question team name names list lists open opens opened close closed save saves saved turn point part side line lines case cases result results opinion write pay friend friends asking told tell saying launch today tomorrow week month year".split(" "));
const isGeneric = (word: string) => GENERIC_WORDS.has(word) || GENERIC_SHAPE.test(word);

const NAME_PATTERNS: RegExp[] = [
  // A domain: freefall.run, tactmcp.com
  /\b([a-z0-9][a-z0-9-]{1,40}\.(?:run|com|ai|io|dev|app|so|co|sh|gg|xyz|net|org|tech|tools))\b/g,
  // "<name> features", "<name>-style", "like <name>": one or two words
  /\b([a-z][a-z0-9]{2,20}(?: [a-z][a-z0-9]{2,20})?)\s+(?:feat\w*|fatures?|style|type features)\b/g,
  // "what is glama", "who is xqc": the thing asked about, up to two words, at the end of a clause.
  // "fix what is untrue" and "list what is left" point at part of the work, not at a name.
  /(?<!\b(?:fix|list|check|do|find|see|show|report|change|keep|finish|remove|correct|repair|clean up|sort out)\s+)\b(?:what(?:'s| is| are)|whats|who(?:'s| is))\s+(?!going|up\b|the\b|a\b|an\b|this\b|that\b|it\b|your\b|my\b)([a-z][a-z0-9.-]{2,20}(?: [a-z][a-z0-9]{2,20})?)\s*(?:[?.,!]|$)/g,
];
const squash = (text: string) => text.toLowerCase().replace(/[^a-z0-9]/g, "");

/**
 * Names the user points at ("add freefall.run features, grokbot features").
 * A name with a saved fact comes back with that fact; any other comes back with
 * an order to look it up and save what it is, so nobody describes it from memory.
 */
export function namesIn(request: string, memories: Memory[]): { name: string; known?: string; check?: string }[] {
  const text = request.toLowerCase().replace(/[‘’]/g, "'");
  const found = new Map<string, string>();
  for (const pattern of NAME_PATTERNS) {
    for (const match of text.matchAll(pattern)) {
      let name = match[1].trim().replace(/^(?:add|adding|use|with|and|plus|also|of)\s+/, "").replace(/[.-]+$/, "");
      const parts = name.split(" ").filter((part) => !NOT_NAMES.has(part) && !COMMON_WORDS.has(part));
      name = parts.join(" ");
      if (name.length < 3 || NOT_NAMES.has(name) || /^(tact|claude code|claude)$/.test(name)) continue;
      // Every word an ordinary one: a kind of feature, not a name. A domain is always a name.
      if (!name.includes(".") && parts.every(isGeneric)) continue;
      // "freefall.run features" also matches "run": a piece of a name already found is not a new name.
      if ([...found.values()].some((other) => other.includes(name))) continue;
      if (!found.has(squash(name))) found.set(squash(name), name);
    }
  }
  const facts = memories.filter((memory) => memory.kind === "fact" || memory.kind === "brand" || memory.kind === "stack");
  return [...found.values()].slice(0, 6).map((name) => {
    const key = squash(name.replace(/\.[a-z]+$/, ""));
    const fact = facts.find((memory) => {
      const tokens = memory.text.toLowerCase().split(/[^a-z0-9]+/);
      return tokens.some((word, i) => word === key || (word && word + tokens[i + 1] === key));
    });
    return fact
      ? { name, known: fact.text }
      : { name, check: `Unknown: look "${name}" up before saying what it is; save it as a fact with its source. Ideas are fine when labelled as ideas.` };
  });
}

/** Things said to keep, second-brain style: "idea: ...", "note to self: ...". */
export function notesIn(request: string): string[] {
  return [...request.matchAll(/\b(?:idea|note to self|note|remember this|thought)\s*[:\-]\s*([^.!?\n]{6,200})/gi)]
    .map((match) => `Idea: ${match[1].trim()}`)
    .slice(0, 3);
}

/**
 * The user is new to what they ask about: "how do i push code to github",
 * "i'm new to this", "first time". Returns the topic in a few words.
 */
/**
 * The problems a fed-up user reports, without the insults around them:
 * "It's not saving context. Answers are getting worse. Tact is shit." gives
 * ["not saving context", "answers are getting worse"]. Each one is a defect to fix.
 */
export function complaintsIn(request: string): string[] {
  const text = request.replace(/[‘’]/g, "'");
  const SYMPTOM = /\b(?:not|no one|nobody|nothing|worse|hallucinat\w*|terrible|awful|broken|slow|crash\w*|wrong|fail\w*|forgets?|forgetting|lost|loses?|stuck|down)\b|n't\b/i;
  // "You're gonna work and not stop" tells the agent what to do; it reports nothing broken.
  const ORDER = /\byou(?:'re| are)(?: \w+)?(?: not)? (?:gonna|going to)\b|\b(?:i|we) (?:need|want) you to\b/i;
  const VENT = /^(?:(?:\w+ )?(?:is|are) (?:just )?(?:shit|crap|garbage|trash|bad|useless|the worst)|(?:it|this|the app|app) sucks|you'?re (?:just )?not (?:doing )?(?:good|great|well|it)|you have to\b|because you'?re\b|so fix\b|fix it\b|or i'?m\b|but fix\b|okay|ok)\b/i;
  const out: string[] = [];
  for (let piece of text.split(/[.!?;\n]+|,\s*(?=(?:or|but|because|so)\b)/i)) {
    piece = piece.trim().replace(/^(?:and|so|but|also|plus|then)\s+/i, "").replace(/\b(?:just|really|literally|anymore)\s+/gi, "").replace(/\s+/g, " ").trim();
    if (piece.length < 6 || VENT.test(piece) || ORDER.test(piece) || !SYMPTOM.test(piece)) continue;
    piece = piece.replace(/^(?:it'?s|it is)\s+/i, "").replace(/,?\s*(?:so )?fix it\b.*$/i, "").trim();
    piece = piece.charAt(0).toLowerCase() === piece.charAt(0) || /^[A-Z][a-z]/.test(piece.split(" ")[0]) && !/^[A-Z]{2}/.test(piece) ? piece.charAt(0).toLowerCase() + piece.slice(1) : piece;
    if (piece && !out.some((seen) => seen.toLowerCase() === piece.toLowerCase())) out.push(piece);
  }
  return out.slice(0, 6);
}

/** The goal is worked out in lower case. Names go back to how the user wrote them: deleteCustomer, LoginForm.tsx, OAuth. */
function keepCapitals(goal: string, request: string): string {
  // Someone shouting is not naming things.
  const spoken = request.match(/[A-Za-z]\w{2,}/g) ?? [];
  if (spoken.filter((word) => word === word.toUpperCase()).length > spoken.length / 2) return goal;
  const names = new Map<string, string>();
  const openers = new Set<string>();
  // "Google Ads" and "the draft ads" in one message: the word is written both ways, so neither is put on the other.
  const plain = new Set(request.match(/(?<![\w$./-])[a-z][\w$]*(?:[./-][\w$]+)*/g) ?? []);
  for (const match of request.matchAll(/[A-Za-z][\w$]*(?:[./-][\w$]+)*/g)) {
    const word = match[0];
    if (word === word.toLowerCase()) continue;
    // CSV and STRIPE_KEY are names. "BUILD it" is a raised voice.
    if (/^[A-Z]{5,}$/.test(word) || plain.has(word.toLowerCase())) continue;
    const opens = /(?:^|[.!?:\n]\s*|["'(]\s*)$/.test(request.slice(0, match.index)) && /^[A-Z][a-z']*$/.test(word);
    if (opens) openers.add(word.toLowerCase());
    else if (!names.has(word.toLowerCase())) names.set(word.toLowerCase(), word);
  }
  return goal.replace(/[A-Za-z][\w$]*(?:[./-][\w$]+)*/g, (word, at: number) => {
    const key = word.toLowerCase();
    const name = names.get(key);
    if (name && (at > 0 || /[A-Z]/.test(name.slice(1)) || /^[A-Z]/.test(name))) return name;
    return openers.has(key) && /[.!?]\s+$/.test(goal.slice(0, at)) ? word.charAt(0).toUpperCase() + word.slice(1) : word;
  });
}

/**
 * Whether something the user said is worth keeping for every later run: an
 * instruction or a taste ("always run the tests", "I like short replies"), not
 * a complaint about this moment ("answers are getting worse") or a question.
 */
export function isLastingPreference(text: string): boolean {
  const said = text.replace(/[‘’]/g, "'").trim();
  if (/\?\s*$/.test(said)) return false;
  // "The days are wrong. Every report goes by the day in Lisbon" is a rule with a complaint in front of it.
  const rule = /\b(?:every|each|all)\s+(?!time\b|day\b|of\b)(?:[\w-]+\s+){1,4}?(?:goes?|uses?|must|ha(?:s|ve) to|needs?|should|ends?|starts?)\b/i;
  // A yes to one thing, a remark to the agent or an order for one piece of work is this moment's talk, not a taste.
  if (/^(?:(?:yes|yep|yeah|ok(?:ay)?|sure|no|cook|go)\b[\s,.!]*)+(?:$|(?:and|cook|yes|push|go|do it)\b)/i.test(said) || /^(?:you see|as you can see|look)\b/i.test(said) || /^(?:make|add|build|create|write|give me|i need|we need) (?:\w+ )?more\b/i.test(said) || (/^(?:my|the|our) [\w ]{2,20} (?:don'?t|doesn'?t|do not|does not|can'?t|cannot|won'?t)\b/i.test(said) && !rule.test(said))) return false;
  const complaint = /\b(?:is|are|was|were|keeps?|it'?s|you'?re)\b[^.!?]{0,30}\b(?:not|n't|worse|terrible|awful|broken|hallucinat\w*|useless|bad|wrong|shit)\b|\bnot (?:saving|working|doing|listening)\b|\bgetting worse\b|\bsucks\b/i;
  return !complaint.test(said) || /\b(always|never|from now on|prefer)\b/i.test(said) || rule.test(said);
}

export function expertTopic(request: string): string | undefined {
  const text = request.toLowerCase().replace(/[‘’]/g, "'");
  const said = /\b(?:i'?m (?:a )?(?:pro|expert|senior|experienced)(?: (?:at|in|with))?|i know (?:how to )?|skip the basics(?: of| on)?|just (?:give me|show me) the (?:command|code) (?:for|to)|i'?ve (?:been using|done) )\s*([^.?!,\n]{3,40})/.exec(text);
  return said?.[1]?.replace(/^(?:a|an|the|to|my|this|it)\s+/, "").split(/\s+/).slice(0, 4).join(" ");
}

/** Words too general to tie a saved skill level to a later request. */
const VAGUE_TOPIC = /^(?:something|anything|everything|nothing|someone|anyone|stuff|things?|ways?|better|best|good|great|more|really|realistically|properly|correctly|quickly|easily|work|works|working|make|makes|making|need|needs|want|wants|know|help|start|started|using|used|find|discover|learn|understand|right|well|time|people|agents?|apps?|sites?|pages?|features?|tools?)$/;

/** The app they are talking through, named in every other request. "New to install claude cli" is not about the next one that says Claude. */
const OWN_APP = /^(?:claude|chatgpt|gpt|codex|cursor|gemini|copilot|cli|ai|mcp|tact)$/;

export function newcomerTopic(request: string, memories: Memory[] = []): string | undefined {
  const text = request.toLowerCase().replace(/[‘’]/g, "'");
  if (expertTopic(request)) return undefined;
  // A shared verb ("make", "push") or a substring ("git" in "digital")
  // does not establish familiarity with the subject.
  const terms = new Set(topicWords(text));
  const level = (prefix: string) => memories.find((memory) => {
    if (!memory.text.toLowerCase().startsWith(prefix)) return false;
    // Only a word that names the subject counts. "something" or "better" is in every other request.
    const subject = topicWords(memory.text.slice(prefix.length).replace(/\([^)]*\)?/g, " ")).filter((word) => !/^(push|build|create|write|set|deploy|install|code|actually|run|open|source|project)$/.test(word) && !VAGUE_TOPIC.test(word) && !OWN_APP.test(word));
    return subject.some((word) => terms.has(word));
  });
  const expert = level("skill level: expert at ");
  // "They need to know how to balance context" is an ask about someone else, not the user being new to it.
  const said = /(?:\b(?:how (?:do|can|would) i|i'?m new to|i am new to|we'?re new to|first time (?:using|with|doing)?|i(?:'ve| have)? never (?:used|done)|i don'?t know how to|explain like|beginner)|(?:^|[.?!]\s+)(?:how to|new to|never (?:used|done)))\s+([^.?!,\n]{3,60})/.exec(text);
  const topic = said?.[1]?.replace(/^(?:a|an|the|to|my|this|it)\s+/, "").split(/\s+/).slice(0, 6).join(" ");
  if (expert) return undefined;
  // "How do I get you to stop" or "how do I find something like that" names no subject to be new to.
  if (topic && !/\b(?:you|your|yourself|something|anything|everything|nothing|someone|anyone)\b/.test(topic)) return topic;
  // A level saved earlier: "Skill level: new to github" applies whenever the topic comes up again.
  const prefix = "skill level: new to ";
  return level(prefix)?.text.slice(prefix.length);
}

/** Signs the user is fed up with earlier answers. */
export function frustrationIn(raw: string): string | undefined {
  const request = withoutApology(raw);
  const letters = request.replace(/[^A-Za-z]/g, "");
  // A capitalized heading or a couple of acronyms can introduce an ordinary request.
  const mostlyCaps = letters.replace(/[a-z]/g, "").length > letters.length / 2;
  const caps = mostlyCaps && letters.length >= 12 && (request.match(/\b[A-Z]{4,}\b/g) ?? []).length >= 2;
  const said = /\b(i (?:already )?(?:said|told you|asked)|how many times|again\?|not what i (?:asked|want|wanted|meant)|(?<!\b(?:would|do|did|should|could|can|will|what|if|when) )you (?:keep (?:\w+ing|on)\b|always|never|constantly)|stop (?:doing|making|saying)|yell\w*|messing up|wtf|what the fuck|fuck (?:you|this|that|off)|(?:this|that|it|you|your \w+)(?:'s| is| are)? (?:still |just |so )?(?:shit|buns|mid|trash|garbage)\b|(?:is|are|looks?) (?:still |just |so )?(?:shit|buns|mid|trash|garbage)\b)/i.exec(request);
  if (!caps && !said && !/[!?]{3,}/.test(request)) return undefined;
  return said ? `"${said[0]}"` : caps ? "writing in capitals" : "repeated punctuation";
}

/** A standing instruction said inside a request: "from now on, never push to main". */
const STANDING = /(?:^|[.!?]\s+|,\s*)((?:from now on|going forward|always|never|don'?t ever|do not ever|stop)\b[^.!?\n]{6,180})/gi;

/** "For this email only", "just this time": the direction ends with the job, so it is not a standing rule. */
const ONE_OFF = /\b(?:(?:for|in|on|with) (?:just |only )?(?:this|these) (?:[\w-]+ ){0,2}only|(?:just|only) (?:for |in |on )?(?:this|these) \w+|(?:just |only )?(?:for )?this (?:time|once)|(?:just |only )?for (?:now|today))\b/i;

/** A piece of work tacked on to a rule: "stop using em dashes, and add a README". */
const THEN_WORK = /,?\s+(?:and|then)\s+(?:(?:then|also)\s+)?(?:add|build|create|ship|deploy|implement)\s.*$/i;

export function standingRules(request: string): string[] {
  const out: string[] = [];
  for (const match of request.matchAll(STANDING)) {
    let text = match[1].trim().replace(/^(from now on|going forward),?\s*/i, "");
    if (/^stop\b/i.test(match[1])) {
      if (STOP_FIX.test(text)) continue;
      text = text.replace(THEN_WORK, "");
    }
    // A question or a one-off ("never mind") is not a rule.
    if (/^never mind\b/i.test(text) || /\?$/.test(match[0]) || text.split(/\s+/).length < 3) continue;
    // Read in its whole sentence: "for this email only, never mention the price".
    const from = Math.max(...[".", "!", "?", "\n"].map((stop) => request.lastIndexOf(stop, match.index))) + 1;
    if (ONE_OFF.test(request.slice(from, match.index + match[0].length)) && !/\bfrom now on|going forward\b/i.test(match[1])) continue;
    out.push(text.charAt(0).toUpperCase() + text.slice(1));
  }
  return [...new Set(out)].slice(0, 3);
}

/** The user saying the last result was wrong: kept as a lesson so the next run knows. */
const FEEDBACK = /((?:that|this|it|you)\s+(?:was|is|are|were)?\s*(?:wrong|broken|not what i (?:asked|wanted|meant)|worse|still broken)|(?:you|it)\s+(?:broke|missed|ignored|forgot|didn'?t (?:work|fix|do))\b|still (?:doesn'?t|does not|isn'?t|not) work(?:ing)?)[^.!?\n]{0,160}/gi;

export function userFeedback(request: string): string[] {
  return [...request.matchAll(FEEDBACK)].map((match) => match[0].trim()).filter((text) => text.split(/\s+/).length >= 3).slice(0, 2);
}

/** Punctuation left behind when words are taken out: "this. , use" → "this. use". */
function tidy(text: string): string {
  return text
    .replace(/\s+([,.;!?])/g, "$1")
    .replace(/([,.;!?])(?:\s*[,;])+/g, "$1")
    .replace(/^[,.;!?\s]+/, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

const DAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];

/** "Saturday", "tomorrow", "next friday": the dates they mean, counted from today. */
export function datesIn(request: string, now: Date): { said: string; date: string }[] {
  const text = request.toLowerCase();
  const out: { said: string; date: string }[] = [];
  const iso = (offset: number) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + offset)).toISOString().slice(0, 10);
  if (/(?<!\b(?:shows?|says?|displays?|prints?|reads?) )\btomorrow\b/.test(text)) out.push({ said: "tomorrow", date: iso(1) });
  for (const match of text.matchAll(/(?<!\b(?:black|good|cyber|easter|giving|super bowl|palm|ash|every|each|most|last) )\b(next |this )?(sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/g)) {
    // The day of something that already happened is behind us, and no plan is made with it.
    const before = (text.slice(Math.max(0, match.index - 200), match.index).split(/[.;!?]|,\s/).pop() ?? "").replace(/\b(?:was|were) (?=(?:thinking|wondering|hoping|planning|going)\b)/g, "");
    const past = /.*\b(?:met|was|were|went|did|agreed|happened|came|talked|spoke|ate|bought|notes from|recap|yesterday|since)\b(.*)$/.exec(before.replace(/^\s*were (?=\w+ing\b)/, ""));
    // "Pushed to friday", "need the rest by friday" and "the next one is friday" still look ahead.
    if (!match[1] && past && !/\b(?:to|by|next|until|is|will|needs?|must|should)\b/.test(past[1])) continue;
    let ahead = (DAYS.indexOf(match[2]) - now.getUTCDay() + 7) % 7 || 7;
    // "From tuesday to thursday" runs forward.
    const from = /\bfrom (sunday|monday|tuesday|wednesday|thursday|friday|saturday) to $/.exec(before)?.[1];
    const start = from ? out.find((entry) => entry.said === from) : undefined;
    if (start && iso(ahead) < start.date) ahead += 7;
    out.push({ said: match[2], date: iso(ahead) });
  }
  return out.filter((entry, index) => out.findIndex((other) => other.said === entry.said) === index).slice(0, 3);
}

/** A plan said with a day ("move launch to Saturday"): kept as a fact so later runs know the date. */
export function decisionsIn(request: string, dates: { said: string; date: string }[]): string[] {
  if (dates.length === 0) return [];
  const out: string[] = [];
  for (const ask of pieces(request)) {
    if (!/\b(move|moving|schedule|reschedule|push|set|submit\w*|publish|launch\w*|ship|release|due|deadline|meet\w*|call)\b/i.test(ask)) continue;
    const date = dates.find((entry) => new RegExp(`\\b${entry.said}\\b`, "i").test(ask));
    if (!date) continue;
    out.push(`Decided: ${ask.charAt(0).toUpperCase() + ask.slice(1)} (${date.date})`);
  }
  return out.slice(0, 2);
}

/** Bare go-words: the request names no job, so the job is the project's next move. */
/** "Do the rest", "carry on with what's left": says to go on and names no job. */
const CARRY_ON = /^(?:(?:ok(?:ay)?|yes|yeah|alright|yo|hey|tact|please|now|so|and|just|then)\s+)*(?:(?:continue|carry on|keep going|keep working|go on|resume|proceed|finish|do|work)(?: (?:with|on))? (?:the rest|it all|them all|all of (?:it|them|that)|what(?:'s| is) left|the (?:remaining|other) (?:ones|asks|jobs|steps|tasks))|go on|proceed|keep working)(?:\s+(?:please|now|then|tact|of (?:it|them)))*$/;

/** The whole message says to carry on with what is open: "continue", "keep going", "do the rest". */
export function saysCarryOn(request: string): boolean {
  const plain = normalizeContinuation(cleanRequest(request).toLowerCase().replace(/[‘’]/g, "'")).replace(/[.!?,]+/g, " ").replace(/\s+/g, " ").trim();
  return BARE_LOOP.test(plain) || CARRY_ON.test(plain);
}

const BARE_LOOP = /^(?:(?:ok(?:ay)?|alright|yo|hey|tact|please|now|so|and|just|lets|let's|go|keep|on|it|this|that|the|project|again|more|then)\s+)*(work|continue|cook|keep going|keep cooking|grind|carry on|go|resume|next|keep at it)(?:\s+(?:on|it|this|that|please|now|again|then|tact|go))*$/;

// Repair only a leading instruction. Leave quoted material, filenames and
// technical terms inside the request alone.
export function normalizeContinuation(request: string): string {
  return request.replace(/^(\s*(?:(?:please|tact|ok|now)[,\s]+)*)(?:coutniue|contiune|contineu|conitnue|contnue|contiue)\b/i, "$1continue");
}

/** An ask to invent or add product features, skills or tools. */
const FEATURE_ASK = /^(?:think of|come up with|brainstorm|add|build|design|make|create)\b[^.!?]{0,200}\b(?:features?|skills?|skill packs?|tools?)\b/i;

export function intake(asSaid: string, context: IntakeContext): Contract {
  // What the speaker corrected while talking is applied first: "of Claude ... not Claude, my bad, of Tact" is about Tact.
  const repaired = repairSpeech(asSaid);
  const request = repaired.fixes.length ? repaired.text : asSaid;
  const actionLimits = externalActionLimits(request);
  const voice = fixVoice(cleanRequest(request).toLowerCase().replace(/[‘’]/g, "'").replace(/\s+/g, " ").trim());
  const opener = /^(?:(?:um+|uh+|hey|okay|quick question|one quick question)[,.:!\s]+)+(?=(?:who|what|which|why|where|when|how|should|can|does|do|is|are|would|could)\b)/i;
  // A prompt being edited may itself contain instructions to remember,
  // deploy or loop. Never turn that quoted work into standing preferences.
  if (wantsPromptRewrite(request) && (!context.kind || context.kind === "copy")) {
    return {
      real_goal: request.trim(), project: context.project || "global", kind: "copy", modes: [],
      constraints: ["Edit the supplied prompt only"], only_user_can: [], assumptions: [],
      success_metric: "one faithful, ready-to-paste prompt", sure: "high", page: false,
    };
  }
  // An example inside a reference post must never turn into an execution
  // plan or a saved instruction. A request for options ends at the choice.
  const design = designIntent(request);
  if (design && (!context.kind || ["brand", "research", "build", "redesign", "improve"].includes(context.kind))) {
    const project = context.project || "global";
    const target = project === "global" ? "this project" : project;
    const research = design === "research";
    return {
      design_task: design, project, kind: research ? "research" : "brand", modes: ["design", "plan_only"],
      real_goal: research
        ? `Evaluate the supplied design references and recommend additions to ${target}.`
        : `Compare three distinct visual directions for ${target} and wait for a choice before building.`,
      success_metric: research ? "prioritized additions with a test for each" : "three distinct designs, each with its tradeoff and mobile treatment",
      constraints: [...new Set([...actionLimits, research ? "The quoted prompt is reference material." : "No implementation until the user chooses a direction."])],
      only_user_can: [], assumptions: [], page: false, sure: "high",
    };
  }
  const raw = voice.text.replace(opener, "");
  const memories = context.memories;
  const own = userVocab(memories);
  // A user's own words are read as what they mean before anything else.
  let text = normalizeContinuation(raw);
  const assumptions: string[] = [];
  if (text !== raw) assumptions.push('Read the opening instruction as "continue".');
  if (voice.fixed) assumptions.push(/^\W*task\b/i.test(request) ? `Voice typing: read "task" as Tact.` : `Voice typing: read "tac" / "tagged" as Tact.`);
  for (const word of own) {
    if (!text.includes(word.phrase)) continue;
    text = text.split(word.phrase).join(word.means.toLowerCase());
    assumptions.push(`"${word.phrase}" read as: ${word.means}.`);
  }

  // "Tact is mid, please improve. Use Tact MCP to build /mission": Tact is the tool and what follows is the job.
  // The remark before it is why, not a second job, so it sets no mode of its own.
  let whole = text;
  const viaTact = /^(.*?)\b(?:please )?(?:just )?us(?:e|ing) (?:the )?tact(?: mcp)?(?: server| connector)?[,:]? to (?!(?:do|use|run|work|help)\b)(\w.{2,})$/s.exec(text);
  if (viaTact && !isCheckIn(request)) {
    text = viaTact[2].trim();
    const why = viaTact[1].replace(/[\s,.;:!-]+$/, "").trim();
    // Tact named as the tool does not make Tact the project; named in the remark or the job, it does.
    whole = `${why} ${text}`;
    assumptions.push(why ? `"use tact to": the job is what follows it ("${text.slice(0, 80)}"). "${why.slice(0, 80)}" is the reason, not a second job.` : `"use tact to": Tact is the tool; the job is "${text.slice(0, 80)}".`);
  }

  const modes: Mode[] = [];
  const checkIn = isCheckIn(request);
  if (checkIn) modes.push("check_in");
  const tune = isTune(raw);
  if (tune) modes.push("tune");
  // A long message with several asks is read sentence by sentence: the asks are the job list, and
  // shorthand ("lock in", "optimize") sets a mode only where it is said about the work, not inside an ask.
  // A short request with a limit on it is that request, whole. A long message is still read for its asks: the limit is one sentence of it.
  const long = request.length > LONG_REQUEST_CHARS;
  const spoken = context.kind || viaTact || checkIn || tune || (actionLimits.length > 0 && !long) ? null : readSpoken(cleanRequest(request));
  if (spoken) spoken.fixes = repaired.fixes;
  const dictated = spoken && isJobList(spoken) ? spoken : null;
  // One or two asks in a long message: the goal is the asks themselves, whole.
  const plainSpoken = spoken && !dictated && spoken.jobs.length >= 1 ? spoken : null;
  const said = dictated ? dictated.around.toLowerCase() : text;
  // A plain question ("what does git rebase do?", "is postgres or sqlite better?") is answered, not planned.
  // A question can also come after a remark: "i will do the posts, what is awesome claude code".
  const asked = /\?\s*$/.test(text.trim()) || /^(?:what|why|which|who|when|where|is|are|does|do|can|should|would|could|how (?:does|do|is|much|many|long))\b/.test(text.trim()) || /\b(?:what(?:'s| is| are| does)|who is|how much is|whats)\s+(?!going on|up\b)\w+/.test(text.trim());
  // "does not work, app sucks" opens like a question but is a bug report: check and fix, do not explain.
  const complaint = /\b(?:does ?n[o']?t work|doesn'?t work|not working|stopped working|is broken|broken|sucks|is down|keeps? (?:crashing|failing))\b/.test(text) && !/^(?:why|how)\b/.test(text.trim());
  const howTo = /^how (?:do|can|would|should) i\b/.test(text);
  const directive = /\b(fix|build|add|make|create|write|deploy|push|ship|redesign|change|update|remove|delete|set up|install|implement|refactor|execute|run|send|publish)\b(?! (?:it|this|that) (?:mean|do))/.test(text);
  const explanation = /^(?:please )?(?:explain|define|tell me (?:why|how|what)|how (?:can|does|did|are|will))\b/.test(text.trim());
  const informational = /\b(?:make|create|change)\b/.test(text) && /^(?:why|how|what|explain)\b/.test(text.trim()) && !/\b(?:you|please|then|also|and (?:build|write|send|publish|run|create))\b/.test(text);
  const smallTurn = /^(?:hello|hey|thanks|thank you|good morning|good evening)[!. ]*$/.test(text.trim());
  const stated = onlyStates(request) || tellsOfABug(request);
  const question = !stated && (asked || howTo || explanation || smallTurn) && !complaint && !checkIn && !tune && countWords(text) <= 25 &&
    !/^(?:do (?:it|that|this|not)\b|don'?t\b)/.test(text) && (howTo || informational || !directive) && !/\b(?:literature review|systematic review|research report|campaign audit)\b/.test(text);
  for (const word of DEFAULT_VOCAB) {
    if (question && ["swarm", "optimize", "loop", "full_auto"].includes(word.mode)) continue;
    if (tune && word.mode !== "quick") continue;
    if (!word.says.test(said) || modes.includes(word.mode)) continue;
    if (actionLimits.length && word.means.startsWith("approval:")) continue;
    if (word.mode === "swarm" && /\b(?:without|no|don'?t|do not|never)\s+(?:(?:use|spawn|run|start|any|multiple|other|extra)\s+){0,3}(?:agents?|sub[ -]?agents?|swarms?|parallel)\b/.test(text)) continue;
    // "work on the login bug" is a job, not the loop word.
    if (word.mode === "loop" && /\bwork(s|ing|ed)? (on|with|for|in)\b/.test(text) && !/\b(cook|continue|keep going|grind)\b/.test(text)) continue;
    if (word.mode === "quick" && /\bquick(ly)? (look|question|check)\b/.test(text)) continue;
    modes.push(word.mode);
    assumptions.push(`"${(word.says.exec(said) ?? [""])[0]}": ${word.means}.`);
  }
  if (repaired.fixes.length) assumptions.unshift(`Corrected while speaking: ${repaired.fixes.join("; ")}.`);
  if (dictated) {
    assumptions.unshift(
      `Read as ${dictated.jobs.length} asks (contract.jobs); the rest says how to work, not what to build.`,
      ...dictated.definitions.slice(0, 1).map((word) => `"${word.phrase}" means ${word.means}: the user's own definition, applied as said.`),
    );
  }

  // "Could you break up utils.py?" is an order said politely.
  const politeOrder = /^\W*(?:can|could|would|will) you\b/i.test(request) && workSort(request) !== undefined;
  if (question && !politeOrder && !modes.includes("ideas")) {
    modes.push("answer");
    assumptions.push("A question: answer it in this reply.");
  }

  const projects = knownProjects(context.runs, memories, context.now);
  const plain = text.replace(/[.!?,]+/g, " ").replace(/\s+/g, " ").trim();
  const again = AGAIN.test(plain);
  const bare = BARE_LOOP.test(plain);
  let project = context.project && context.project !== "global" ? context.project : namedProject(whole, projects.map((entry) => entry.name)) ?? "global";
  // A check-in looks across every project; a bare "work" picks the most active one.
  if (project === "global" && bare && !checkIn && projects[0]) {
    project = projects[0].name;
    assumptions.push(`No project named: working on ${project}, the most active one.`);
  }

  const ambition = !context.kind && !viaTact ? improvementGoal(raw, project) : undefined;
  if (ambition && !modes.includes("optimize")) modes.push("optimize");
  // One ask about a website among ten does not make the run page work.
  const speed = !context.kind && !question && !dictated && !checkIn && !tune && wantsSpeed(text);
  if (speed && !modes.includes("optimize")) {
    modes.push("optimize");
    assumptions.push("Too slow: measured before and after, one change at a time.");
  }
  const page = speed ? false : dictated ? PAGE_HINT.test(said) || dictated.jobs.filter((job) => PAGE_HINT.test(job.toLowerCase())).length * 2 > dictated.jobs.length : PAGE_HINT.test(text);
  let continues: Contract["continues"];
  let kind: MissionKind;
  let realGoal: string;
  if (again) {
    // "Do it again": the last real job, here or anywhere, run once more.
    const last = context.runs.find((run) => (project === "global" || run.scope === project) && !isCheckIn(run.goal) && !BARE_LOOP.test(run.goal.toLowerCase()) && !AGAIN.test(run.goal.toLowerCase()));
    if (last && project === "global" && last.scope !== "global") project = last.scope;
    continues = { goal: last?.goal ?? "the last job", kind: last?.kind ?? "general" };
    kind = (context.kind ?? last?.kind ?? "general") as MissionKind;
    realGoal = last ? `Again: ${last.goal}` : "Run the last job again";
    assumptions.push(last ? `"again": the last job, "${last.goal}".` : `"again": no earlier job found.`);
  } else if (shortReplyOf(plain) && !BARE_LOOP.test(plain)) {
    const last = context.runs.find((run) => (project === "global" || run.scope === project) && !isCheckIn(run.goal) && !SHORT_REPLY.test(run.goal.toLowerCase()) && !BARE_LOOP.test(run.goal.toLowerCase()));
    if (last && project === "global" && last.scope !== "global") project = last.scope;
    const word = shortReplyOf(plain) ?? "yes";
    const git = /^(push|ship|deploy|merge|commit)/.test(word);
    continues = { goal: last?.goal ?? "the last job", kind: last?.kind ?? "general" };
    kind = (context.kind ?? "general") as MissionKind;
    realGoal = git ? `${word[0].toUpperCase()}${word.slice(1)} the current work on ${project}` : last ? `Go ahead: ${last.goal}` : "Go ahead with what was last offered";
    assumptions.push(
      git
        ? `"${word}": ${word.startsWith("push") ? "git push" : word} the current branch of ${project} after the checks pass; if nothing is waiting, say so.`
        : `"${word}": a yes to what your last reply offered or left open; with nothing open, carry on the last job${last ? ` ("${last.goal}")` : ""}. Never ask what it meant.`,
    );
  } else if (tune) {
    kind = "general";
    realGoal = `Tune Tact for ${project === "global" ? "this user" : project}: show what it learned, correct it with the user, keep what is right`;
  } else if (bare && !checkIn) {
    const last = context.runs.find((run) => run.scope === project && (!run.outcome || run.outcome === "partial") &&
      context.now.getTime() - Date.parse(run.finished_at ?? run.started_at) < 7 * 24 * 3600_000 &&
      !context.runs.some((newer) => newer.scope === run.scope && newer.goal === run.goal &&
        newer.outcome === "done" && (newer.finished_at ?? newer.started_at) >= (run.finished_at ?? run.started_at)) &&
      !isCheckIn(run.goal) && !BARE_LOOP.test(run.goal.toLowerCase()) && !shortReplyOf(run.goal.trim().toLowerCase()));
    if (last) continues = { goal: last.goal, kind: last.kind };
    // The loop works the project's list: a last writing or design job must not brief this run as one ("read the copy first").
    const carried = last && !["copy", "brand", "design", "redesign"].includes(last.kind) ? last.kind : undefined;
    kind = (context.kind ?? carried ?? "general") as MissionKind;
    realGoal = project === "global" ? "Find the most valuable open work and do it" : `Keep ${project} moving: work its opportunity list from the top`;
    if (!modes.includes("loop")) modes.push("loop");
  } else {
    const core = plainSpoken ? spokenGoal(plainSpoken) : tidy(compress(text.replace(/\b(lock(ed)? in( and)?|cook(?: it)? up|cook|keep going|be quick( about it)?|asap)\b|\b(?:just )?use tact(?: mcp)?\b(?=\s*(?:[.,!]|to\b|$))|\b(?:with|using) tact\b(?=\s*(?:[.,!]|$))/g, " "), 30));
    if (context.kind) kind = context.kind;
    else if (dictated) {
      // Several asks on one product are product work; a mixed list with no product is general.
      // A complaint to fix and a behaviour the product must have are product work too.
      const built = dictated.jobs.filter((job) => {
        const vote = classifyGoal(job);
        return vote === "build" || vote === "improve" || (CODE_KINDS as readonly string[]).includes(vote) || /^Fix: /.test(job) || /^(?:the |my |our )?(?:agents?|ais?|tact|the app|the site|the product|it) (?:must|should|needs? to|has to|have to)\b/i.test(job);
      }).length;
      kind = built >= 2 && project !== "global" ? "feature" : "general";
    }
    else if (/\b(?:add|put|write|move|tick|check off|cross off|remove)\b.{0,40}\b(?:to[- ]?do|todos?)(?: list| file)?\b/.test(text)) {
      kind = "general";
      modes.push("quick");
      assumptions.push("A to-do edit: change TODO.md at the project root (Waits on you / Agent work), keep each item one line with what done looks like, and commit it.");
    }
    else if (taskReviews(request).length && !/\b(?:code|software|repository|api|bug|app|website|marketing|campaign|deploy|implement|pull request|landing page|css|typescript|python|debug|refactor|game|logo|animation)\b/i.test(text)) {
      kind = /\b(?:literature review|systematic review|research report|synthesi[sz]e|research synthesis)\b/i.test(text) ? "research" : "general";
    }
    else if (SPEC_JOB.test(text)) kind = "docs";
    else if (modes.includes("design")) kind = page || /\b(app|site)\b/.test(text) ? "improve" : "redesign";
    else if (modes.includes("optimize") && !/\b(bug|broken|crash\w*|error|fails?)\b/.test(text)) kind = "improve";
    // The second reading uses the user's own words: names such as validateShipment() are gone from the shortened text.
    else kind = settleWork(classifyGoal(core || text), request);
    if (!context.kind) kind = settlePageKind(kind, core || text, project !== "global");
    if (!context.kind) kind = settleRefactor(kind, core || text, classifyGoal);
    // "Build" with no page in sight, or about a project Tact already knows, is a feature of that product, not a new landing page.
    if (!context.kind && kind === "build" && (!page || project !== "global") && !/\b(landing|website|homepage|site)\b/.test(text)) kind = "feature";
    // "Think of features for it: deal finding, crypto trading" on a known product is product work, whatever the features are about.
    if (!context.kind && kind === "general" && project !== "global" && FEATURE_ASK.test(core)) kind = "feature";
    if (!context.kind && (kind === "feature" || kind === "build") && everydayPiece(core || text)) kind = "general";
    // "Footer floats in the middle of the page" asks for no page: the words say where it happens, not what to make.
    if (!context.kind && kind !== "bugfix" && !dictated && !frustrationIn(request) && onlyStates(request)) kind = "general";
    realGoal = kind === "docs" && SPEC_JOB.test(text) ? `Write it as a spec: ${core}` : core;
  }
  const split = again || bare || tune || checkIn || actionLimits.length || dictated ? [] : splitAsks(request);
  const jobs = dictated ? dictated.jobs : split.length >= 2 || !plainSpoken || plainSpoken.jobs.length < 2 ? split : plainSpoken.jobs;
  // Several asks: the goal is the list of them, not the sentences around them.
  if (dictated) realGoal = dictatedGoal(dictated, project);
  else if (jobs.length >= 2 && !context.kind) realGoal = jobs.map((job) => job.charAt(0).toLowerCase() + job.slice(1)).join("; ");
  // A fed-up report is a list of problems to fix, not the sentences around them. A dictation already lists its problems as jobs.
  const reported = !context.kind && !dictated && frustrationIn(request) ? complaintsIn(request) : [];
  if (reported.length >= 2) realGoal = `Fix what the user reports: ${reported.join("; ")}`;
  if (modes.includes("answer") && !continues) {
    // Keep case-sensitive identifiers such as env vars and API names intact.
    realGoal = request.trim().replace(opener, "");
    if (!context.kind) kind = "general";
  } else if (!jobs.length && !reported.length && kind === "improve" && !plainSpoken) {
    const topics = spokenTopics(text);
    if (topics.length) realGoal = `Improve ${project === "global" ? "the product" : project}: ${topics.join(", ")}`;
  }
  if (ambition && !dictated) realGoal = ambition;
  const drafting = kind === "marketing" && wantsDraft(request);
  if (drafting) realGoal = cleanRequest(request);
  const dates = datesIn(raw, context.now);
  for (const date of dates) {
    realGoal = realGoal.replace(new RegExp(`\\b${date.said}\\b(?! \\()`, "i"), `${date.said} (${date.date})`);
    assumptions.push(`"${date.said}" read as ${date.date}.`);
  }
  realGoal = actionLimits.length && !dictated && !plainSpoken ? request.trim() : realGoal.charAt(0).toUpperCase() + realGoal.slice(1);

  realGoal = keepCapitals(realGoal, request);

  const saved = project === "global" ? [] : keyNumbers(memories, project);
  const metric: { metric: string; assumed?: string } = dictated
    ? { metric: `jobs done with a passing check, out of ${jobs.length} (0 now)` }
    : ambition ? { metric: "failures in the main user journey on the same inputs, before and after" } : metricFor(`${text} ${continues?.goal.toLowerCase() ?? ""}`, kind, modes, page, saved, project === "global" ? undefined : project);
  if (metric.assumed) assumptions.push(metric.assumed);
  const topic = `${text} ${continues?.goal.toLowerCase() ?? ""}`;
  // "When someone edits a post its comments disappear" publishes nothing, so there is nothing to approve.
  const only_user_can = drafting || modes.includes("answer") || tellsNotOrders(request) ? [] : ONLY_USER.filter((entry) => entry.when.test(topic)).map((entry) => entry.line).slice(0, 4);

  const shortened = countWords(request) > 40;
  const decisions = again || bare || tune || checkIn ? [] : decisionsIn(request, dates);
  const rules = standingRules(request);
  const feedback = userFeedback(request);
  const names = namesIn(request, memoriesInScope(memories, project));
  const notes = notesIn(request);
  const newTo = newcomerTopic(request, memoriesInScope(memories, project));
  const budgetSaid = /\b(?:my |a |the )?(?:budget|limit|cap)\b(?: is| of|:)?\s*(\$\s?\d[\d,.]*\s*(?:k\b)?(?:\s*(?:a|per|\/)\s*(?:day|week|month|run|job|session))?)/i.exec(request) ?? /\b(?:don'?t|do not|never) spend (?:more than|over) (\$\s?\d[\d,.]*\s*(?:(?:a|per|\/)\s*(?:day|week|month|run|job|session))?)/i.exec(request);
  const savedBudget = memories.find((memory) => /^Budget: /.test(memory.text))?.text.replace(/^Budget: /, "");
  const budget = budgetSaid ? budgetSaid[1].replace(/\s+/g, " ").trim() : savedBudget;
  const expertAt = expertTopic(request);
  const frustrated = frustrationIn(request);
  // Guessing the job and the project is a low reading; one stated assumption is medium.
  const guessed = assumptions.filter((line) => !line.startsWith("Voice typing") && !line.startsWith("Corrected while speaking")).length;
  const sure: Contract["sure"] = dictated ? "medium" : (bare && !checkIn) || guessed >= 3 ? "low" : guessed >= 1 ? "medium" : "high";
  return {
    real_goal: realGoal,
    project,
    kind,
    modes,
    success_metric: drafting ? "checked drafts ready for the user" : modes.includes("answer") ? "the first sentence answers it" : metric.metric,
    constraints: capLimits(withoutRepeats(actionLimits, [...(dictated?.limits ?? []), ...constraintsOf(dictated ? dictated.around : request, modes, project, kind)]).filter((line, at, all) => all.findIndex((other) => sameLine(other) === sameLine(line)) === at)),
    only_user_can,
    assumptions: assumptions.slice(0, 4),
    ...(viaTact && !isCheckIn(request) ? { via_tact: true } : {}),
    ...(shortened ? { original: asSaid } : {}),
    ...(continues ? { continues } : {}),
    ...(jobs.length > 0 ? { jobs } : {}),
    ...(dictated ? { dictated } : {}),
    ...(plainSpoken ? { spoken: plainSpoken } : {}),
    ...(rules.length > 0 ? { rules } : {}),
    ...(feedback.length > 0 ? { feedback } : {}),
    ...(decisions.length > 0 ? { decisions } : {}),
    ...(names.length > 0 ? { names } : {}),
    ...(notes.length > 0 ? { notes } : {}),
    ...(newTo ? { new_to: newTo } : {}),
    ...(budget ? { budget } : {}),
    ...(expertAt ? { expert_at: expertAt } : {}),
    ...(frustrated ? { frustrated } : {}),
    sure,
    page,
  };
}

/** How long the contract is, in words, not counting the original kept beside it. */
export function contractWords(contract: Contract): number {
  const { original, continues, page, kind, modes, project, sure, dictated, spoken, ...rest } = contract;
  void sure;
  void dictated;
  void spoken;
  void original;
  void continues;
  void page;
  void kind;
  void modes;
  void project;
  return countWords(Object.values(rest).flat().join(" "));
}

// ---------------------------------------------------------------- opportunities

export interface Opportunity {
  rank: number;
  move: string;
  /** agent: do it now. user: only the user can, asked for all at once. */
  who: "agent" | "user";
  /** 1 to 5. Ranked by value divided by effort. */
  value: number;
  effort: number;
}

interface Move {
  move: string;
  who: "agent" | "user";
  value: number;
  effort: number;
  why: string;
  /** A finished run whose goal or summary matches this, within `fresh` hours, means the move is already done. */
  done?: RegExp;
  fresh?: number;
}

/** Standing moves by what a project is about, before anything its runs say. */
const PLAYBOOKS: { when: RegExp; moves: Move[] }[] = [
  {
    // Launching a coin, not building a product that shows coins.
    when: /\b(launch\w*|mint\w*|create|deploy)\b[^.]{0,30}\b(memecoin|meme coin|coin|token)s?\b|\b(memecoin|meme coin|coin|token) launch\b/,
    moves: [
      { move: "Open the coin's site and click every link (X, Telegram, chart, buy link, contract address); fix what is broken", who: "agent", value: 5, effort: 1, why: "A dead link on launch day loses buyers" },
      { move: "Research the launch venue: Pump.fun, Axiom and a custom launcher, compared on fees, audience and curve; recommend one with reasons", who: "agent", value: 5, effort: 2, why: "The venue decides who sees the coin first" },
      { move: "Find 10 communities and 10 KOLs that fit the coin, with size, price and how to reach each", who: "agent", value: 4, effort: 2, why: "Reach comes from people who already have the audience" },
      { move: "Draft outreach for each community and KOL, and the launch-day posts (drafted, not sent)", who: "agent", value: 4, effort: 2, why: "Ready to go the moment the user says yes" },
      { move: "Pick the venue and approve the launch fee", who: "user", value: 5, effort: 1, why: "Spending money needs the user's yes" },
      { move: "Connect the launch wallet in your own browser (never share a seed phrase)", who: "user", value: 5, effort: 1, why: "Only the user can sign" },
      { move: "Approve the outreach drafts before anything is sent", who: "user", value: 4, effort: 1, why: "Public messages need the user's yes" },
    ],
  },
  {
    when: /\b(launch|marketing|promot\w*|users|growth|audience|product hunt)\b/,
    moves: [
      { move: "Check the site and every link, signup and checkout path end to end; fix what is broken", who: "agent", value: 5, effort: 1, why: "Traffic to a broken path is wasted", done: /\b(e2e|end to end|every link|sitemap pages?|signup and checkout|checkout path)\b/, fresh: 24 },
      { move: "List the 5 channels where the audience already is, with how each is reached", who: "agent", value: 4, effort: 2, why: "Effort goes where the people are", done: /\b(channels?|directories|directory submissions|registr(?:y|ies)|launch places)\b/, fresh: 24 * 14 },
      { move: "Draft the posts and messages for the top channel (drafted, not sent)", who: "agent", value: 4, effort: 2, why: "Ready the moment the user says yes", done: /\b(drafted|drafts?)\b.{0,60}\b(posts?|messages?|x|reddit)\b|\b(posts?|x|reddit)\b.{0,40}\bdrafts?\b/, fresh: 24 * 7 },
      { move: "Set up tracking for signups by channel", who: "agent", value: 4, effort: 2, why: "Without a number there is no way to tell what worked", done: /\b(signups? by channel|channel tracking|tracking (?:signups|by channel))\b/, fresh: 24 * 90 },
      { move: "Approve the drafts before they go out", who: "user", value: 4, effort: 1, why: "Public posts need the user's yes", done: /\bdrafts?\b.{0,20}\bapproved\b|\bapproved\b.{0,20}\bdrafts?\b/, fresh: 24 * 7 },
    ],
  },
];

const PRODUCT_MOVES: Move[] = [
  { move: "Run the test suite and the build; fix whatever fails", who: "agent", value: 4, effort: 1, why: "Nothing else is safe on a red build" },
  { move: "Use the main flow end to end like a user and fix the first thing that is slow, broken or confusing", who: "agent", value: 4, effort: 2, why: "The main flow is where users leave" },
  { move: "Read the error logs from the last week and fix the most frequent error", who: "agent", value: 3, effort: 2, why: "Frequent errors cost the most users" },
];

/**
 * A project's moves ranked by value ÷ effort: what its runs left open, its
 * unsolved lessons, a key number to set up, then the standing moves for what
 * it is about. Moves only the user can make are kept apart to ask for at once.
 */
export function opportunitiesFor(project: string, runs: RunLike[], memories: Memory[], now: Date): Opportunity[] {
  const mine = runs.filter((run) => run.scope === project && !isCheckIn(run.goal) && !BARE_LOOP.test(run.goal.toLowerCase()));
  const moves: Move[] = [];
  const board = checkInFor(mine, [], memories.filter((memory) => memory.scope === project), now);
  const finished = mine.filter((run) => run.outcome === "done" && run.finished_at);
  for (const item of board.priorities) {
    if (item.state === "saved") continue;
    // A stopped request that a later run finished is not work: retrying it repeats what is done.
    if (item.state !== "traps" && coveredLater(item.what, item.since, finished)) continue;
    const age = now.getTime() - Date.parse(item.since ?? "");
    // An open run under 2 hours old is still being worked, most likely by the agent asking.
    if (item.state === "open" && age < 2 * 3600_000) continue;
    // A stopped request from a day or more ago that newer work has moved past is history, not a task.
    const doneSince = finished.filter((run) => Date.parse(run.finished_at ?? "") > Date.parse(item.since ?? "")).length;
    if (item.state !== "traps" && age > 24 * 3600_000 && doneSince > 0) continue;
    // Five finished runs since it stopped, whatever the hour: the user has moved on, so it is history too.
    if (item.state !== "traps" && item.state !== "open" && doneSince >= 5) continue;
    moves.push({
      move: item.state === "traps" ? item.what : `${item.state === "open" ? "Finish" : "Retry"}: ${item.what}`,
      who: "agent",
      value: item.state === "traps" ? 3 : 4,
      effort: 2,
      why: item.why,
    });
  }
  const about = mine.map((run) => run.goal.toLowerCase()).join(" ") + ` ${spaced(project)}`;
  if (keyNumbers(memories, project).length === 0) {
    moves.push({ move: "Pick the project's key number and set up tracking for it, then take the first reading", who: "agent", value: 5, effort: 2, why: "Every later move is judged by this number" });
  }
  const playbook = PLAYBOOKS.find((entry) => entry.when.test(about));
  const fresh = (move: Move) =>
    move.done !== undefined &&
    [
      ...finished.map((run) => ({ at: run.finished_at ?? run.started_at, text: `${run.goal} ${run.summary ?? ""}` })),
      ...memories.filter((memory) => memory.scope === project).map((memory) => ({ at: memory.created_at, text: memory.text })),
    ].some((entry) => now.getTime() - Date.parse(entry.at) <= (move.fresh ?? 24) * 3600_000 && move.done!.test(entry.text.toLowerCase()));
  moves.push(...(playbook ? playbook.moves : PRODUCT_MOVES).filter((move) => !fresh(move)));
  const seen = new Set<string>();
  return moves
    .filter((move) => (seen.has(move.move) ? false : (seen.add(move.move), true)))
    .sort((a, b) => b.value / b.effort - a.value / a.effort)
    .slice(0, 10)
    .map((move, index) => ({ rank: index + 1, move: move.move, who: move.who, value: move.value, effort: move.effort }));
}

const LOOP_STOP = new Set("the and for with that this from into what when where which your their have will would should could about make more work also then just like them they need want keep going please really all things stuff".split(" "));
const contentWords = (text: string) => new Set(text.toLowerCase().replace(/[^a-z0-9 ]+/g, " ").split(/\s+/).filter((word) => word.length >= 4 && !LOOP_STOP.has(word)));

/** True when a run finished after `since` shares at least half of the item's content words. */
function coveredLater(what: string, since: string | undefined, finished: RunLike[]): boolean {
  const words = contentWords(what);
  if (words.size === 0) return false;
  const after = since ? Date.parse(since) : 0;
  return finished.some((run) => {
    if (Date.parse(run.finished_at ?? run.started_at) <= after) return false;
    const theirs = contentWords(`${run.goal} ${run.summary ?? ""}`);
    let shared = 0;
    // A typo glued to a word ("etact" for "tact") still counts: one word inside the other, at most two letters apart.
    const near = (word: string) => theirs.has(word) || [...theirs].some((other) => Math.abs(word.length - other.length) <= 2 && (word.includes(other) || other.includes(word)));
    for (const word of words) if (near(word)) shared++;
    return shared / words.size >= 0.5;
  });
}

export const LOOP_ROUTINE =
  "Do the top agent move, log it, take the next; never stop. Skip moves that move no number or that a recent run did. Ask for every user move once, at the start. Posts, spends and messages stay drafts until the user says yes.";
