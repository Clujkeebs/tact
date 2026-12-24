import type { MissionKind } from "./mission";

/**
 * Whether a request that names a page or a site is about making it or how it looks.
 * "Page", "site" and "shop" turn up in every kind of request: "check whether the site is up",
 * "10 results per page", "write a letter, one page". None of those is design work.
 */

const PAGE = String.raw`(?:landing(?:[- ]?pages?)?|(?:web|home)[- ]?pages?|pages?|(?:web)?sites?|hero|dashboards?|portfolio|storefront|online (?:shop|store)|shop|ui|screens?|waitlist)`;

/** The word "page" as an amount, a length or a part of a book. */
const NOT_A_PAGE =
  /\b(?:per|each|every single|\d+ (?:[a-z]+ )?a) page(?= ?(?:$|[,.;!?]|is enough|limit|max))|\bpage (?:size|sizes|numbers?|turns?|turning|breaks?|count|limit|views?)\b|\b(?:in |on |to |about |max(?:imum)? |under |only |just |fit on |keep it to )+(?:one|a single|1|two|2|half a|\d+) (?:a4 )?pages?\b(?! (?:web)?site\b)|(?<=[,;] ?)(?:one|a single|1|two|2|half a|\d+) (?:a4 )?pages?(?: max| long)?(?=\s*(?:$|[,.;!?]))|\bscreen time\b|\b(?:phone|lock) screens?\b/g;
