import { DESIGN_RESEARCH, DESIGN_STOP, usesDesignReferences } from "./prompts/design-directions";
import { optimizePrompt } from "./prompts/optimize";
/**
 * The hand-off from a spoken or typed goal to the agent the user already has.
 * Tact runs inside that agent, so "go" means: open it with the goal and the
 * instruction to run it through Tact until it is done.
 */

export const GO_MAX = 1500;

/** The goals offered as one-tap examples on /go. */
export const GO_EXAMPLES = [
  "Get my first 100 paying customers for my app",
  "Compare SQLite and Postgres for a small offline app",
  "Do the marketing for my launch on X, LinkedIn and Reddit",
] as const;

/** What the agent receives: the goal, run through Tact, without stopping. */
export function goPrompt(goal: string): string {
  const text = goal.replace(/\s+/g, " ").trim().slice(0, GO_MAX);
  const result = optimizePrompt(text);
  const direction = result.kind === "Proposals" ? DESIGN_STOP
    : result.kind === "References" ? DESIGN_RESEARCH
    : result.kind === "Question" ? "Answer directly in one pass."
    : result.kind === "Rewrite" ? "Rewrite only. Leave the embedded task untouched."
    : result.kind === "Draft" ? "Return checked drafts only. Leave them unpublished and unscheduled."
    : "Follow the returned checks, respect my boundaries and finish with evidence.";
  return `Use Tact for this. Call start with my goal. ${direction}\n\nMy goal: ${text}`;
}

/** Opens a new Claude chat with the prompt filled in. Tact must be added as a connector in Claude. */
export function claudeLink(prompt: string): string {
  return `https://claude.ai/new?q=${encodeURIComponent(prompt)}`;
}

/** Opens ChatGPT with the prompt filled in. Tact must be connected there as an app. */
export function chatgptLink(prompt: string): string {
  return `https://chatgpt.com/?q=${encodeURIComponent(prompt)}`;
}

