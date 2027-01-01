import type { MissionKind } from "./mission";

/**
 * Work on software told without the usual word for it: "split checkout.js up, nothing should change"
 * is a refactor, "the export drops the last row" is a bug. Read only when the message names something
 * in software and shows a clear sign; in any doubt the reading it already had stands.
 */
export type WorkSort = "refactor" | "bugfix" | "faster" | "move" | "remove";

/** Code itself. */
const CODE =
  /\b(?:code|codebase|repo|functions?|methods?|class(?:es)?|modules?|components?|hooks?|helpers?|reducers?|handlers?|middleware|controllers?|constructor|callers?|imports?|exports|types|constants?|enum|css|sass|sql|ifs|switch statement|boilerplate|scripts?|parser|serializer|template function|src|base class|variables?|const|var|folder structure|\w+\.(?:tsx?|jsx?|py|go|rb|php|css|scss|sql|java|rs|vue|svelte))\b|\b[a-z]+[A-Z]\w+\b|\w\(\)/;
/** What people see and use of a product. */
const PRODUCT =
  /\b(?:web ?site|site|web ?page|pages?|apps?|web ?shop|online shop|check-?out|log ?in|sign ?up|sign ?in|buttons?|(?:contact|booking|order|signup) forms?|widget|banner|pop-?up|modal|drop ?down|toggle|cookies?|menu link|nav\w*|search (?:box|bar|results|on)|dashboard|settings?|preferences|admin|api|endpoints?|routes?|webhooks?|cron|jobs?|workers?|quer(?:y|ies)|database|db|server|lambda|docker|ci|pipeline|test suite|pytest|build|bundle|(?:csv|pdf|excel) (?:export|file)|export|integration|plugin|extension|onboarding|feature|dark mode|(?:confirmation|reset|order|welcome|notification) emails?|notifications?|inbox view|basket|cart|sitemap|theme|iphones?|android|safari|chrome|firefox|apple pay|paypal|klarna|stripe|stock count|double[- ]click|customers are (?:being )?charged|formula|spreadsheet|sheet|currency switcher|carousel|slider|live chat|chat bubble|game)\b/;
const EVERYDAY = /\b(?:recipe|squash|chocolate|shirt|wine|ants|coffee|milk|train|flight|kids?|garden|dog|cat|car|letter|essay|poem|story|homework|headaches?|landlord|flat|house)\b/;

