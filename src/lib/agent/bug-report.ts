/**
 * A bug told the way people tell it: "the login form submits twice when I press enter", "my changes disappear after
 * refresh". It gives no order and uses none of the words "bug", "fix" or "broken", so it used to be read as a page
 * to build or as nothing in particular. It says what a piece of software does, and that is not what it should do.
 */
const LEADS = "(?:(?:so|hey|ok(?:ay)?|hi|also|and|but|now|sometimes|for some reason|weird(?:ly)?|help|please help|not sure why|i think|looks like|it looks like|on (?:mobile|desktop|iphone|ios|android|safari|chrome|firefox|production|prod|staging|my phone)|(?:after|when|whenever|if|every time|once|since) [^,.!?]{2,60}),?\\s+)*";
const SUBJECT = new RegExp(
  `^${LEADS}(?:the|my|our|this|that|these|those|it|its|it's|i|we|users?|customers?|people|visitors|someone|some|all|every|nothing|images?|emails?|links?|buttons?|notifications?|videos?|clicking|pressing|typing|submitting|opening|scrolling|hovering|refreshing|uploading|logging|works?|cors|undefined|null|nan|uncaught|typeerror|[a-z]+ (?:is|are) (?:undefined|null|missing|not a function))\\b`,
);
const SOFTWARE =
  /\b(apps?|sites?|website|pages?|screens?|buttons?|forms?|modals?|dialogs?|menus?|nav(?:bar|igation)?|header|footer|sidebar|dropdowns?|spinners?|loaders?|images?|icons?|links?|emails?|notifications?|search|log(?:s|ged|ging)? ?(?:in|out|me)|login|logout|refresh\w*|reload\w*|render\w*|api|cors|functions?|quer(?:y|ies)|tables?|counts?|counter|totals?|dates?|timestamps?|inputs?|fields?|cursor|scroll\w*|click\w*|press(?:ing|ed)? \w+|browser|chrome|safari|firefox|mobile|iphone|android|production|prod|staging|locally|localhost|servers?|database|undefined|null|nan|use[A-Z]?effect|components?|hooks?|scripts?|files?|uploads?|downloads?|checkout|cart|payments?|charged|orders?|sessions?|tokens?|cookies?|cache|css|layout|popups?|tooltips?|animations?|toasts?|charts?|dashboard|settings|changes|accounts?|tabs?|lists?|rows?|\w+\.(?:js|ts|tsx|jsx|py|rb|go|php))\b/;
