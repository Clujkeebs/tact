/**
 * Whether a saved preference has any bearing on the request.
 *
 * A way of working ("short replies", "no emoji") applies to every job and always fits.
 * A taste about one part of life ("baseball before football") fits only when the request
 * is about it: sent with a code change, it teaches the agent to skip the whole list.
 * When a preference is about nothing named here it stays, so nothing is lost by guessing.
 */
import { isScreenWork } from "./skill-fit";

/** What the preference is about, and the wider words that make a request about it too. */
const TASTES: [RegExp, RegExp][] = [
  [
    /\b(?:baseball|football|basketball|soccer|hockey|tennis|cricket|rugby|premier league|nba|nfl|mlb|nhl|playoffs?|match-?ups|live games)\b/i,
    /\b(?:sports?|baseball|football|basketball|soccer|hockey|tennis|cricket|rugby|league|nba|nfl|mlb|nhl|playoffs?|match-?(?:es|ups?)|teams?|games?|scores?|fixtures?|watch\w*|tv|tonight|stream\w*|tickets?)\b/i,
  ],
  [
    /\b(?:movies?|films?|tv shows?|series to watch|playlists?|genres?)\b/i,
    /\b(?:movies?|films?|tv|shows?|series|watch\w*|cinema|tonight|music|songs?|playlists?|genres?|albums?|podcasts?|stream\w*)\b/i,
  ],
  [
    /\b(?:recipes?|cuisines?|restaurants?|(?:my|for) (?:breakfast|lunch|dinner)|spicy food|coffee order)\b/i,
    /\b(?:recipes?|cuisines?|restaurants?|breakfast|lunch|dinner|meals?|food|eat\w*|cook\w*|snacks?|grocer\w*|menus?|party|catering|drinks?|coffee)\b/i,
  ],
  [
    /\b(?:aisle seats?|window seats?|layovers?|airlines?|red-?eyes?|hotels?)\b/i,
    /\b(?:flights?|fly\w*|airlines?|airports?|hotels?|trips?|travel\w*|vacations?|holidays?|visit\w*|stay\w*|seats?|book(?:ing)?|itinerar\w+)\b/i,
  ],
];
/** What someone must not eat is never left out, however the request is worded. */
const SAFETY = /\b(?:allerg\w+|intoleran\w+|coeliac|celiac|diabet\w+|medical|medication)\b/i;

/** Taste in how pages look. It has nothing to say about work no one sees. */
const LOOKS = /\b(?:typography|typefaces?|marketing type|fonts?|colou?r (?:palettes?|schemes?)|gradients?|hero (?:images?|sections?)|decorative|(?:ai|generic|template)[- ](?:\w+[- ])?looking|visual (?:style|design))\b/i;
const CODE = new Set(["bugfix", "feature", "refactor", "test", "review", "docs", "ops"]);
/** Not known to be a job of its own kind: the words alone are too little to leave a taste out. */
const OPEN = new Set(["general", "research", "goal"]);

/** How to work and how to answer. True of any job, so worth sending when nothing else in the request points to it. */
const WAY_OF_WORKING =
  /\b(?:repl(?:y|ies)|answers?|respon\w+|messages?|reports?|reporting|summar\w+|explain\w*|explanations?|ask(?:s|ed|ing)?|questions?|confirm\w*|approv(?:e|al)|permission|tone|short|brief|concise|direct|simple|plain|jargon|emojis?|bullets?|dash(?:es)?|markdown|spelling|english|language|words?|step by step|one at a time|tests?|tested|commits?|branch(?:es)?|verify(?:ing)?|check(?:s|ed|ing)?|prove\w*|proof|demos?|finish\w*|figure it out|don'?t stop|give up|always|never|every (?:time|task|job|message)|from now on)\b/i;

/**
 * about: the request is about this taste, so it goes first.
 * working: a way of working, for any job.
 * other: about something, not clear what. Sent only when there are few enough to send them all.
 * none: about another part of life or work.
 */
export type Bearing = "about" | "working" | "other" | "none";

export function preferenceBearing(text: string, request: string, kind: string): Bearing {
  if (SAFETY.test(text)) return "working";
  if (LOOKS.test(text)) {
    if (LOOKS.test(request) || (!OPEN.has(kind) && isScreenWork(request))) return "about";
    if (CODE.has(kind)) return "none";
  }
  const tastes = TASTES.filter(([said]) => said.test(text));
  if (tastes.some(([, asked]) => asked.test(request))) return "about";
  if (tastes.length > 0) return OPEN.has(kind) ? "other" : "none";
  return WAY_OF_WORKING.test(text) ? "working" : "other";
}

/** The words a rule needs to say "use Tact every time" and nothing more. */
const HABIT = new Set(
  "a all always and any at before after begin by call calls calling chat chats claude do each end every everything finish first for in is it job jobs mcp message messages must never on please project request run session skip start starting task tasks tact the then this to tool tools use using with without work working".split(" "),
);

/**
 * A rule that only tells the agent to use Tact. Whoever reads it is already doing so, and people save it
 * several times over. One stray word is allowed: it is usually "everything", typed in a hurry.
 */
export function onlySaysUseTact(text: string): boolean {
  if (!/\b(?:use|call|run|start with)\s+(?:the\s+)?tact\b/i.test(text)) return false;
  const said = text.toLowerCase().split(/[^\p{L}\p{N}']+/u).filter(Boolean);
  return said.filter((word) => !HABIT.has(word)).length <= 1;
}