const SAME =
  /\b(?:same (?:results?|outputs?|answers?|behaviou?r|thing)|(?:nothing|no(?:body| ?one)?|not)\b[^.;!?\n]{0,45}\b(?:should|must|may|can|will)?\s*(?:look|act(?!ual)|respond|change|behave|notice)\w*(?: \w+){0,3} ?(?:different(?:ly)?)?|no (?:logic|behaviou?r|functional|visible|visual)\w* (?:changes?|difference)|zero changes?|behaviou?r as is|as is|identical|look the same|byte for byte|word for word|pass untouched|nothing functional|like before|exactly the same|shouldn'?t notice)\b/;
const RESHAPE =
  /\b(?:split|break(?:ing)? up|collapse|flatten|factor|extract|pull|untangle|introduce|swap|replace|rename|move|put|share|merge|unify|convert|strip|bin|delete|drop|get rid of|use|make|tidy|keep one)\b/;
/** Said this way, it is a refactor with no promise needed. */
const CLEARLY =
  /\b(?:magic numbers?|nested ifs|early returns?|copy[- ]?pasted|near copies|(?:two|three|four|five|several|many|\d+) copies|duplicated? (?:code|logic|helpers?)|same boilerplate|factor (?:that|it|this) out|circular import|unused (?:exports?|imports?|variables?|functions?|css|styles?|rules)|commented[- ]out|nobody calls|no callers|dead (?:else )?branch|(?:rules|styles|code) nothing uses|dependency injection|update (?:the|all|its) callers|\d+ line function|base class)\b/;
const SPLIT_CODE = /\b(?:split|break up)\b[^.;!?\n]{0,40}\b(?:\w+\.(?:tsx?|jsx?|py|go|rb|php|css|java|rs)|class|function|module|component|service|file)\b/;

const FAULT =
  /\b(?:returns? (?:nothing|zero|the wrong|an empty)|returning (?:nothing|zero)|drops? the (?:last|first)|(?:charged|sent|ran|runs|run|went through|fires?|submitted|prints?|counted) twice|get(?:s|ting)? rejected|(?:is|are|keeps?|started) (?:crashing|flashing|flickering|disappearing)|can'?t be (?:scrolled|clicked|closed|opened|submitted|selected)|stopped (?:going|sending|working|loading|syncing|showing|updating|arriving)|vanished|disappeared|(?:is|are|went) missing|goes? negative|off by (?:a|one)|jumps back|loops back|flashes|nothing (?:arrives|happens|shows up|loads)|broke\b|is still (?:listing|showing|sending)|(?:has|have) been red|get it green|needs? to be a 40\d|show(?:s|ing)? (?:as \S+|in dollars|sold out)|must have missed|does not exist)\b/;
/** Parts of a screen, and the ways one looks broken. */
const ON_SCREEN =
  /\b(?:header|nav\w*|menu|logo|buttons?|modal|dialog|pop-?up|drop ?down|footer|side ?bar|text|heading|title|labels?|icons?|images?|cards?|hero|table|columns?|form|fields?|inputs?|banner|gallery|carousel|tooltip|tabs?|page|screen|layout|badge|avatar|spinner|dates?|prices?|totals?)\b/;
const LOOKS_BROKEN =
  /\b(?:overlap(?:s|ping)?|(?:is|are|gets?|getting|being) (?:cut off|cropped|clipped|squashed|stretched|misaligned|unreadable|hidden (?:behind|under)|covered by|pushed off)|runs? off|spills? (?:out|over)|overflows?|falls? off|sticks? out|cover(?:s|ing) (?:the|up)\b|(?:opens?|shows?|sits?|goes|appears?) (?:behind|underneath|off[- ]?screen)|floats? in the middle|(?:shows?|says?|reads?|displays?)(?: up)?(?: as| dear| hello| hi)? (?:nan|undefined|null|\[object object\]))(?!\w)/;
const NOT_A_SCREEN = /\b(?:print\w*|flyers?|posters?|slides?|deck|photoshop|canva|figma|business cards?|t-?shirts?|schedules?|calendars?|meetings?|wall|room|desk)\b/;

const NEW_THING = /^\W*(?:(?:please|can you|could you|i want you to|let'?s) )?(?:add|build|create|make (?:me |us )?an?|write|design|implement|generate|draft|plan)\b/;
/** A question to be answered, with no order to fix anything. */
const ONLY_ASKS = /^\W*(?:why|what|how (?:do|does|can|is|to|much|many)|when|where|who|which|is|are|does|do|should)\b/;
const ORDERS = /\b(?:fix|repair|sort (?:it|this|asap)|sorting|stop it|put it right|patch\w*|get it (?:working|green)|make (?:sure|it)|speed|remove|bring it|cut|get (?:it|that) down)\b/;

const SLOW =
  /\b(?:takes? (?:\w+ ){0,3}\d+ ?(?:ms|s|secs?|seconds?|min(?:ute)?s?|hours?|hrs?)\b|\d+ ?(?:s|secs?|seconds?|min(?:ute)?s?|hours?)\b[^.;!?\n]{0,30}\b(?:to (?:load|open|run|finish|recalculate))|speed (?:it|this|that|them|up)|(?:feels?|is|are|so|too|really) (?:slow|sluggish|laggy)|lags?\b|cold starts?|p9[59]|get (?:it|that) (?:\w+ )?down|run them concurrently|n\+1|(?:opens?|loads?|go) quicker|make it snappy|round trip per row|drops to \d+ ?fps)/;
const WANTS_FAST = /\b(?:speed|faster|quicker|snappy|under \d|get (?:it|that) (?:\w+ )?down|down|bring it|smooth|cut|trim|batch|cache|concurrently|grumbling|i'?d like|want|unusable|can it be)\b/;

const TECH =
  "(?:postgres\\w*|mysql|sqlite|mongo\\w*|aurora|redis|firebase|supabase|prisma|drizzle|hono|express|fastify|flask|fastapi|django|rails|laravel|php|node|deno|bun|npm|pnpm|yarn|jest|vitest|webpack|vite|sass|tailwind|bootstrap|jquery|react|vue|svelte|angular|next\\.?js|astro|remix|wordpress|woocommerce|shopify|wix|squarespace|redux|zustand|typescript|javascript|python|rust|go|golang|kotlin|swift|objective-c|java|electron|tauri|heroku|fly|vercel|netlify|cloudflare|railway|aws|gcp|azure|kubernetes|docker|jenkins|github actions|gitlab|github|mailchimp|resend|sendgrid|the app router|s3|cloud storage|trpc|graphql|rest)";
const MOVES = [
  new RegExp(`\\b(?:(?<!on )port(?! \\d)|convert|migrat\\w+|mov(?:e|ing)|switch\\w*|translate|rewrite|rebuild|turn|shift|chang(?:e|ing)|swap|get|take|put)\\b[^;!?\\n]{0,70}?\\b(?:to|into|in|onto|over to|out for|on|for|with) (?:plain |a |the |managed )?${TECH}\\b`),
  new RegExp(`\\b${TECH}(?: \\S+)? to ${TECH}\\b`),
  new RegExp(`\\boff (?:of )?(?:my |our |the )?(?:old )?${TECH} and (?:onto|to|into|put it on)\\b`),
];

const REMOVES =
  /(?:^|[.;,!?\n] ?|\b(?:and|then|so|please|just|can you|could you|let'?s) )(?:remove|delete|drop|get rid of|take (?:out|(?:the|that|this|those) [^.;,!?\n]{1,50}?\b(?:off|out|down)\b)|strip (?:out|the)|rip (?:it|out)|kill|unhook|pull the|sunset|turn off and delete)\b|\b(?:needs to go|rip it out|off the (?:site|shop|app) (?:entirely|completely)|back the feature out|remove that option)\b/;
/** Taking these away changes nothing for anyone. */
const NO_EFFECT = /\b(?:dead|unused|nobody calls|nothing uses|no callers|commented[- ]out|duplicat\w*|copies|console|comments? from the code|hasn'?t been called|users? from|rows?|duplicates|background|stain|spaces|from the (?:list|text|photo|image|picture|string|array))\b/;

/** The words were taken back, the thing is swapped for another, or it is only a limit. */
const NOT_REMOVED =
  /\b(?:wait|no|actually|sorry)\b[^.;!?\n]{0,12}\b(?:don'?t|do not|keep)\b|\b(?:replace|add|into|swap|put (?:it|them)|any types|flash|flicker\w*|errors?|bugs?|lag)\b|\b(?:before you|without|never|don'?t|do not|not to)\b[^.;!?\n]{0,30}\b(?:remove|delete|drop|kill)\b/;
/** Thinking about it, or asking what it would take. */
const ONLY_THINKS = /\b(?:estimate|how (?:much|long|hard)|thinking (?:maybe|about|of)|should (?:we|i)|don'?t write code|worth it)\b/;

/** "Make the hero overlap the nav", "the header should overlap the hero": the look is asked for. */
const MEANT_TO = /\b(?:(?:make|let|have) (?:the|my|our|this|that|these|those|it)\b[^.;,!?\n]{0,40}? |(?:should|must|want\w* [^.;,!?\n]{0,40}?to) )(?:overlap|overflow|stick out|run off|spill over|cover)\b/;

/** "The menu overlaps the logo": something on a screen that looks broken. */
const brokenScreen = (text: string) => !MEANT_TO.test(text) && ON_SCREEN.test(text) && LOOKS_BROKEN.test(text) && !NOT_A_SCREEN.test(text) && !/\b(?:(?:just|only) (?:tell|explain|say)|(?:don'?t|do not|without) (?:chang|touch|edit)\w* any)\b/.test(text);

/** The sort of software work a message asks for, when a clear sign says so. */
export function workSort(request: string): WorkSort | undefined {
  const plain = request.replace(/[‘’]/g, "'");
  const text = plain.toLowerCase();
  const code = CODE.test(plain) || CODE.test(text);
  const screen = brokenScreen(text);
  if (!code && !screen && !PRODUCT.test(text)) return undefined;
  if (EVERYDAY.test(text) || NEW_THING.test(text)) return undefined;
  if (ONLY_ASKS.test(text) && !ORDERS.test(text)) return undefined;
  if (ONLY_THINKS.test(text)) return undefined;
  if (screen) return "bugfix";
  const moves = MOVES.some((pattern) => pattern.test(text)) && !/\b(?:add|install|export|deploy|push|connect|send|save|backup|class(?:es)?|callbacks?)\b/.test(text);
  if (moves) return "move";
  if (SLOW.test(text) && WANTS_FAST.test(text)) return "faster";
  if (code && (CLEARLY.test(text) || SPLIT_CODE.test(text) || (SAME.test(text) && RESHAPE.test(text)))) return "refactor";
  if (REMOVES.test(text) && !NO_EFFECT.test(text) && !NOT_REMOVED.test(text) && !FAULT.test(text)) return "remove";
  return FAULT.test(text.replace(/\b(?:when|if|unless) [^.,;!?\n]*/g, (part) => (/\b(?:returns?|twice|the last)\b/.test(part) ? part : " "))) ? "bugfix" : undefined;
}

/** Kinds that say little about the work, or are often a wrong guess for a refactor. */
const LOOSE: readonly MissionKind[] = ["general", "feature", "build"];

/** The kind of a request, once more, for work told without its usual word. */
export function settleWork(kind: MissionKind, request: string): MissionKind {
  // "Fix that" alone reads as improving a page. With a broken layout in it, it is a bug, and has no number to measure first.
  const fault = kind === "improve" && brokenScreen(request.toLowerCase()) && !/\b(?:improv\w*|better|polish|nicer|modern|conversion|convert\w*|faster|clean(?:er)?|audit|review)\b/i.test(request);
  if (!LOOSE.includes(kind) && !fault) return kind;
  const sort = workSort(request);
  // "No commented out code please, add pagination": the feature is the job.
  if (sort === "refactor" && /\b(?:add|build)\b/.test(request.toLowerCase())) return kind;
  return sort === "refactor" || sort === "bugfix" ? sort : kind;
}
