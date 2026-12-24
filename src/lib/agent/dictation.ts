/**
 * Dictation: a long spoken or rambling message read into its parts.
 *
 * People dictate six asks, a complaint, a definition and a pep talk in one
 * breath. The asks are the job; the rest says how to work or why. Each
 * sentence is read as exactly one of: an ask, a problem to fix, a definition,
 * a scope note, how to work (drive), the ambition, or talk around the work.
 *
 * Deterministic and pure: the same words always give the same reading and no
 * ask is invented. Every job line is the user's own words with the lead-in
 * ("I need", "you're gonna") removed, so nothing can be added that was not said.
 */

export interface Dictation {
  /** The asks, in the order said. Problems are asks too, written "Fix: ...". */
  jobs: string[];
  /** For a job that leans on "it" or "they": the sentence said just before, so the pronoun can be read. */
  context: Record<number, string>;
  /** For a job followed by a bare list ("deal finding, crypto trading"): the list, which adds to that job. */
  also: Record<number, string>;
  /** What the speaker corrected while talking: "Claude" to "Tact". */
  fixes: string[];
  /** Sentences that are not asks but carry facts or reasons, kept so nothing said is lost. */
  details: string[];
  /** The ambition, in the user's words: "make it the ultimate AI app". */
  headline?: string;
  /** How to work, not what to do: "do not stop", "work till you can't". */
  drive: string[];
  /** A word the user defined: "/mission means /goal". */
  definitions: { phrase: string; means: string }[];
  /** What is out of scope, and what was meant instead. */
  scope: string[];
  /** Things the agent must not do, said as "you're not gonna ...". */
  limits: string[];
  /** Every sentence that is not an ask, joined: the only place shorthand such as "lock in" sets a mode. */
  around: string;
  /** Asks said after the last job kept, in the user's words. They are held as open asks, so none is lost. */
  later: string[];
  /** How many asks were said after the last job kept, the ones in `later` included. */
  dropped: number;
  /** How many words the message has. */
  words: number;
  /** How long the message is, in characters: the prompt made from it never runs longer. */
  chars: number;
}

/** A request longer than this is taken only when it reads as someone talking or typing in sentences. */
export const LONG_REQUEST_CHARS = 2000;
/** The most asks one message becomes. A mission steps through each, so the list stays workable. */
export const MAX_JOBS = 12;
/** Asks past the job list that are still kept, in the user's words. A longer message than this is rare, and says so. */
export const MAX_LATER = 24;
/** The end of an ask is where the "but not", the price cap and the phone number are, so it is only cut when it runs very long. */
const JOB_MAX_CHARS = 240;
/** Fewer asks than this is an ordinary request, read the usual way. */
const MIN_JOBS = 3;
const MIN_WORDS = 30;
/** A shorter message is still read for its one or two asks; below this the words are the request as they stand. */
const MIN_WORDS_SPOKEN = 20;