const WRITTEN =
  /^(?:(?:please|can you|could you|help me|hello|i need to|i want to) )*(?:write|draft|type up|word) (?:me )?(?:an? |the |my |our )?(?:[\w'’-]+ ){0,3}?(?:letter|essay|poem|speech|eulogy|toast|memo|cover letter|explainer|cv|resume)\b(?! (?:page|template|generator|builder|component|form|app))/;
/** Any piece of writing whose length is given in pages: "a worksheet, one page", "make my cv fit on one page". */
const PAGES_LONG = /\b(?:one|a single|1|two|2|half a|\d+) (?:a4 )?pages?\b(?! (?:web)?(?:site|app|checkout|application)\b)/;
const PAPER = /\b(?:letter|essay|poem|speech|cv|resume|cover letter|explainer|summary|summari[sz]e|memo|handout|worksheet|eulogy|toast|app idea|one[- ]pager)\b/;
const LOOK = /\b(?:looks?|looking|ugly|dated|modern\w*|nicer|boring|pretty|prettier|cleaner|clearer|simpler|layout|redesign\w*|restyle\w*|revamp\w*|redo|remix|spruce|polish\w*|easier to (?:read|use|scan|find)|(?:on|for) (?:phones?|mobile)|responsive|dark (?:mode|theme)|light mode|colou?rs?|fonts?|typography|spacing|padding|margins?|align\w*|accessib\w*|contrast|animat\w*|hero|bigger|smaller|clutter\w*|design\w*|styl(?:e|ed|ing)|theme|template|audit_page|grade|empty|spin|3d|scroll\w*|generic|cheap|eye[- ]catching|grabbing|pop|facelift|rebrand\w*|elegant|awful|meh|nice (?:web ?)?(?:page|site)|way too much|visual\w*|backgrounds?|social proof|roast|sections?|white space|banner|too (?:dark|light|bright|small|big|busy|plain|long|many)|hard(?:er)? to (?:read|use|scan|find)|scares?|confus\w*|trust\w*|(?:site|website|page) feels?|feels? (?:generic|cheap|old|flat|cold|busy))\b/;
const MAKES = new RegExp(String.raw`\b(?:build|create|make(?! sure)|design|redo|rebuild|code|mock up|spin up|remake|clone|need|want|launch|set up|write|generate|start|do|plan|prototype|wireframe|sketch|add an?|just an?|put together|put up|throw together|rebuild|same)\b(?: (?:me|us|new|single))?[^.,;:!?]{0,60}?\b${PAGE}\b`);
/** The page is where the work happens, not what is made: "add a filter to the menu page", "the wrong total on the orders page". */
const ON_PAGE = new RegExp(String.raw`\b(?:on|to|in|into|from|across|for|of|at|inside) (?:the |my |our |this |that |your |a |every |all )*(?:[\w'’-]+ ){0,3}?${PAGE}\b`);
const NAMED_ONLY = new RegExp(String.raw`^(?:an? |my |our |the |new )*(?:[\w'’&-]+ ){0,5}?(?:[\w-]*landing[\w-]*|${PAGE})(?:(?: (?:for|about|with|that|where|to) |[,.] ?).{2,200})?$`);
const STARTS_WITH_VERB = /^(?:please |can you |could you |just )*(?:add|check|fix|update|change|rename|remove|delete|publish|back ?up|convert|replace|shorten|put|move|test|deploy|host|find|show|warn|set|write|translate|copy|save|share|send|hide|link|scrape|monitor|protect|secure|speed)\b/;

const bare = (text: string) => text.toLowerCase().replace(/[‘’]/g, "'").replace(NOT_A_PAGE, " ").replace(/\s+/g, " ").trim();

/** What a request that names a page is about when it is not about making the page or how it looks. */
const SOMETHING_ELSE: RegExp[] = [
  // One small edit to what is there, or one part put in or taken out.
  /^(?:(?:please|pls|just|also|now|ok|okay|hey|so|can (?:you|u)|could you|go ahead and|i want (?:you )?to|we need to|i need to|dont|don't) )*(?:add|change|update|replace|remove|delete|rename|correct|put|move|swap|hide|show|insert|take|set|reduce|increase|shorten|stop|undo|revert|connect|integrate|embed|translate|localise|localize|convert|migrate|split|warn|publish|deploy|host|scrape|test|analy[sz]e|monitor|protect|secure|cut|use|let|allow|raise|get)\b/,
  /\b(?:typos?|spell(?:ing|ed|t)?|grammar|translat\w*|broken links?|dead links?|links? (?:is|are)|check the links|footer still links)\b/,
  // Found, measured, reached, hosted.
  /\b(?:seo|google|index(?:ed|ing)?|rank(?:s|ed|ing)?|traffic|visits?|visitors?|bounce|sign[- ]?ups?|leads|sales|conversions?|analytics|lighthouse|pixel|uptime|domain|dns|hosting|host|server|ssl|https|backup|bad gateway|cookies?|captcha|passwords?)\b/,
  /\b(?:slow(?:ly)?|speed|load(?:s|ing)?|seconds?|performance|faster|offline|cach\w*)\b/,
  // Something that does not work, or the code behind it.
  /\b(?:bug|error|errors|crash\w*|broken|blank|wrong|missing|undefined|nan|null|404s?|500s?|leaks?|doesn't|doesnt|isn't|isnt|won't|wont|stuck|fails?|failed|blurry|jumps?|twice|outdated|yesterday's|instead of|rerenders?|unmounts?|spins)\b/,
  /\b(?:quer(?:y|ies)|api|endpoint|database|schema|typescript|javascript|react|css|html|component|components|branch|auth|permissions?|token|scraper|repo|compile|pagination|results|csv|pdf|export|validation|dialog|autosaves?)\b/,
  /\b(?:prices?|address|phone number|opening hours|hours|stock|refund|returns|deliver(?:y|ies)|closed|policy) (?:is|are|on|from|to|in|until|there)\b/,
  // Words asked for, not a page; a stated gap; safety.
  /\b(?:write|draft|print|post|read|explain) (?:me )?(?:an? |the |our |my |on |this |out )?(?:[\w'’-]+ ){0,3}?(?:description|text|bio|guide|complaint|toast|agenda|poster|copy|button text|labels|linkedin|website|faq|status)\b|\bcopy\b|\b(?:hacked|secure|security|malware)\b/,
  /\b(?:has|have|there(?:'s|s| is| are)?|with) (?:no|two|three)\b|\bshows? (?:the |last|an? |no )|\b(?:put|add|change|fix|update) (?:it|that|this|them)\b|\bout of date\b|\bsay different\b|\bnobody clicks\b/,
  // A page that is not a web page, or a word that only looks like one.
  /\b(?:per page|page (?:size|limit|\d+)|page (?:my|the|a|through|anyone|me)|landing (?:at|in|on)\b|building site|job site|same page|page (?:on|over)\b|facebook page|(?:one|1|two|2) page (?:brief|summary)|camp ?site|site (?:visit|safety|manager)|on[- ]site|screen time|the big screen|screen reader|yearbook|proposal|contract|email|newsletter|flyer|letter|cv|resume for)\b/,
  /\b(?:until (?:it is|it's|its) done|dont stop until|don't stop until|busiest day)\b/,
];

/** The whole page is the job, with no one thing on it named: "audit my homepage", "clean up the site", "website feedback please". */
const WHOLE_PAGE = new RegExp(String.raw`\b(?:audit|review|critique|improve|clean up|tidy up|rework|fix(?: up)?|update|check|look at|work on|ship|grade|rate) (?:the |my |our |this |that |your )*(?:[\w'’-]+ ){0,2}?${PAGE}(?=\s*(?:$|[,.;:!?]|https?:|and |but |for me|until |today|now|please|then ))|\b${PAGE} (?:feedback|review|audit|critique)\b`);

/** True when a page is made, redesigned or graded, so the audit_page grade measures the work. */
export function pageIsTheWork(request: string, kind: MissionKind): boolean {
  const text = bare(request);
  if (kind === "redesign") return !/\bre-?design (?:the |our |my |this )?(?:[\w-]+ ){0,2}?(?:database|schema|api|architecture|data model|endpoints?)\b/.test(text);
  if (new RegExp(String.raw`\b${PAGE}\b|landing`).test(text) === false) return kind === "improve" && LOOK.test(text);
  if (/\bseo\b/.test(text) && !LOOK.test(text)) return false;
  if (LOOK.test(text) || (WHOLE_PAGE.test(text) && !STATUS.test(text) && !/\b(?:typos?|spelling|grammar|links?|prices|bug|error|speed|seconds)\b/.test(text))) return true;
  if (NAMED_ONLY.test(text) && !STARTS_WITH_VERB.test(text)) return true;
  if (/\b(?:build|make|design|rebuild) (?:it|this|that|one) (?:as|in|with|properly|again|from scratch)\b|\b(?:turn|convert|make) .{2,60} into an? (?:[\w-]+ ){0,3}?(?:page|site|website|homepage)\b|\bwall of text\b|\b(?:some )?life to\b/.test(text)) return true;
  const made = MAKES.exec(text);
  if (made && !ON_PAGE.test(made[0])) return true;
  // Any doubt keeps the grade: it goes only when the request plainly is something else.
  return !SOMETHING_ELSE.some((pattern) => pattern.test(text));
}

/** Something on a page or a site that does not work. */
const DEFECT =
  /\b(?:is|are|was|keeps?|isn't|aren't|not) (?:\w+ )?(?:broken|down|stuck|clickable|janky|frozen|offline|crashing)\b|\bshows? (?:the |a |an |me the )?wrong\b|\b(?:has|have|with) an? (?:xss|security|sql injection)\b|\b(?:logs?|logging|kicks?|signs?) (?:people|me|users|you|us|them|everyone|customers) out\b|\b(?:get|gets|getting|got|being) logged out\b|\b(?:doesn'?t|does not|won'?t|wont|don'?t) refresh (?:when|after|on)\b|\bwon'?t refresh$|\b(?:loses?|losing|lost|forgets?|disappears?|vanish\w*|resets?|clears?|cleared) .{0,40}\b(?:on|after|when) (?:a |every |i |you |they |page )*refresh\w*|\b(?:is|are|gets?) (?:lost|cleared|reset|gone|empty) (?:on|after|when)\b/;
const NEW_THING = /^(?:please |can you |could you )*(?:add|build|create|make|write|design|implement|warn)\b/;
const REFRESH_AS_DESIGN = /\b(?:redesign|remix|restyle|revamp|moderni[sz]e)\b|\brefresh (?:the |my |our |this )?(?:[\w-]+ ){0,2}(?:design|look|looks|site|website|homepage|landing|page|brand|branding|style|styling|layout|ui|logo|theme|colou?rs|copy|portfolio|storefront)\b(?! (?:token|button|speed))|\b(?:visual|design|brand|full|(?:web)?site|homepage|portfolio|look) refresh\b|\b(?:a|the) refresh\b(?! (?:token|button|rate|interval|every|doesn't|doesnt|of the (?:data|list|table|materiali)))/;
/** "Refresh" as loading again. Anything else keeps the design reading. */
const RELOADS =
  /\b(?:on|after|if they|if you|when i|when you|when they|when users|every time (?:i|they|you)|page|before|without a?|a|dont|don't|doesnt|doesn't|didn't|wont|won't|not|auto|manual|daily|hourly|nightly|weekly|by itself) ?-?refresh(?:es|ing|ed)?(?=\s*(?:$|[,.;!?]|the (?:user|users|cart|filters?|whole|list|page|data)|drops|loses|clears|resets|logs|when|after|of the|and|every|by|button|or|it))|\brefresh(?:es|ing)? (?:the |an? |my |our |access )*(?:tokens?|page|list|table|data|cache|feed|button|rate|interval|session|materiali[sz]ed|query|wardrobe|resume|cv|whole list|browser)\b|\brefresh\b.*\bevery (?:\d+|few|minute|hour|day|second)|\brefresh(?:es)? (?:by itself|automatically|on its own|tokens?|buttons?)\b|\b(?:can't|cant|cannot|doesn't|doesnt|won't|wont|does not) refresh\b|\btoken\b/;
/** Work on the machine behind the site. */
const STATUS = /^(?:please |can you |could you )*(?:check|see|tell me|find out|test) (?:if|whether|that) (?:the |my |our )?[\w ]{0,20}(?:site|website|page|shop|homepage) (?:is|are|still)? ?(?:up|down|online|live|working|loads?|loading)\b|^is (?:the |my |our )?[\w ]{0,20}(?:site|website|shop) (?:up|down|online|live)\b/;
const RUNS_IT = /^(?:please |can you |could you )*(?:back ?up|publish|host|restore|take down|migrate|move) (?:the |my |our )?(?:[\w-]+ ){0,2}(?:site|website|shop|homepage)\b/;
/** Something to find out about a page or a site: "check the site for broken links", "list every page that mentions the old price". */
const FINDS_OUT =
  /^(?:please |pls |ok |okay |hey |now |just |also |can you |could you |i need to |i want (?:you )?to |go )*(?:check(?! with (?:me|us)\b)|double[- ]check|verify|confirm|see|find(?! (?:me )?(?:an? |some )?(?:[\w-]+ )?(?:templates?|inspiration|designs?|layouts?))|figure out|list|count|scan|crawl|search|look (?:for|up|into)|investigate|tell me|show me (?:which|what|every|all|how)|which|how many|why|test(?! drive))\b/;
/** Found out, and then something is made or restyled. */
const THEN_MAKES = /\b(?:and|then|,) (?:then |also )?(?:build|create|make|design|redesign|rebuild|write|add|improve|restyle)\b/;

/** True when a request that names a page or a site only wants something found out about it. */
export function findsOut(request: string): boolean {
  const text = request.toLowerCase().replace(/[‘’]/g, "'").replace(/\s+/g, " ").trim();
  return FINDS_OUT.test(text) && !THEN_MAKES.test(text) && !LOOK.test(text) && !WHOLE_PAGE.test(bare(text));
}

/** A working part put on a page: a feature, whatever page it lands on. */
const PART = /^(?:please |can you |could you |i want to |we need to )*(?:add|set ?up|install|connect|put) (?:an? |the |some |google |facebook |meta |my )*(?:[\w-]+ ){0,2}?(?:analytics|pixel|tag manager|chat ?(?:bot|widget)|live chat|pagination|filters?|search(?: bar| box)?|captcha|cookie banner|login|sign[- ]?in|export|webhooks?|api|payments?|stripe|checkout|no ?index tag|sitemap|redirects?)\b/;

/** The logo they already have, moved, resized or placed: "make the logo bigger", "put our logo on the invoice". No brand work in it. */
const LOGO_TWEAK =
  /^(?:please |pls |ok |now |just |also |can you |could you |i want (?:you )?to )*(?:(?:make|get) (?:the|our|my) logo (?:(?:a )?(?:bit|little|lot|much|slightly|way) )?(?:bigger|smaller|larger|wider|narrower|taller|shorter|clickable|cent(?:er|re)d|a link|link to|sit|line up|fit)\b|(?:move|cent(?:er|re)|align|shift|nudge|resize|shrink|enlarge|scale|hide|remove|put|place|add|link|crop|line up) (?:the|our|my) logo\b)|^(?:the|our|my) logo (?:is|looks|sits) (?:(?:way|a bit|a little|much|slightly) )?(?:too (?:big|small|large|wide|tall|high|low|close|far)|off[- ]?cent(?:er|re)|not cent(?:er|re)d|cut off|squashed|stretched|overlapping|covering|blurry|pixelated)\b/;
const BRAND_WORK = /\b(?:design\w*|redesign\w*|draw|new|rebrand\w*|brand\w*|identity|palette|wordmark|style guide|guidelines|ads?|creatives?|banners?|social cards?)\b/;

/** True when a request only moves, resizes or places the logo that is there. */
export function movesLogo(request: string): boolean {
  const text = request.toLowerCase().replace(/[‘’]/g, "'").replace(/\s+/g, " ").trim();
  return LOGO_TWEAK.test(text) && !BRAND_WORK.test(text);
}

/**
 * The kind of a request that was read as page work only because it names a page.
 * Changes it where the request says plainly what it is; any doubt keeps the first reading.
 */
export function settlePageKind(kind: MissionKind, request: string, onProject: boolean): MissionKind {
  const text = request.toLowerCase().replace(/[‘’]/g, "'").replace(/\s+/g, " ").trim();
  if (kind === "brand" && movesLogo(text)) return "general";
  if (kind !== "build" && kind !== "redesign") return kind;
  if (kind === "redesign" && (/\bvibe ?cod|\bai[- ](?:built|generated|made)|\blooks?\b|\bhumani[sz]e/.test(text) || REFRESH_AS_DESIGN.test(text) || !RELOADS.test(text))) return kind;
  if (DEFECT.test(text) && !/\b(?:stocks?|shares?|crypto|investment|pension) (?:\w+ )?(?:is|are) down\b/.test(text) && !NEW_THING.test(text)) return "bugfix";
  if (kind === "redesign" && /\brefresh/.test(text) && !NEW_THING.test(text) && /\brefresh button\b.*\b(?:doesn'?t|does not|spins|broken|won'?t|nothing)|\b(?:page |the |a )refresh (?:drops|loses|clears|resets|breaks|wipes)\b/.test(text)) return "bugfix";
  if (kind === "redesign") return /\brefresh/.test(text) ? (onProject ? "feature" : "general") : kind;
  if (STATUS.test(text)) return "general";
  if (RUNS_IT.test(text)) return "ops";
  if ((WRITTEN.test(text) || (PAPER.test(text) && PAGES_LONG.test(text))) && !new RegExp(String.raw`\b${PAGE}\b`).test(bare(text.replace(PAGES_LONG, " ")))) return "general";
  if (findsOut(text)) return "general";
  if (PART.test(text) && !LOOK.test(text)) return "feature";
  return kind;
}