/** The same prompt as a Claude Code terminal command, quoted for a POSIX shell. */
export function claudeCodeCommand(prompt: string): string {
  return `claude '${prompt.replace(/'/g, `'\\''`)}'`;
}

/**
 * A goal that names a result to reach (customers, money, an audience) or asks
 * for marketing is not a thing to build, even when it mentions "my app". The
 * mission planner gives both their own plan. These patterns follow its two
 * rules closely enough for a preview and stay out of the way of real product
 * work: a page, a list of things to make, a request that opens with a coding
 * verb, or a lookup such as "get 100 users from the database".
 */
const PAGE = /\b(?:landing|pages?|sites?|website|homepage|waitlist|portfolio|shop|storefront)\b/;
const LIST_TO_MAKE =
  /\b(?:think of|come up with|brainstorm|add|build|write|create|make|design|list|more)\b[^.!?]{0,160}\b(?:features?|skills?|skill packs?|tools?|templates?|ideas|guides?|prompts?|rules)\b/;
const NOT_A_LOOKUP = "(?! (?:from|by|where|whose)\\b)";
const REACH = new RegExp(
  "\\b(?:trad(?:e|ing) (?:crypto|stocks?|memecoins?|meme coins?|options|forex|for me)|(?:crypto|memecoin|meme coin|stock|options|forex) trading" +
    "|make (?:me )?money|earn (?:me )?(?:money|\\$?\\d)" +
    `|(?:get|reach|hit) (?:me |us )?(?:to )?(?:\\d[\\d,k]*|(?:my|our) first \\d*) ?(?:\\w+ )?(?:users|customers|followers|subscribers|sales|signups|dollars)${NOT_A_LOOKUP}` +
    "|grow (?:it|my \\w+|the \\w+) to \\$?\\d|passive income|side income)",
);
const MARKETING = new RegExp(
  `\\b(?:marketing|market (?:it|this)|promot(?:e|es|ing|ion)|get (?:users|customers|signups)${NOT_A_LOOKUP}|get the word out` +
    "|grow (?:the )?(?:audience|user base)|go viral|campaigns?|paid ads|ad spend)\\b",
);
const OPENERS =
  /^(?:(?:please|pls|kindly|hey|hi|hello|ok|okay|so|now|next|then|also|and|just|basically|um+|uh+|tact)[\s,.!:;]+|(?:can|could|would|will) (?:you|we) |i(?: would|'d)? (?:need|want|like)(?: you)? to |(?:we|you) (?:need to|should|have to|want to) |help me (?:to )?|let's )+/;
const CODING_VERB =
  /^(?:add|implement|support|introduce|enable|set ?up|wire up|hook up|fix|debug|repair|troubleshoot|diagnose|refactor|clean ?up|tidy|simplify|restructure|reorgani[sz]e|deploy|redeploy|roll ?back|provision|configure|upgrade|bump|rotate)\b/;
const MAKING_VERB =
  /^(?:build|create|make(?! (?:me )?money\b)|write|generate|scaffold|improve|extend|update|change|modify|rework|rewrite|convert|port|migrate|replace|remove|delete|drop|move|switch|rename|extract|inline|consolidate|optimi[sz]e|speed up|profile|review|audit|test)\b/;
const CODE_THING =
  /\b(?:code|codebase|functions?|methods?|class(?:es)?|modules?|api|endpoints?|quer(?:y|ies)|sql|database|db|schema|server|backend|scripts?|cli|components?|hooks?|handlers?|middleware|webhooks?|services?|workers?|parser|library|packages?|sdk|commands?|bot|plugins?|extensions?|helpers?|repo|repository|files?|cache|bundle|tests?|ci)\b/;

/** "outcome" for a number to reach, "marketing" for marketing work, null for everything else. */
export function outcomeKind(goal: string): "outcome" | "marketing" | null {
  const text = goal.toLowerCase().replace(/[\u2018\u2019]/g, "'").replace(/\s+/g, " ").trim();
  if (PAGE.test(text) || LIST_TO_MAKE.test(text)) return null;
  const lead = text.replace(OPENERS, "");
  if (CODING_VERB.test(lead) || (MAKING_VERB.test(lead) && CODE_THING.test(text))) return null;
  return REACH.test(text) ? "outcome" : MARKETING.test(text) ? "marketing" : null;
}

/** How to work and how to check, in the two sentences each that a prompt carries. Modelled on the mission plans for these goals. */
export const GO_RECIPES = {
  outcome: [
    "Research how people reach a goal like this and keep only what several independent sources agree on. Write the plan as rules with numbers, one success measure and a stop rule.",
    "Run it small first and log each action with its reason. Ask me before anything is posted, sent or paid for, then report the result against the success measure.",
  ],
  marketing: [
    "Name the audience, the offer and one measurable action for each channel. Draft two variants for each channel that change one thing and keep the same call to action.",
    "Leave every draft unpublished until I approve the exact text, the place it goes and the spend limit. Report drafts, approved items and confirmed posts separately, with the numbers and where they came from.",
  ],
} as const;

/**
 * The prompt to paste into an agent that does not have Tact connected. It is
 * the optimized prompt, except that one ask about an outcome or marketing gets
 * the recipe for that work in place of the coding or general one. A message
 * with several asks keeps its numbered jobs and their check.
 */
export function standalonePrompt(goal: string): string {
  const result = optimizePrompt(goal);
  const severalAsks = "jobs" in result && Boolean(result.jobs);
  const swappable = (result.kind === "Code" || result.kind === "Task") && !severalAsks && !usesDesignReferences(goal);
  const kind = swappable ? outcomeKind(goal) : null;
  if (!kind) return result.prompt;
  // A spoken message is already laid out as goal, limits and details: keep that layout and add the recipe after it.
  const ask = "reading" in result && result.reading ? optimizePrompt(goal, "brief").prompt : result.goal;
  return [ask, ...GO_RECIPES[kind]].join("\n\n");
}