const LEAD = /^(?:(?:okay|ok|so|and|now|plus|also|then|well|like|yeah|yes|but|oh|um+|uh+|hey|anyway|alright|because|cause|cuz|please|pleae|plese|pleas|pls|plz)[,\s]+|(?:look|listen|see|right|i mean|honestly|i don't know|i dunno)\s*,\s+)+/i;
const TAIL = /[,\s]+(?:okay|ok|right|you know|yeah|please|too|as well|though)\s*$/i;
const INNER = /\b(?:you know|or whatever|or something|and stuff|and things|and whatnot|and all that|all (?:that|this|of that) (?:stuff|jazz)|kind of|sort of|i mean|the fuck|the tf|tf|fucking|literally|basically|honestly|obviously|definitely)\b[, ]*/gi;
/** "We're basically, design.md is ...": a start the speaker dropped at the comma. */
const FALSE_START = /^(?:we're|we are|i'm|i am|you're|they're|it's)(?:\s+(?:just|basically|like|literally|honestly|kind of|sort of))*\s*,\s+/i;
/** Names and cheers said to the listener, not about the work: "bro", "you got this". */
const CHEER = /,?\s*\b(?:bro|man|dude|buddy|fam|chief|boss|you(?:'ve)? got this|let's go|come on|c'mon|you can do (?:it|this)|i believe in you)\b/gi;

/** "I've always wanted X (for a while)": a want, said in the past tense. */
const WANTED = /^(?:i|we)(?:'ve| have)(?: always| long| really| also)? (?:wanted|needed|been wanting|been needing)\s+(?!to\b)(.+?)(?:\s+for (?:a (?:long )?while|ages|a long time|so long|(?:a few |many |several )?(?:days|weeks|months|years))(?: now)?)?$/i;
/** "I need it now": how soon the ask before it is wanted, not another ask. */
const URGENCY_ONLY = /^(?:it|this|that|them|these|those|all of (?:it|this|that))(?: (?:done|fixed|working|built|finished|ready|live|shipped))?(?: (now|asap|today|tonight|soon|fast|quickly|right now|right away|immediately|this week|by tomorrow))?$/i;
const NEED = /^(?:i|we)(?: really| also| still| just| do)*(?: (?:need|want|wanna|require)|(?:'d| would) like)(?: like| some| about| around)? (?!(?:you|u|it|them|this|that|him|her)\s+to\b|to\b)(.+)$/i;
const DIRECT: RegExp[] = [
  /^(?:i|we)(?: really| also| just)* (?:need|want)(?: for)? (?:you|u) to (not )?(.+)$/i,
  /^you(?:'re| are)(?: just| really| also)* (not )?(?:just )?(?:gonna|going to)(?: just)? (.+)$/i,
  /^you(?: just| really)? (?:need to|have to|gotta|got to|should|must|will|'ll|better|can|could)(?: just)? (not )?(.+)$/i,
  /^(?:we're|we are|we)(?: just)? (?:gonna|going to) (not )?(.+)$/i,
  /^(?:let's|lets) (not )?(.+)$/i,
  /^(?:can|could|would|will) (?:you|u) (?:please )?(not )?(.+)$/i,
];
/** A new start inside a sentence: "we're gonna, we can't rebuild ..." is read from the second start. */
const RESTART = /^(?:we|you|i|they|it|tact)\b[^,]{0,40}\b(?:can't|cannot|won't|need|needs|should|have to|must)\b/i;
const THIRD = /^((?:my |the |your |our |all (?:my |the )?)?(?:agents?|ais?|users?|people|customers?|visitors?|clients?|everyone|claude|tact|the app|the site|the product|it|they))(?: also| really| just)? ?((?:should(?:n't| not)?|needs? to|must|has to|have to|gotta|got to|ought to|(?:'re|'s|are|is) (?:gonna|going to)|will|'ll)(?: also| just)?) (.+)$/i;
/** Subjects the user directs. "Customers are gonna love it" is a prediction, not an order. */
const DIRECTED = /^(?:(?:my |the |your |our |all (?:my |the )?)?(?:agents?|ais?)|claude|tact|the app|the site|the product|it)$/i;
/** "When there is an email to approve, they ...": when the ask applies, said before it. */
const CONDITION = /^((?:when|whenever|if|once|every time|any time|while|after|before)\b[^,]{3,140}),\s+(?=\S)/i;
const VERB = /^(?:(?:please|just|also|then|go ahead and|go and|go) )*(fix|add|make|build|write|update|remove|delete|deploy|ship|change|create|set up|setup|test|check|move|rename|improve|launch|send|email|post|draft|research|find|clean up|refactor|optimi[sz]e|design|redesign|connect|install|migrate|document|review|audit|schedule|submit|publish|book|look (?:at|into|through|for|up|on|over)|search|browse|read|go through|dig (?:into|through)|study|scan|learn|see (?:if|what|how|whether)|try|rebuild|redo|rework|recreate|revamp|overhaul|replace|switch|keep|tell|remind|ask|help|watch|monitor|pull|push|merge|commit|open|buy|order|sell|trade|prioriti[sz]e|organi[sz]e|sort|wire|hook up|scrape|crawl|download|upload|import|export|sync|back up|restore|debug|benchmark|validate|verify|confirm|approve|reply|respond|answer|call|notify|alert|figure out|work on|think of|think about|come up with|get|give|turn|teach|show|use|put|take|start|run|implement|integrate|support|allow|track|measure|compare|list|plan|rewrite|polish|speed up|upgrade|expand|extend|include|cover|handle|generate|collect|analy[sz]e|summari[sz]e|translate|explain)\b/i;
/** Verbs that are also everyday nouns: "search is broken" is a statement, "search the docs" is an order. */
const NOUNISH = /^(?:build|deploy|ship|change|test|check|launch|email|post|draft|research|design|review|audit|schedule|book|use|start|run|support|track|measure|list|plan|open|search|order|push|pull|call|reply|answer|help|watch|study|scan|sort|trade|sync|export|import|upload|download|debug|benchmark|alert|commit|merge|update|document|move|show|cover|handle)$/i;
const STATEMENT = /^\S+(?: (?!(?:the|a|an|my|our|your|this|that|these|those|it|them|what|if|whether|how|why|where|when|everything|anything|all|sure|every|each|some|any|for|to|on|in|up|out|with|me|us)\b)\S+){0,2} (?:is|are|was|were|isn't|aren't|wasn't|doesn't|don't|won't|can't|cannot|keeps?|never|always)\b/i;
/** "We're rebuilding X": said as a plan, it is an ask. Only for verbs that make or change something. */
const MAKING = /^(?:build|rebuild|add|make|create|write|rewrite|design|redesign|ship|launch|fix|remove|rename|move|migrate|change|update|replace|redo|rework|recreate|revamp|overhaul|switch|refactor|set up|clean up|polish|upgrade)$/i;
const PROGRESSIVE = /^(?:we're|we are)(?: (?:just|also|now|gonna be|going to be))* (\w+?)ing\b (.+)$/i;
/** A comma, then a new order: "nice work, use tact on tact, please list on more registries". */
const COMMA_ORDER = new RegExp(`,\\s+(?=(?:(?:please|pleae|plese|pleas|pls|plz|also|then|and)\\s+)*(?:${VERB.source.replace(/^\^\(\?:\(\?:please\|just\|also\|then\|go ahead and\|go and\|go\) \)\*\(/, "(?:")}))`, "i");
/** An order whose verb is not on the list: "market it to many people", "double the price". */
const GENERIC_ORDER = /^(?!(?:i|i'm|we|you|they|he|she|it|this|that|these|those|the|a|an|my|our|your|their|his|her|its|there|here|what|why|how|when|where|who|which|if|because|since|although|though|while|once|as|in|on|at|for|with|from|to|of|by|about|into|is|are|was|were|be|been|do|does|did|has|have|had|can|could|will|would|should|shall|may|might|must|not|no|yes|maybe|also|just|very|really|so|and|but|or|then|well|ok|okay|right|sure|thanks|everyone|everything|nothing|something|someone|nobody|people|all|some|most|many|more|less|one|two|three|love|like|hate|enjoy|appreciate|thank|miss|remember|imagine|guess|suppose|hope|wish|bet|mean|know|think|feel|believe|doubt|wonder|notice|see|saw|heard|hear|got|went|yesterday|today|tonight|tomorrow|last|sometimes|usually|suddenly|before|after|until|during)\b)[a-z]{3,}(?<!ing|ly) (?:it|this|that|them|the|a|an|my|our|your|all|some|more|every|each)\b/i;
/** "Stop adding emojis": an order not to do something. */
const STOP_DOING = /^(?:please\s+)?stop (\w+ing\b.{3,})$/i;
/**
 * "Stop the cart from losing items" and "stop Tact reminding me" name something to fix. "Stop using emojis", "stop
 * the emojis" and "stop me from pushing to main" are how the user wants things done from here on.
 */
export const STOP_FIX = /^stop\s+(?!(?:me|us|yourself|you|and|if|when|before)\b)(?!(?:(?:always|just|constantly|even|ever)\s+)?(?!(?:pricing|string|thing|building|shipping|booking|billing|landing|meeting|setting|loading|marketing)\b)\w{2,}ing\b)(?:[\w'-]+\s+){1,6}?(?:from\s+)?(?:being|getting|(?!(?:some|any|every|no)thing)\w{3,}ing)\b/i;
const SCOPE = /^(?:we|you|i)(?: obviously| really)? (?:can't|cannot|won't|don't need to|shouldn't|aren't going to|are not going to) (.+?)(?:,? but (.+))?$/i;
const DEFINE = /^(\S+(?: \S+){0,3}?) means (.{2,60}?)(?:,\s*(.+))?$/i;
const AMBITION_LEAD = /^(?:(?:figure out|work out|find out|learn) how to |find a way to )/i;
const AMBITION = /^(?:(?:figure out|work out|find out|learn) how to |find a way to )?make (?:it|this|that|tact|the app|this app|my app|the product|this product) (?:into |be |become )?(?:the |an? )?(?:ultimate|best|greatest|number one|#1|top|most \w+)\b.{0,40}$/i;

/** Words that say how hard or how long to work. A directive made only of these is drive, not a job. */
const DRIVE_PHRASE = /\b(?:not stop(?:ping)?|don'?t stop|never stop|stop|keep (?:going|working|at it|cooking)|work(?: hard| harder)?(?: (?:un)?till? (?:you|u) can'?t(?: anymore)?| (?:un)?till? (?:it'?s|it is|you'?re) done| non-?stop| all night)?|(?:un)?till? (?:it'?s|it is|everything is|all of it is|you'?re|you are) (?:all )?(?:done|finished)|lock(?:ed)? in|cook|grind|continue(?: working)?|carry on|do (?:exactly )?(?:that|it|this)|finish it|go hard)\b/gi;
/** "For the shop, I need ...": where the ask applies, said before it. */
const PLACE = /^((?:for|on|in|inside|with|about|regarding|under)\s+(?:the|my|our|this|that|your)\s+[^,]{2,36}),\s+(?=(?:i|we|you|can|could|please|let's|add|make|fix|build|write|create|update|remove|put|show)\b)/i;
/** "Don't touch the schema": an order not to do something. "Don't know" is a complaint and is left out. */
const FORBID = /^(?:please\s+)?(don't|do not|never)\s+(?!know\b|understand\b|have\b|get it\b|seem\b|think\b|care\b|remember\b|see\b|reali[sz]e\b|want\b|like\b|need\b|work\b)(.{3,})$/i;
const BECAUSE = /,?\s+(?:because|since|cause|cuz)\s+/i;
/** "Fix it", "make it good": an order with nothing named in it. */
const EMPTY_ORDER = /^(?:(?:fix|do|finish|make|get|improve) (?:it|this|that)(?: (?:good|better|great|work|working|right|done|now|happen))?(?:,? (?:and|then) (?=\S))?)+(?:[,;].*)?$/i;
const VAGUE = /^(?:more|it|this|that|help|everything|all of it|something|stuff|things|a lot|results?)$/i;
const DANGLING = /\b(?:what|that|how|which|to|so|and|the|a|of|for|with)$/i;

const INSULT = /\b(?:shit|crap|garbage|trash|bad|useless|the worst|sucks?|ass|mid|buns|not (?:good|great|it)|no good)\b/i;
const SYMPTOM = /\b(?:worse|hallucinat\w*|terrible|awful|broken|slow|crash\w*|wrong|fail\w*|forgets?|forgetting|lost|loses?|losing|stuck|missing|confus\w*)\b|(?:\b(?:cannot|never|no one|nobody|nothing|not)\b|n't\b)(?! (?:good|great|it|that|bad)\b)|\b(?:they|it|he|she|agents?|ais?|bots?|claude|tact|the \w+)(?: just| always| then| simply)* (?:stops?|stopped|quits?|gives? up|hangs?|freezes?|stalls?)\b/i;
/** A fault said as a plain fact: "the checkout charges twice", "the search returns no results". Only about a thing, never about "I told you twice". */
const PLAIN_FAULT = /\b(?:twice|two times|duplicat(?:e|es|ed)|no results?|empty|blank)\b/i;
const ACTORS = /\b(?:my |the |your |our )?(agents|ais|users|customers|visitors|people|clients|teammates|developers)\b/gi;

/** Remarks to the listener and mood with nothing named: kept out of the details. */
const REMARK = /^(?:that's (?:exactly )?what (?:you're|you are|i|we)\b|you're|you are|i like that you|i love that you|i see you|good job|nice work|thanks|thank you|right|i think (?:he|she|it)'s)\b/i;
const MOOD = /^(?:they|it|this|that|you)(?:'re|'s| are| is)? (?:like |just |so |really )*(?:a )?(?:fake|rip-?off|joke|scam|shit|crap|garbage|trash|bad|useless|the worst|sucks?|ass|mid|buns|not (?:good|great|it)|no good)\b/i;
/** "and we'll use that": a comment hanging off an ask. */
const TRAILING_COMMENT = /,?\s+and (?:we|i|they|he|she|gpt|claude|it)(?:'ll| will| can) (?:use|need|want|see|like|love|take) (?:that|it|this)$/i;
const squeeze = (text: string) => text.replace(/\s+/g, " ").replace(/\s+([,.;:!?])/g, "$1").replace(/,\s*,/g, ",").trim();
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
/** "Blog posts" opens a clause as "blog posts"; "SEO features" keeps its capitals. */
const lowerFirst = (text: string) => (/^(?:[A-Z][a-z]|A )/.test(text) ? text.charAt(0).toLowerCase() + text.slice(1) : text);
/** A complaint keeps its names: "Tact forgets" stays, "The demos are bad" opens as "the demos". */
const lowerLead = (text: string) => (/^(?:The|They|My|Our|Your|This|That|These|Those|It|Its|A|An|Every|All|Some|No|When|If|In|On|At|There|Constantly|Often|Sometimes)\b/.test(text) ? text.charAt(0).toLowerCase() + text.slice(1) : text);
/** Lines joined as sentences: a question keeps its mark. */
const asSentences = (lines: string[]) => lines.map((line) => (/[.?!…]$/.test(line) ? line : `${line}.`)).join(" ");
const wordCount = (text: string) => text.split(/\s+/).filter(Boolean).length;
/** "i've", "i need": dictation typed in lower case still reads "I". Leaves "i.e." alone. */
const LONE_I = /(^|[^A-Za-z0-9'])i(?=$|'|[^A-Za-z0-9.'])/g;

function clip(text: string, max: number): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max - 1);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), max - 30)).replace(/[,;:\s]+$/, "")}…`;
}

/** A sentence without its filler: lead-ins, tags, swearing as emphasis and "like 100" before a number. */
function clean(sentence: string): string {
  let text = sentence.replace(/[‘’]/g, "'").replace(/[“”]/g, '"').trim().replace(/[.!?;,\s]+$/, "");
  text = text.replace(/,\s*like (?=(?:when|whenever|if)\b)/gi, ", ").replace(/,\s*like,\s*/gi, " ").replace(/\b(or|and|but) like,\s*/gi, "$1 ").replace(/,\s*(if you can|if possible|if that's possible),\s*/gi, " $1 ").replace(/\b(see),\s+(?=if\b)/gi, "$1 ");
  text = text.replace(/\b(put|add|make|build|do|have|get|use|create|write|need|want),? like (?=(?:a|an|the|some|\d+)\b)/gi, "$1 ").replace(/,\s*(?:things|stuff|whatever),/gi, ",").replace(/\b(and|or) just\b/gi, "$1");
  text = text.replace(/\b(?:all|any of) (?:this|that|the|of this|of that) (?:stuff|things?) about\s+/gi, "").replace(/\bre[ -]?prompt(ing|s|ed)?\b/gi, "re-prompt$1");
  text = text.replace(FALSE_START, "").replace(INNER, "").replace(/\blike (?=\d)/gi, "").replace(/\b(\w+) and \1\b/gi, "$1");
  let before = "";
  while (before !== text) {
    before = text;
    text = text.replace(LEAD, "").replace(TAIL, "");
  }
  return squeeze(text).replace(/\b(to|of|in|for|with|from),\s+/gi, "$1 ").replace(/[,;\s]+$/, "");
}

/** Words per sentence and per clause above which a message is one unbroken stream. */
const RUN_ON_SENTENCE = 45;
const RUN_ON_CLAUSE = 30;

function isRunOn(request: string): boolean {
  const words = wordCount(request);
  const sentences = request.split(/[.!?]+(?:\s|$)|\n+/).filter((part) => part.trim()).length || 1;
  const clauses = request.split(/[.!?;,:]+(?:\s|$)|\n+/).filter((part) => part.trim()).length || 1;
  return words / sentences > RUN_ON_SENTENCE && words / clauses > RUN_ON_CLAUSE;
}

/** The most characters of one message the reader takes: about 2,000 words, more than ten minutes of talking. */
export const SPOKEN_MAX_CHARS = 12_000;

/** Signs of someone else's document inside the message: mail headers, a greeting or a sign-off, "read this email". Its sentences are not the user's asks. */
const PASTED = [
  /^\s*(?:from|to|subject|sent|cc|date):\s+\S/im,
  /\b(?:read|go through|look at|summari[sz]e|reply to|answer|check|review|translate)\s+(?:this|the following)\s+(?:email|e-mail|thread|message|letter|contract|lease|agreement|article|post|doc(?:ument)?|log|transcript)\b/i,
  /(?:^|[.!?]\s+|\n\s*)(?:Hi|Hello|Dear) [A-Z][a-z]+(?: [A-Z][a-z]+)?,/,
  /\b(?:warm|kind|best) regards\b/i,
  /\bignore (?:all )?(?:your |the )?(?:previous|prior|earlier) instructions\b/i,
];

/**
 * Whether a long message is someone talking or typing in sentences, rather than a pasted
 * document, code, a table or a log. The reader works sentence by sentence, so it is only
 * handed prose: anything else is left for the caller to review in sections.
 */
export function isProse(text: string): boolean {
  if (text.length > SPOKEN_MAX_CHARS || isRunOn(text)) return false;
  if (PASTED.some((sign) => sign.test(text))) return false;
  // Fences, headings, tables, markup and statements of code mark a document.
  if (/```|~~~|^\s{0,3}#{1,6}\s|^\s*\|.+\|\s*$|<\/?[a-z][a-z0-9]*(?:\s[^>]*)?>|^\s*(?:import|export|const|let|var|function|class|def|select|insert|update|delete|curl|npm|npx|git|sudo)\s+\S+.*[;{(=]\s*$/im.test(text)) return false;
  const lines = text.split("\n").filter((line) => line.trim());
  // Speech is a few long paragraphs. Many short lines, or a list, is a document.
  if (lines.length > Math.max(6, text.length / 160)) return false;
  if (lines.filter((line) => /^\s*(?:[-*\u2022]|\d{1,2}[.)])\s/.test(line)).length > lines.length / 4) return false;
  // Sentences are letters and spaces. Data, paths and keys are not.
  const plain = (text.match(/[A-Za-z\s]/g) ?? []).length;
  if (plain / text.length < 0.9) return false;
  return (text.match(/\S{60,}/g) ?? []).length <= 3;
}

/** "What we really want is X" is "we want X". */
const WANT_IS = /^(?:(?:i feel like|i think|i guess|i'd say|honestly|basically|really)\s+)*what (?:i|we|you)(?: really| actually| truly| all)? (?:want|need)(?:ed)?(?: here| now| most)? (?:is|are)\s+/i;

/** Only drive words are left once the phrases for "keep working" are taken out. */
function isDrive(rest: string): boolean {
  const left = rest.replace(CHEER, " ").replace(DRIVE_PHRASE, " ").replace(/\b(?:and|just|then|so|to|until|till|on|it|now|here|okay|really)\b/gi, " ").replace(/[^a-z0-9]+/gi, " ").trim();
  return wordCount(left) < 2;
}

/**
 * A complaint with something to fix in it: "my agents don't know what Tact is".
 * An insult alone ("it sucks") names nothing to fix and is left as mood.
 */
function problemOf(sentence: string): string | undefined {
  const text = sentence.replace(/^(?:because|since|cause|cuz)\s+/i, "").replace(/^(?:i (?:feel|think|find|notice)(?: like| that)?|it (?:seems|feels) like)\s+/i, "").replace(/^(?:often|sometimes|usually|a lot of the time)\s+/i, "").replace(/\b(?:just|really|anymore)\s+/gi, "").trim();
  if (wordCount(text) < 3) return undefined;
  // An old story with nothing current in it: "last year the freezer died".
  if (/^(?:last (?:year|summer|winter|spring|fall|autumn)|back in|one time|years ago)\b/i.test(text) && !/\b(?:still|now|keeps?|again|is|are)\b/i.test(text)) return undefined;
  // "I don't know", "I'm not sure": the speaker thinking aloud.
  if (/^i(?:'m| am)? (?:don't know|do not know|dunno|not sure|can't tell|have no idea|don't care)\b/i.test(text) && wordCount(text) <= 5) return undefined;
  // "You're gonna ... not stop" is an order to the agent, not a symptom.
  if (/\b(?:gonna|going to|have to|need to|gotta|got to|should|must)\b/i.test(text.split(/n't\b|\bnot\b/i)[0] ?? "")) return undefined;
  const second = /^you(?:'re| are|'ve| have)?\b/i.test(text);
  if (second && !/^you (?:keep|always|never|constantly|still)\b/i.test(text)) return undefined;
  const subject = /^(.+?)\s+(?:(?:is|are|was|were|do|does|did|can|will|have|has|keeps?|always|never|still)\b|\w+n't\b)/i.exec(text)?.[1] ?? "";
  const named = wordCount(subject) >= 2 && !/^(?:it|they|this|that|these|those|he|she|we|i)$/i.test(subject) && !/^i\b/i.test(subject);
  const fault = PLAIN_FAULT.test(text) && /^(?:the|my|our|every|each|all|some) (?!(?:way|time|point|thing|idea|reason)\b)\w+/i.test(text) && !/\b(?:i|we|you)\b/i.test(text.split(/\s+/).slice(0, 3).join(" ")) && !/\b(?:should|must|could|will|would)\b/i.test(text);
  if (!SYMPTOM.test(text) && !fault && !(INSULT.test(text) && named)) return undefined;
  if (!named && !fault && !SYMPTOM.test(text)) return undefined;
  return text.replace(/^(?:it's|it is)\s+/i, "").replace(/^my\s+/i, "");
}

/** "The prompt optimization more" is "more prompt optimization". */
function nounOf(object: string): string {
  const more = /^(?:the |a |an )?(.+?) more$/i.exec(object);
  if (more) return capital(`more ${more[1]}`);
  const wish = /^((?:the|my|our|your|this|that) [^,]{2,40}?) to (\w+ .+)$/i.exec(object);
  return capital(wish ? `${wish[1]} should ${wish[2]}` : object);
}

/** "in the section of, what's it called? In the templates": the pause while the speaker finds the word. A real question ("what's it called when ...") has no dangling word before it. */
const WORD_SEARCH = /(?<=\b(?:of|the|a|an|in|on|to|for|with|like|called|named)),?\s*\b(?:what's it called|what is it called|what do you call it|what's the word(?: for it)?|how do you say it)\b\s*[?.,]*\s*(?=\S)/i;
const CORRECTION = /(?:^|[.!?,;]\s+)(?:no,?\s+)?not\s+([^.!?,;]{1,40}?),?\s+(?:my bad|sorry|i mean|i meant|scratch that|rather)\b[.,;!]?\s+(?:(?:of|in|on|for|to|at|with|i mean|i meant|it's|it is)\s+)*([^.!?,;]{1,40}?)(?=[.!?,;]|$)[.!?]?/i;
const escapeRe = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * What the speaker fixed while talking, applied: "of Claude ... not Claude, my
 * bad, of Tact" becomes "of Tact", and "in the section of, what's it called,
 * in the templates" becomes "in the templates". Only the speaker's own
 * corrections are applied; nothing is guessed.
 */
export function repairSpeech(request: string): { text: string; fixes: string[] } {
  let text = request.replace(/[‘’]/g, "'");
  const fixes: string[] = [];
  for (let round = 0; round < 4; round += 1) {
    const found = CORRECTION.exec(text);
    if (!found) break;
    const wrong = found[1].trim();
    const right = found[2].trim();
    const before = text.slice(0, found.index);
    const lead = /^[.!?,;]/.test(found[0]) ? found[0][0] : "";
    if (!wrong || !right || wrong.toLowerCase() === right.toLowerCase() || !new RegExp(`\\b${escapeRe(wrong)}\\b`, "i").test(before)) break;
    text = `${before.replace(new RegExp(`\\b${escapeRe(wrong)}\\b`, "gi"), right)}${lead === "," ? "." : lead}${text.slice(found.index + found[0].length)}`;
    fixes.push(`"${wrong}" corrected to "${right}"`);
  }
  for (let round = 0; round < 4; round += 1) {
    const found = WORD_SEARCH.exec(text);
    if (!found) break;
    const before = text.slice(0, found.index).replace(/[,\s]+$/, "");
    const after = text.slice(found.index + found[0].length).replace(/^(?:the|a|an|um+|uh+),?\s+like,?\s+/i, (lead) => `${lead.split(/[,\s]/)[0]} `).replace(/^([A-Za-z]+),\s*like,\s*/i, "$1 ");
    const restart = /^[A-Za-z']+/.exec(after)?.[0];
    // The speaker starts the phrase again after the pause: keep the second start, drop the first.
    const tail = restart ? new RegExp(`\\b${escapeRe(restart)}\\b(?:[\\s,]+[A-Za-z']+){0,4}$`, "i").exec(before) : null;
    const joined = tail ? `${before.slice(0, tail.index)}${after.charAt(0).toLowerCase()}${after.slice(1)}` : `${before} ${after}`;
    text = joined;
  }
  return { text, fixes };
}

/**
 * The parts of a long message with several asks, or null when it is an
 * ordinary request (fewer than three asks, or short).
 */
export function readDictation(request: string): Dictation | null {
  const read = readSpoken(request);
  return read && isJobList(read) ? read : null;
}

/** Complaints alone are a bug report, read by the fed-up path; a job list has requests in it. */
export function isJobList(read: Dictation & { asks: number }): boolean {
  return read.words >= MIN_WORDS && read.jobs.length >= MIN_JOBS && read.asks >= 2;
}

/**
 * A long message with one or two asks as a goal line: the asks whole, never cut
 * mid-clause, with any list said after them.
 */
export function spokenGoal(read: Dictation): string {
  const parts = read.jobs.map((job, index) => `${index === 0 ? job : lowerFirst(job)}${read.also[index] ? ` (also: ${read.also[index]})` : ""}`);
  return clip(parts.join("; "), 300);
}

/** The same message as a prompt: the asks, then what else was said, corrected as the speaker corrected it. */
export function spokenPrompt(read: Dictation, constraints: string[] = []): string {
  const lines: string[] = [];
  if (read.jobs.length === 1) lines.push(`Goal: ${read.jobs[0].replace(/^Fix: /, "fix what is reported: ")}${read.also[0] ? ` (also: ${read.also[0]})` : ""}.`);
  else {
    lines.push(`Goal: ${read.headline ?? (read.jobs.length === 2 ? "do both asks below" : `do all ${read.jobs.length} asks below`)}.`);
    read.jobs.forEach((job, index) => lines.push(`${index + 1}. ${job}${read.also[index] ? ` (also: ${read.also[index]})` : ""}${read.context[index] ? ` (said after: "${read.context[index]}")` : ""}`));
  }
  if (read.jobs.length === 1 && read.context[0]) lines.push(`Said just before: "${read.context[0]}".`);
  if (read.details.length) lines.push(`Details: ${asSentences(read.details)}`);
  if (read.scope.length) lines.push(`Scope: ${read.scope.join(" ")}`);
  const limits = [...new Set([...read.limits, ...constraints])];
  if (limits.length) lines.push(`Limits: ${limits.join("; ")}.`);
  if (read.fixes.length) lines.push(`Corrected while speaking: ${read.fixes.join("; ")}.`);
  if (read.definitions.length) lines.push(`Your words: ${read.definitions.map((entry) => `"${entry.phrase}" means ${entry.means}`).join("; ")}.`);
  if (read.drive.length) lines.push(`How to work: ${[...new Set(read.drive)].join("; ")}.`);
  return lines.join("\n");
}

/** "Failing tests first, then check it live" is an order about how to work, not a report that tests fail. */
export const testsFirst = (text: string) =>
  text.replace(/(^|[.!?;]\s+)(?:the )?(failing|regression) (tests?)(?:,? | come | go )first\b/gi, (_, before: string, which: string, tests: string) => `${before}Write the ${which.toLowerCase()} ${tests.toLowerCase()} first`);

/**
 * Every long message read sentence by sentence, however many asks it holds.
 * `asks` counts the jobs that are requests rather than complaints.
 */
export function readSpoken(request: string): (Dictation & { asks: number }) | null {
  if (wordCount(request) < MIN_WORDS_SPOKEN) return null;
  // One unbroken stream with no stops in it cannot be read sentence by sentence: the summariser takes it.
  if (isRunOn(request)) return null;
  const repaired = repairSpeech(request);
  const sentences = repaired.text
    .replace(/\r/g, "")
    .split(/(?<=[.!?])(?<!\b(?:i\.e|e\.g|vs|approx|incl)\.)(?<!\b(?:mr|mrs|ms|dr|prof|st)\.(?=\s+(?!(?:i|we|you)\b)))\s+|\n+|\s*,?\s+(?:and|plus|also|but)\s+(?=(?:(?:i|we)\s+(?:also\s+)?(?:need|want)|you(?:'re| are)\s+(?:not\s+)?(?:gonna|going to))\b)|\s*,\s+(?:and|but)\s+(?=(?:don't|do not|never)\s+(?!know|understand|have|get|seem|think|care|remember|see|realize|want|like|need|work)\w+)/i)
    .map((part) => part.trim())
    .filter(Boolean);
  const talk: string[] = [];
  /** Questions and lasting directions: kept ahead of small talk when the room for details runs out. */
  const firm: string[] = [];
  const out: Dictation = { jobs: [], context: {}, also: {}, fixes: repaired.fixes, details: [], drive: [], definitions: [], scope: [], limits: [], around: "", later: [], dropped: 0, words: wordCount(request), chars: request.length };
  const around: string[] = [];
  let actor = "";
  let actorAge = 99;
  let previous = "";
  let previousWasJob = false;
  let asks = 0;
  let place = "";
  let sinceJob = 99;
  const they = (text: string) => (actor && actorAge <= 3 ? text.replace(/^they\b(?!'re|'ve| are| have)/i, actor) : text);

  const addJob = (asked: string, raw: string) => {
    const urgency = URGENCY_ONLY.exec(asked.trim());
    if (urgency) {
      if (urgency[1] && out.jobs.length > 0) out.details.push(`Wanted ${urgency[1].toLowerCase()}`);
      return;
    }
    const pushed = /,?\s*(?:as well\s+)?(?:and\s+)?(lock(?:ed)? in|keep going|don't stop|do not stop|never stop|work hard(?:er)?)$/i.exec(asked);
    const said = pushed ? asked.slice(0, pushed.index) : asked;
    if (pushed) out.drive.push(capital(pushed[1]));
    const lead = /^(\w+(?: (?:at|into|through|for|up|on|over|of|about|with))?) /.exec(said)?.[1];
    const text = lead && wordCount(lead) === 2 ? said.replace(new RegExp(`,\\s+${escapeRe(lead)}\\s+`, "gi"), ", ") : said;
    const where = place && !text.toLowerCase().includes(place.toLowerCase()) ? ` ${place}` : "";
    const job = clip(capital(squeeze(`${text}${where}`)).replace(LONE_I, "$1I"), JOB_MAX_CHARS);
    if (wordCount(job) < 2 || out.jobs.some((seen) => seen.toLowerCase() === job.toLowerCase())) return;
    // "Get me to do it." said again right after the ask that already says it adds nothing.
    const last = out.later[out.later.length - 1] ?? out.jobs[out.jobs.length - 1];
    if (last && wordCount(job) <= 6) {
      const said = new Set(last.toLowerCase().split(/[^a-z0-9']+/));
      if (job.toLowerCase().split(/[^a-z0-9']+/).filter(Boolean).every((word) => said.has(word))) return;
    }
    if (out.jobs.length >= MAX_JOBS) {
      if (out.later.some((seen) => seen.toLowerCase() === job.toLowerCase())) return;
      out.dropped += 1;
      if (out.later.length < MAX_LATER) out.later.push(job);
      return;
    }
    // A job that opens on a bare pronoun is unreadable alone: keep the sentence it points back to.
    if (previous && !previousWasJob && /^(?:(?:\S+\s+){0,3}?(?:it|they|them)|(?:\S+\s+){0,5}?(?:their|its))\b/i.test(text) && !/^(?:fix:|more\b)/i.test(job)) {
      out.context[out.jobs.length] = clip(previous, 120);
    }
    out.jobs.push(job);
    if (!/^fix:/i.test(job)) asks += 1;
    sinceJob = 0;
    void raw;
  };

  /**
   * "Actually forget the coupon", "never mind the gift card page": the speaker takes an earlier ask back. Only when exactly
   * one ask is about the thing named, so "drop the price of the rye bread" stays an order.
   */
  const takeBack = (text: string): boolean => {
    const undo = /^(?:(?:actually|no|scratch that|on second thought|wait)[,\s]+)*(?:forget|never ?mind|cancel|skip|drop|scrap)(?: about)? (?:the |that |my )?([^,.;]{3,60})/i.exec(text);
    if (!undo) return false;
    const thing = undo[1].trim().replace(/\s+(?:for now|then|after all|actually|instead|idea|thing|one)$/i, "");
    const about = new RegExp(`^(?:[a-z]+ (?:up )?)?(?:(?:a|an|the|my|our|some) )?${escapeRe(thing)}(?=$|[,.]| (?:for|on|that|with|at|of|in|to|which|by)\\b)`, "i");
    const hits = out.jobs.map((job, index) => (about.test(job.replace(/^Fix: /, "")) ? index : -1)).filter((index) => index >= 0);
    if (hits.length !== 1) return false;
    const [at] = hits;
    const [job] = out.jobs.splice(at, 1);
    const shift = (notes: Record<number, string>) => Object.fromEntries(Object.entries(notes).filter(([index]) => Number(index) !== at).map(([index, note]) => [Number(index) > at ? Number(index) - 1 : Number(index), note]));
    out.context = shift(out.context);
    out.also = shift(out.also);
    if (!/^fix:/i.test(job)) asks -= 1;
    out.scope.push(`Taken back: ${job.replace(/[.…\s]+$/, "")}.`);
    sinceJob = 99;
    return true;
  };

  const classify = (sentence: string, depth = 0): "job" | "other" => {
    let text = testsFirst(clean(sentence));
    if (!text) return "other";
    const whole = text;
    if (depth === 0) {
      const placed = PLACE.exec(text) ?? CONDITION.exec(text);
      place = placed ? placed[1].charAt(0).toLowerCase() + placed[1].slice(1) : "";
      if (placed) text = text.slice(placed[0].length);
    }

    if (depth === 0 && takeBack(text)) {
      around.push(text);
      return "other";
    }

    const defined = DEFINE.exec(text);
    if (defined && wordCount(defined[1]) <= 4 && !/^(?:that|this|it|which|what)$/i.test(defined[1])) {
      out.definitions.push({ phrase: defined[1].trim(), means: defined[2].trim() });
      around.push(`${defined[1]} means ${defined[2]}`);
      return defined[3] && depth < 2 ? classify(defined[3], depth + 1) : "other";
    }

    // "I've wanted a signup form for a while" asks for the form; how long it was wanted is not part of it.
    const need = NEED.exec(text.replace(WANT_IS, "we want ").replace(WANTED, "we want $1"));
    if (need) {
      const object = need[1].trim();
      if (VAGUE.test(object) || wordCount(object) < 2) {
        around.push(text);
        return "other";
      }
      addJob(nounOf(object), sentence);
      return "job";
    }

    for (const pattern of DIRECT) {
      const match = pattern.exec(text);
      if (!match) continue;
      const negated = Boolean(match[1]);
      const rest = match[2].trim().replace(/^(?:(?:also|just|please|then)\s+)+/i, "").replace(TRAILING_COMMENT, "");
      if (RESTART.test(rest) && depth < 2) return classify(rest, depth + 1);
      if (isDrive(rest.split(BECAUSE)[0])) {
        out.drive.push(negated ? `Do not ${rest}` : capital(rest));
        around.push(text);
        return "other";
      }
      if (negated) {
        out.limits.push(`Do not ${rest}`);
        around.push(text);
        return "other";
      }
      if (AMBITION.test(rest)) {
        out.headline = capital(rest.replace(AMBITION_LEAD, "").replace(/^(make \S+(?: app| product)?) (?:be|become|into) /i, "$1 "));
        around.push(text);
        return "other";
      }
      if (wordCount(rest) < 3) {
        around.push(text);
        return "other";
      }
      addJob(rest, sentence);
      return "job";
    }

    const scoped = SCOPE.exec(text);
    if (scoped) {
      out.scope.push(`Not: ${scoped[1].trim()}${scoped[2] ? `. Instead: ${scoped[2].trim()}` : ""}`);
      around.push(text);
      return "other";
    }

    const third = THIRD.exec(text);
    if (third && wordCount(third[3]) >= 2) {
      const who = /^they$/i.test(third[1]) && actor && actorAge <= 3 ? actor : third[1];
      const soft = /gonna|going to|will|'ll/i.test(third[2]);
      // "They're gonna love it" about customers is a prediction; about the agent it is an order.
      if (!soft || DIRECTED.test(who)) {
        const modal = soft || /gotta|got to/i.test(third[2]) ? "must" : third[2];
          addJob(`${who} ${modal} ${third[3]}`, sentence);
        return "job";
      }
    }

    const stopDoing = STOP_DOING.exec(text);
    if (stopDoing) {
      out.limits.push(`Stop ${stopDoing[1].trim()}`);
      around.push(text);
      return "other";
    }

    if (STOP_FIX.test(text)) {
      const [stop, ...then] = text.split(COMMA_ORDER);
      addJob(stop, sentence);
      for (const order of then) classify(order.replace(/^and\s+/i, ""), depth + 1);
      return "job";
    }

    // "We're rebuilding our own version of it": the plan, said as what we are doing.
    const making = PROGRESSIVE.exec(text);
    if (making) {
      const stem = making[1];
      const verb = [stem, `${stem}e`, stem.replace(/(\w)\1$/, "$1")].find((word) => MAKING.test(word));
      if (verb && wordCount(making[2]) >= 2) {
          addJob(`${verb} ${making[2]}`, sentence);
        return "job";
      }
    }

    const forbidden = FORBID.exec(text);
    if (forbidden) {
      const rest = forbidden[2].trim();
      const line = `${/^never$/i.test(forbidden[1]) ? "Never" : "Do not"} ${rest}`;
      (isDrive(rest.split(BECAUSE)[0]) ? out.drive : out.limits).push(line);
      around.push(text);
      return "other";
    }

    // "Keep going until it is all done" says how to work.
    if (text.search(DRIVE_PHRASE) >= 0 && isDrive(text.split(BECAUSE)[0])) {
      out.drive.push(capital(squeeze(text.replace(CHEER, "")).replace(/^[,\s]+|[,\s]+$/g, "")));
      around.push(text);
      return "other";
    }

    const verb = VERB.exec(text);
    if (verb && !(NOUNISH.test(verb[1]) && STATEMENT.test(text))) {
      const [head, ...reasons] = text.split(BECAUSE);
      const reason = reasons.join(" because ");
      const problem = reason ? problemOf(reason) : undefined;
      const order = head.replace(/^(?:(?:please|just|also|then|go ahead and|go and)\s+)+/i, "");
      if (isDrive(order)) {
        out.drive.push(capital(squeeze(order.replace(CHEER, "")).replace(/^[,\s]+|[,\s]+$/g, "")));
        around.push(text);
        return "other";
      }
      if (EMPTY_ORDER.test(order)) {
        around.push(text);
        return "other";
      }
      if (AMBITION.test(order)) {
        out.headline = capital(order.replace(AMBITION_LEAD, "").replace(/^(make \S+(?: app| product)?) (?:be|become|into) /i, "$1 "));
        around.push(text);
        return "other";
      }
      let added = false;
      const gerunds = /^(?:work on|keep|continue|start|go on) (\w+ing\b.*)$/i.exec(order);
      const imperative = (phrase: string) => {
        const found = /^(\w+?)ing\b(.*)$/i.exec(phrase.trim());
        if (!found) return undefined;
        const stem = found[1];
        return [stem, `${stem}e`, stem.replace(/(\w)\1$/, "$1")].map((word) => `${word}${found[2]}`).find((candidate) => VERB.test(candidate) && wordCount(candidate) >= 2);
      };
      const listed = gerunds ? gerunds[1].split(/,\s*(?:as well as|and also|plus|and|also)\s+|,\s+|\s+as well as\s+|\s+and\s+(?=\w+ing\b)/i).map(imperative) : [];
      const pieces = listed.length >= 2 && listed.every(Boolean) ? (listed as string[]) : order.split(/\s+and\s+(?=make it so\b|then\b)/i);
      for (const piece of pieces) {
        const job = piece.replace(/^then\s+/i, "").trim();
        if (wordCount(job) < 3 || (DANGLING.test(job) && problem)) continue;
          addJob(job, sentence);
        added = true;
      }
      if (problem) addJob(`Fix: ${lowerLead(they(problem))}`, sentence);
      if (!added && !problem) around.push(text);
      return added || problem ? "job" : "other";
    }

    // "I see you did some work, use tact on tact, please list on more registries": the orders start after the commas.
    if (depth < 2) {
      const parts = text.split(COMMA_ORDER);
      if (parts.length >= 2) {
        let any = false;
        // "The pricing page looks bad, make the headline bigger": what was said before the order is what the order is about.
        let lead = "";
        parts.forEach((part, index) => {
          const jobsBefore = out.jobs.length;
          const talkBefore = talk.length;
          const kind = classify(part, depth + 1);
          if (kind === "job") any = true;
          const said = talk.length > talkBefore ? talk[talk.length - 1] : "";
          if (index === 0 && kind === "other" && wordCount(said) >= 3 && !REMARK.test(said) && !MOOD.test(said)) lead = said;
          else if (lead && kind === "job" && out.jobs.length > jobsBefore) {
            if (!out.context[jobsBefore]) out.context[jobsBefore] = clip(lead, 120);
            const at = talk.lastIndexOf(lead);
            if (at >= 0) talk.splice(at, 1);
            lead = "";
          }
        });
        return any ? "job" : "other";
      }
    }

    const problem = problemOf(text);
    if (problem) {
      addJob(`Fix: ${lowerLead(they(problem))}`, sentence);
      return "job";
    }
    if (GENERIC_ORDER.test(text) && !STATEMENT.test(text) && wordCount(text) >= 3) {
      addJob(text, sentence);
      return "job";
    }
    // A bare list right after an ask adds to it: "Deal finding, crypto trading."
    const items = text.split(/,\s*(?:and\s+)?|\s+and\s+/).map((item) => item.trim()).filter(Boolean);
    const lastJob = out.jobs.length - 1;
    if (lastJob >= 0 && sinceJob <= 2 && items.length >= 2 && !/\?\s*$/.test(sentence) && items.every((item) => wordCount(item) <= 4 && /[a-z]{4,}/i.test(item.replace(/\b(?:just|what|that|this|then|well|yeah|okay|right|like|really|stuff|things?|something|anything|everything)\b/gi, ""))) &&
      !/\b(?:is|are|was|were|am|i|we|you|they|it|he|she|need|want|should|must|can|will|not)\b|n't\b/i.test(text)) {
      out.also[lastJob] = clip([out.also[lastJob], lowerFirst(text)].filter(Boolean).join(", "), 120);
      return "other";
    }
    around.push(text);
    const question = /\?\s*$/.test(sentence);
    if (depth === 0 && wordCount(whole) >= 4 && (question ? !/^(?:can you believe|you know|right|see|isn't it|is that)\b/i.test(whole) : /^(?:from now on|going forward|always)\b/i.test(whole))) {
      firm.push(question ? `${whole}?` : whole);
      return "other";
    }
    // A condition with no ask after it is still something said: keep the sentence whole.
    talk.push(depth === 0 ? whole : text);
    return "other";
  };

  for (const sentence of sentences) {
    const kind = classify(sentence);
    const named = [...sentence.matchAll(ACTORS)].pop()?.[1];
    if (named) {
      actor = named.toLowerCase();
      actorAge = 0;
    } else actorAge += 1;
    previous = clean(sentence);
    previousWasJob = kind === "job";
    if (kind !== "job") sinceJob += 1;
  }
  out.around = around.join(". ");
  const used = Object.values(out.context).map((line) => line.replace(/…$/, ""));
  out.details.push(...firm.slice(0, 6).map((line) => clip(capital(line), 220)));
  for (const line of talk) {
    if (out.details.length >= 5 || out.details.join(" ").length > 520) break;
    if (wordCount(line) < 4 || REMARK.test(line) || MOOD.test(line) || used.some((seen) => line.startsWith(seen))) continue;
    out.details.push(clip(capital(line), 220));
  }
  return { ...out, asks };
}

/** The first words of each job, for a one-line goal: as many as fit, then how many more there are. */
export function dictatedGoal(read: Dictation, project: string): string {
  const named = project && project !== "global";
  const head = read.headline
    ? read.headline.replace(/^make (?:it|this|that)\b/i, named ? `Make ${project}` : "Make it")
    : `Do all ${read.jobs.length} asks${named ? ` for ${project}` : ""}`;
  // A few asks fit whole; a long list shows the first words of each.
  const whole = `${head}: ${read.jobs.map(lowerFirst).join("; ")}`;
  if (whole.length <= 300) return whole;
  const parts: string[] = [];
  let used = head.length + 12;
  for (const job of read.jobs) {
    const label = lowerFirst(job);
    const short = label.length > 60 ? `${label.slice(0, 57).replace(/\s+\S*$/, "")}…` : label;
    if (used + short.length + 2 > 215 && parts.length >= 3) break;
    parts.push(short);
    used += short.length + 2;
  }
  const more = read.jobs.length - parts.length;
  return `${head}: ${parts.join("; ")}${more > 0 ? `; +${more} more under contract.jobs` : ""}`;
}

/**
 * The message as a prompt an agent can act on: the goal, every ask numbered,
 * what is out of scope, how to work and when it is done. Built only from the
 * user's sentences, so it can drop filler but cannot add a requirement.
 */
export function dictatedPrompt(read: Dictation, project: string, constraints: string[] = []): string {
  const named = project && project !== "global";
  const lines: string[] = [];
  lines.push(`Goal: ${read.headline ? read.headline.replace(/^make (?:it|this|that)\b/i, named ? `Make ${project}` : "Make it") : `Do all ${read.jobs.length} asks below${named ? ` for ${project}` : ""}`}.`);
  lines.push(`Jobs (${read.jobs.length}, do every one, in this order):`);
  read.jobs.forEach((job, index) => {
    lines.push(`${index + 1}. ${job}${read.also[index] ? ` (also: ${read.also[index]})` : ""}${read.context[index] ? ` (said after: "${read.context[index]}")` : ""}`);
  });
  if (read.later.length > 0) {
    lines.push(`Asked after those (${read.later.length}, kept as open asks: do each once the jobs are done):`);
    read.later.forEach((ask, index) => lines.push(`${read.jobs.length + index + 1}. ${ask}`));
  }
  const unread = read.dropped - read.later.length;
  if (unread > 0) lines.push(`${unread} more ${unread === 1 ? "ask was" : "asks were"} said after these: read the original message for them.`);
  if (read.scope.length) lines.push(`Scope: ${read.scope.join(" ")}`);
  const limits = [...new Set([...read.limits, ...constraints])];
  if (limits.length) lines.push(`Limits: ${limits.join("; ")}.`);
  const alsoSaid = read.details.length ? `Also said: ${asSentences(read.details)}` : "";
  if (read.fixes.length) lines.push(`Corrected while speaking: ${read.fixes.join("; ")}.`);
  if (read.definitions.length) lines.push(`Your words: ${read.definitions.map((entry) => `"${entry.phrase}" means ${entry.means}`).join("; ")}.`);
  if (read.drive.length) lines.push(`How to work: ${[...new Set(read.drive)].join("; ")}. Keep going until every job is done or blocked only on the user.`);
  lines.push("Done when: each job has a check that was run and its result, anything blocked names exactly what the user must do, and the report lists all of them once.");
  // What else was said is kept while the prompt stays shorter than the message it came from.
  if (alsoSaid && lines.join("\n").length + alsoSaid.length + 1 < read.chars) lines.splice(lines.length - 1, 0, alsoSaid);
  return lines.join("\n");
}

/** What else was said that the prompt had no room for: the start reply carries it beside the prompt, so nothing goes missing silently. */
export function leftOutOfPrompt(read: Dictation, prompt: string): string[] {
  return read.details.filter((line) => !prompt.includes(line));
}