const DOUBLE = "(?:twice|two times|multiple times|more than once|again and again|over and over|in a loop)\\b(?! (?:a|an|per|every|each|daily|weekly|as)\\b)";
const SYMPTOM = new RegExp(
  [
    `\\b(?:submit|fire|run|render|send|load|call|charge|show|appear|trigger|save|post|insert|create|mount|log|print|execute|play)(?:s|es|ed)?\\b[^.!?]{0,24}\\b${DOUBLE}`,
    `\\b(?:sent|ran|charged|billed|called|saved|created|inserted|shown)\\b[^.!?]{0,24}\\b${DOUBLE}`,
    "\\b(?:goes|went|turns|turned|comes up|stays) (?:\\w+ )?(?:blank|white|black|grey|gray)\\b",
    "\\b(?:white|blank|black) screen\\b",
    "\\bkee?ps? (?:on )?(?:getting|logging|crashing|resetting|reloading|refreshing|failing|disappearing|showing|jumping|losing|throwing|asking|freezing|closing|disconnecting|spinning|loading|changing|redirecting|returning|sending|timing|re-?rendering)\\b",
    "\\b(?:disappear|vanish|flicker|jitter|overlap|overflow)(?:s|es|ed)?\\b",
    "\\b(?:gets?|is|are|getting) (?:cut off|hidden behind|stuck|duplicated|lost|wiped|overwritten|truncated|misaligned)\\b",
    "\\b(?:jumps?|resets?|closes?|reloads?|freezes|scrolls?) (?:\\w+ ){0,3}(?:when|whenever|after|on|every time|back to)\\b",
    "\\bnever (?:stops?|ends?|finishes|loads?|resolves?|arrives?|updates?|returns?|closes?|opens?|fires?|goes away|shows?)\\b",
    "\\b(?:is|are|went|gone|goes) missing\\b",
    "\\b(?:returns?|shows?|showing|displays?|creates?|has|there are) (?:\\w+ )?duplicates?\\b",
    "\\boff by (?:one|a|an|\\d)",
    "\\b(?:disabled|enabled|visible|hidden|empty|clickable|active|there|open) even (?:when|if|though|after)\\b",
    "\\bbut (?:not|nothing|it doesn't|it does not|it won't|fails?|breaks)\\b",
    "\\bis(?: not|n't) (?:a function|defined|iterable|a constructor)\\b",
    "\\bcannot read propert",
    "\\b(?:blocked|refused|rejected|denied)\\b",
    "\\balways (?:0|zero|null|empty|undefined|false|true|returns?|shows?|says?|the same)\\b",
    "\\b(?:shows?|displays?|says|returns?|prints?) (?:\\w+ ){0,3}(?:undefined|null|nan|\\[object object\\])(?:\\b|$)",
    "\\blogs? (?:me|us|users?|people|everyone) out\\b",
  ].join("|"),
);
/** A wish, a plan, or a piece of writing. What it describes is wanted, or is not software. */
const WANTED = /\b(?:should(?:n't)?|could|would|must|need(?:s|ed)?|want(?:s|ed)?|i'd like|can (?:we|you)|let's|idea|story|poem|scene|novel|character|song|lyrics|article|essay|on purpose|supposed to|i wish|so that|make sure|goal is|by design)\b/;
/** An order to make something, at the start of any sentence or after "so" or "and". */
const ORDERED = /(?:^|[.,;:!?\n]\s*|\b(?:so|and|then|please)\s+)(?:please\s+)?(?:add|build|create|make|write|draft|design|redesign|implement|generate|plan|send|post|come up with|give me|turn)\b/;

export function tellsOfABug(request: string): boolean {
  const text = request.toLowerCase().replace(/[‘’]/g, "'").trim();
  if (text.length > 400 || WANTED.test(text) || ORDERED.test(text)) return false;
  const first = text.split(/[.!?\n]+\s/, 1)[0];
  return SUBJECT.test(first) && SYMPTOM.test(first) && SOFTWARE.test(text);
}

/** First words of an order, a question, a wish or small talk. Any of them means the message asks for something, or for nothing at all. */
const ASKS = new RegExp(
  `^(?:${[
    "please|pls|can|could|would|will|should|shall|let'?s|lets|let|i want|i need|i'd|i would|i'll|i'm (?:going|trying|looking|thinking|planning|building|working|writing)|we want|we need|we'd|we should|we're (?:going|trying|looking|thinking|planning|building|working|launching)|you should|help|no|nope|yes|yep|ok|okay|sure|thanks?|thank you|hi|hello|hey|good|great|nice|cool|perfect|sorry|stop|wait|actually|never ?mind",
    "what|who|whose|where|when is|when do|when does|when will|which|how|is|are|am|do|does|did|has|have|was|were|any",
    "advertise|announce|cancel|charge|collect|contact|donate|email|e-mail|follow up|invite|invoice|message|notify|offer|order|outline|pay|phone|promote|refund|rent|reply|respond|scrape|sell|share|sign up|stake|subscribe|text|trade|transfer|unsubscribe|withdraw",
    "add|allow|analy[sz]e|answer|apply|ask|audit|book|brainstorm|build|buy|call|change|check|clean|clear|compare|configure|connect|continue|convert|copy|create|cut|debug|delete|deploy|describe|design|disable|document|draft|edit|enable|ensure|explain|export|extract|find|finish|fix|flatten|generate|get|give|go|hide|implement|import|improve|increase|install|integrate|investigate|keep|launch|list|look|make|merge|migrate|move|open|optimi[sz]e|organi[sz]e|pick|plan|post|prepare|publish|pull|push|put|read|recommend|record|redesign|reduce|refactor|refresh|remember|remind|remove|rename|replace|research|reset|resolve|restore|review|rewrite|run|save|schedule|search|send|set|ship|show|simplify|sort|speed|split|start|submit|suggest|summari[sz]e|swap|switch|take|teach|tell|test|think|track|translate|try|turn|update|upgrade|use|verify|watch|write",
  ].join("|")})\\b`,
);
/** Something happens, is so, or was so: the message has a verb that is not an order. */
const SAYS =
  /\b(?:is|are|was|were|isn't|aren't|wasn't|has|have|had|does|do|did|doesn't|don't|didn't|can|can't|cannot|won't|goes|went|says?|said|shows?|comes?|came|gets?|got|takes?|took|keeps?|kept|ends? up|turns?|stays?|looks?|sends?|sent|runs?|ran|stops?|starts?|happens|appears?|arrives?|returns?|uses?|puts?|lets?|gives?|makes?|works?)\b|\b[a-z]{3,}(?:s|ed)\b(?= (?:the|a|an|my|our|itself|me|us|people|about|off|on|in|at|to|up|down|out|back|for|from|with|when|after|every|no|nothing|all|as|even|instead|like|behind|over|\d))/;

/** A verdict on speed or looks, or something left out: each has its own plan, with a number or a page to work on. */
const JUDGED = /\b(?:slow(?:er|ly)?|sluggish|takes? (?:forever|ages)|speed|faster|score|ugly|hard to read|looks? (?:bad|off|dated|old|cheap|generic|awful|terrible)|outdated|due (?:a|for)|left out|forgot|missed|any way)\b/;

/**
 * The message states something and asks for nothing. It is a symptom, a status or background, and only the agent
 * reading it can tell which: word lists caught one in six symptoms they had not seen. So it is never read as a page
 * to build because it says "page", and the reply carries the way on for each case.
 */
export function onlyStates(request: string): boolean {
  const text = request.toLowerCase().replace(/[‘’]/g, "'").trim().replace(/^(?:so|also|and|but|ok so|hmm+|ugh|weird|btw|fyi|um+)[,:. ]+/, "");
  if (text.length > 400 || text.split(/\s+/).length < 4 || /\?\s*$/.test(text)) return false;
  if (/^why\b/.test(text)) return false;
  // An order can follow the reason for it: "after the release, refactor the cart".
  const clauses = text.split(/[.!?\n]+\s+|\s*[;,:]\s+(?:so |and |then )?/).filter(Boolean);
  if (clauses.some((clause) => ASKS.test(clause)) || WANTED.test(text) || ORDERED.test(text) || JUDGED.test(text)) return false;
  // "Restaurant website that takes reservations" names a thing. Its verb belongs to the description.
  return SAYS.test(text.replace(/\b(?:that|which|who) \w+/g, ""));
}
