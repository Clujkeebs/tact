import type { MissionKind } from "./mission";
import { workSort } from "./work-sort";

/** "No refactoring", "dont refactor", "after the refactor": the word is there, the job is not. */
const RULED_OUT = [
  /\b(?:no|not|without|don'?t|do not|never|avoid)\b(?:(?!\b(?:just|but|then|instead|only)\b)[^.;!?\n]){0,80}?\brefactor(?:s|ing)?\b(?! (?:the|my|our|this|that|it|its|all|every)\b)/g,
  /\b(?:treat\w*|read|count\w*|seen?|call\w*|class\w*) (?:it |this |them )?as (?:an? )?refactor\w*/g,
  /\b(?:broken?|broke|fail\w*|wrong|crash\w*|since|stopped)\b[^.;!?\n]{0,30}\b(?:after|since|from) (?:the |our |my |last |that )*refactor\w*/g,
  // "Since the refactor on Tuesday, signatures fail", "someone refactored the login page and now the link 404s".
  /\b(?:ever )?(?:since|after) (?:the |our |my |last |that |i |we |someone |somebody )*refactor(?:ed|ing)?\b(?=.*\b(?:fail\w*|errors?|broken?|broke|wrong|crash\w*|404|500|stopped|not working|get it working|doesn'?t|does not|can'?t|won'?t)\b)/g,
  /\brefactored\b(?=.*\bnow\b.*\b(?:fail\w*|errors?|broken?|wrong|crash\w*|404|500|goes|gets?|doesn'?t|does not|can'?t|won'?t)\b)/g,
  /\brefactor(?:ing)? (?:isn'?t|is not) (?:what|needed|necessary|the)\b/g,
];
const STILL_ONE = /\b(?:refactor\w*|tech(?:nical)? debt|dead code|dedup\w+|duplicated? code|clean ?up|tidy|simplify|restructure|reorgani[sz]e)\b/;
const BROKEN = /\b(?:fix\w*|bugs?|broken?|broke|fail\w*|wrong|crash\w*|typos?)\b/;

/** Things people tidy that are not code. */
const EVERYDAY =
  /\b(?:garage|kitchen|bedroom|house|room|desk|closet|wardrobe|garden|shed|attic|inbox|e?mails?|notes?|grammar|csv|spreadsheet|excel|crm|contacts?|contact list|(?:customer|guest|price|mailing) list|survey|photos?|pictures|drive|cv|resume|résumé|recipe|audio|podcast|recording|routine|schedule|meal plan|menu|diary|calendar|budget|finances|essay|letter|receipts|bookmarks|desktop|downloads|playlist|product tags|listings|test accounts|records|angry|sign)\b/;
const CODE =
  /\b(?:code\w*|component|module|parser|service|function|state|logic|scripts?|repo|repository|reducer|api|css|scss|endpoints?|class(?:es)?|hooks?|(?:cron|import|nightly|background|sync) jobs?|sync|imports?|importer|import script|middleware|handlers?|renderer|feature flags?|types?|typescript|utils?|lint|eslint|seeds?|fixtures?|tests?(?! (?:accounts?|users?|orders?|records?|customers?)\b)|ci|branch(?:es)?|commits?|schema|migrations?|quer(?:y|ies)|table|database|db|cli|package|dependency|dependencies|pipeline|docker|iam|permissions|server|backend|frontend|store|calculator|tracker|checker|validation|\w+\.(?:ts|tsx|js|jsx|py|go|rb|sql|css))\b/;

/** A request read as a refactor, read again: a bug fix that rules one out, tidying that is not code, or a real refactor. */
export function settleRefactor(kind: MissionKind, request: string, classify: (text: string) => MissionKind): MissionKind {
  if (kind !== "refactor") return kind;
  const text = request.toLowerCase().replace(/[‘’]/g, "'");
  const rest = RULED_OUT.reduce((left, pattern) => left.replace(pattern, " "), text);
  if (rest !== text && !STILL_ONE.test(rest.replace(/\bno (?:\w+ )?clean ?up\b/g, " "))) {
    // Named as the cause of a fault, the refactor is over and the fault is the job.
    if (RULED_OUT.slice(2, 5).some((pattern) => new RegExp(pattern.source).test(text))) return "bugfix";
    const again = classify(rest);
    // "Don't refactor anything, just stop the date picker landing on the wrong day" is a fix, not a new page.
    return ["refactor", "general", "build"].includes(again) && !/\b(?:build|create|make (?:me |us )?an?|new page)\b/.test(rest) && (BROKEN.test(rest) || /\b(?:just|only) (?:stop|need|make|get)\b|\bneed it to work\b/.test(rest)) ? "bugfix" : again;
  }
  if (EVERYDAY.test(text) && !CODE.test(text)) return "general";
  return kind;
}

const FASTER = /\b(?:faster|(?:finish|run|load|return)(?:es|s)? in (?:under )?(?:\d+ )?(?:ms|seconds|a second)|quicker|speed (?:up|it up)|slow|latency|(?:boost|improve|better) (?:the )?performance|performance of|takes? \d+ ?(?:ms|s|secs?|seconds?|minutes?|mins?))\b/;
const MOVE = /\b(?:switch|migrate|move)\b[^.;!?\n]{0,40}?\bfrom (?:\S+ ){1,3}to (?:a |an |the )?(?:real |proper |managed )?(?:database|db|server|cloud|host\w*)\b|\b(?:rewrite|redo|rebuild)\b[^.;!?\n]{0,40}? in (?:rust|go|python|typescript|kotlin|swift|elixir|java)\b|\b(?:switch|move|migrate|port|convert)\b[^.;!?\n]{0,60}?\b(?:from \S+ to|to (?:postgres\w*|mysql|sqlite|mongo\w*|hono|express|fastify|trpc|graphql|rest|pnpm|npm|yarn|bun|vitest|jest|tailwind|go|rust|python|aws|gcp|vercel|railway|kubernetes|docker|supabase|react|vue|svelte|next(?:js)?|python 3))\b/;
const REMOVE = /(?:^|[.;,!?\n] ?|\b(?:and|then|please|just|can (?:we|you|i)|could you|let'?s|to) )(?:remove|delete|drop|get rid of|take out)\b/;
/** Removing these leaves the program doing exactly what it did. */
const NO_EFFECT = /\b(?:dead|unused|duplicat\w*|dedup\w*|console(?:\.| )?logs?|comments?|unreachable|leftover|refactor\w*|rename|clean ?up|tidy)\b/;

export type Change = "faster" | "move" | "remove" | "tidy";

/** What a refactor-like request really changes, when "behaviour is unchanged" is the wrong finish line for it. */
export function changeOf(kind: MissionKind, request: string): Change | undefined {
  const text = request.toLowerCase().replace(/[‘’]/g, "'");
  if (kind === "general" || kind === "feature" || kind === "build") {
    const sort = workSort(request);
    if (sort === "faster" || sort === "move" || sort === "remove") return sort;
  }
  if (kind === "general") return /\b(?:clean ?up|tidy(?: up)?|dedup\w*|reorgani[sz]e)\b/.test(text) && EVERYDAY.test(text) && !CODE.test(text) && !/\b(?:sign for|poster|rewrite|reword|write)\b/.test(text) ? "tidy" : undefined;
  if (kind !== "refactor") return undefined;
  if (/\brefactor\w*\b/.test(text)) return undefined;
  if (FASTER.test(text)) return "faster";
  if (MOVE.test(text)) return "move";
  return REMOVE.test(text) && !NO_EFFECT.test(text) ? "remove" : undefined;
}
