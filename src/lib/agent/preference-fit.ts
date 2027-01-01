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

export function preferenceFits(text: string, request: string, kind: string): boolean {
  if (SAFETY.test(text)) return true;
  if (LOOKS.test(text) && CODE.has(kind) && !LOOKS.test(request) && !isScreenWork(request)) return false;
  if (OPEN.has(kind)) return true;
  const about = TASTES.filter(([said]) => said.test(text));
  return about.length === 0 || about.some(([, asked]) => asked.test(request));
}
