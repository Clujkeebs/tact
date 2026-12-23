import type { MissionKind } from "./mission";

/**
 * Whether a number guessed from one word of a request can measure that request.
 * "Conversion" is also cents to dollars and a loft, "launch" is also a poem, "faster" is also hair.
 * A number the user stated or saved never comes through here. When nothing fits, there is no number.
 */

/** Something whose time can be measured by running it. */
const RUNS =
  /\b(?:pages?|(?:web)?sites?|homepage|shop|store|apps?|api|apis|endpoints?|builds?|bundle|deploys?|quer(?:y|ies)|n\+1|checkout|dashboard|search|(?:test )?suite|tests|ci|pipeline|scripts?|imports?|exports?|servers?|backend|frontend|database|db|cache|computer|laptop|pc|mac|phone|macbook|startup|boot|load(?:s|ing)?|render\w*|images?|photos|video|upload|download|function|loop|code|cli|command|job|worker|sync|login|form|signup|list|table|feed|scroll\w*|animation|ui|chat|bot|agent|agents|response|onboarding|workflow|automation|product|software|tool|plugin|extension|game|(?:train|training) (?:a |my |the |our )?(?:\w+ )?model)\b/;
const NOT_RUN = /\b(?:swim\w*|run faster|running|hair|novel|chapter|story|book|(?:the|by|my) train|drive|commute|marathon|grow my|shipping (?:rates?|costs?|address|label|fee)|ship it|ship (?:the|this) (?:order|parcel|package)|playback speed|slow motion|0?\.\d+x|speed dating|quickly explain|fast food|fasting|breakfast|load[- ]bearing|laundry)\b/;

/** Conversion as arithmetic, units, faith or building work, and sign up as a thing that is broken. */
const NOT_CONVERSION =
  /\b(?:cents?|dollars?|euros?|eur|usd|gbp|currenc\w+|type conversion|date conversion|time ?zones?|nan|miles|km|kilomet\w+|celsius|fahrenheit|units?|loft|garage|barn|van|catholic\w*|islam|judaism|christian\w*|religio\w+|format\w*|pars\w+|pdf|csv|spam|captcha|broke|broken|wrong|conversion tag|pixel|file)\b/;
const WANTS_MORE = /\b(?:improv\w*|increas\w*|raise|boost|grow\w*|more|higher|better|lift|double|get|up|optimi[sz]e\w*|low|poor|only|rate|want|convert(?:s|ing)?|landing page|opt[- ]?in)\b|%/;

const NOT_A_LAUNCH =
  /\b(?:poem|story|essay|proofread|release train|slides?|(?:write|sing) (?:a|me a) song|part(?:y|ies)|rocket|nasa|missile|dev server|browser|firefox|chrome|safari|simulator|emulator|localhost|branch|tag|404s?|500s?|error|white screen|after (?:the )?(?:deploy|launch)|flag|hold the release|release notes|changelog|dependency|package|won'?t (?:launch|start|open)|doesn'?t (?:launch|start|open)|before we (?:launch|go live)|ship it|fix|shipping)\b/;
const A_LAUNCH = /\b(?:launch\w*|go(?:es|ing)? live|releas(?:e|ing)|announc\w+|product hunt)\b/;

const NOT_MARKETING =
  /\b(?:d ?& ?d|dnd|dungeons?|quest|villain|backstory|party (?:is|of|level)|circular import|import job|(?:campaign|marketing) (?:model|table|field|column|endpoint|api|component|enum|page|flag)|feature flag|regression|summari[sz]e|kpis|make a rule|analytics (?:are|is) wrong|shows? zero|timed out|bug|refactor|staging)\b/;
const GROWS = /\b(?:campaigns?|ads?|advert\w*|market(?:ing)?|promot\w+|roas|(?:get|find|win|reach|more|new|first)\b.{0,30}\b(?:customers|users|clients|signups|subscribers|subs|leads|buyers)|grow|audience|funnel|outreach|growth|viral)\b/;

const REVENUE = /\b(?:improv\w*|increas\w*|grow\w*|raise|boost|more|make|earn|get|double|hit|reach|higher)\b[^.!?]{0,40}\b(?:sales|revenue|mrr|money|profit)\b/;
const NOT_REVENUE = /\b(?:sales (?:team|pitch|deck|page|rep|reps|call|calls|training|report|tax|table|order|orders)|regression|report|before spending|spreadsheet|dashboard|chart)\b/;
const PEOPLE = /\b(?:improv\w*|increas\w*|grow\w*|raise|boost|more|get|gain|double|hit|reach|win|first|new|find)\b[^.!?]{0,30}\b(?:users|customers|followers|audience|growth|clients)\b/;
const NOT_PEOPLE = /\b(?:customer (?:service|support|table|record|records|email|model|page|list)|(?:for|let|to|from|when|if|as) (?:the |our |new |trial |my |all )?(?:users?|customers?)|hitting|reached|(?:users?|customers?) (?:say|says|can|cannot|can'?t|see|table|model|page|list|id)|quotes from)\b/;

/** An existing product as a whole, or its code: the only thing a count of found problems can stand for. */
const WHOLE_PRODUCT = /\b(?:improv\w*|better|optimi[sz]e\w*|polish|harden|quality|tune|tighten)\b/;
const NOT_PRODUCT =
  /\b(?:my (?!app\b|code\w*|repo\b|product\b|site\b|tool\b|api\b|project\b|agents?\b|server\b)|seo|cv|resume|résumé|letter|essay|chess|sleep|posture|stocks?|portfolio|dividends?|rating|ads?|newsletter|open rate|copy|spacing|headline|contrast|meta titles?|keywords?|photos?|reviews|slides|deck|pitch|look\w*|sad|design|route)\b/;

/** A rate, score or count the request names: "improve our support response rate" is measured by that rate. */
const NAMED =
  /\b(?:improv\w*|increas\w*|rais\w*|boost\w*|lower\w*|reduc\w*|cut|cutting|optimi[sz]\w*|grow\w*|better|fix|get|is|get up|drop\w*)\s+(?:(?:my|our|the|its?|their)\s+)?((?:[a-z][a-z-]*\s+){0,3}?(?:rate|rates|score|scores|rating|retention|churn|response time|bounce|coverage|accuracy|uptime|nps|ctr|cpa|roas|pace|weight))\b(?! (?:limit\w*|card|field|column|table|component|calculator|page|of the|tracker|button))/;

/** "The lighthouse score is 54, get it to 90": the number comes first. */
const NAMED_FIRST = /(?:^|[.,;] |\b(?:my|our|the)\s+)((?:[a-z][a-z-]*\s+){1,2}?(?:rate|score|rating|coverage|uptime|churn|retention))\s+(?:is|was|dropped|fell|went)\b(?=[^.!?]*\d)/;

export function namedNumber(text: string): string | undefined {
  // "The score is always 0 for new users" is a defect.
  if (/\b(?:always|still|shows?|wrong|stuck) (?:at )?(?:0|zero|nan|blank|empty)\b/.test(text)) return undefined;
  const first = NAMED_FIRST.exec(text)?.[1]?.replace(/^(?:my|our|the)\s+/, "").trim();
  if (first && !/\b(?:and|or|with|that|of|for|to|in|on|if)\b/.test(first)) return first;
  const name = NAMED.exec(text)?.[1]?.replace(/\s+/g, " ").trim();
  if (!name || /\b(?:and|or|with|that|of|for|to|in|on)\b/.test(name)) return undefined;
  return name.replace(/\brates$/, "rate").replace(/\bscores$/, "score");
}

/** "Goal is 500 preorders": the person said what to count and how many. */
export function namedTarget(text: string): string | undefined {
  const found = /\b(?:goal|target|aim)(?: is|:| of)? (?:to (?:get|reach|hit|sell) )?(\d[\d,.]*k?) ((?:new |paid |first )?(?:pre-?orders?|orders|sales|signups|sign-ups|bookings|customers|users|subscribers|subs|members|downloads|installs|visits|visitors|tickets|leads|registrations|followers|reviews|copies|enquiries|calls|demos))\b/.exec(text);
  return found ? `${found[2]}, target ${found[1].replace(/[.,]$/, "")}` : undefined;
}

/** "The booking page takes forever, speed it up": a page that is slow is measured by its load time, not its looks. */
export const slowPage = (text: string): boolean =>
  /\b(?:takes? (?:forever|ages|too long|so long)|(?:is|are|loads?|so|really|too|super|feels) (?:\w+ )?(?:slow|slowly|sluggish|laggy)|speed (?:it|this|that|them|up)|load faster)\b/.test(text) && /\b(?:page|site|website|homepage|dashboard)\b/.test(text) && !/\b(?:redesign|animation|video|look)\b/.test(text);

/** The guessed number when it can measure this request, else an empty string. */
export function fitMetric(metric: string, request: string, kind: MissionKind, project?: string): string {
  const text = request.toLowerCase().replace(/[‘’]/g, "'");
  switch (metric) {
    case "the one number the user cares most about for this project":
      if (/\bconversions\b/.test(text) && fitMetric("visit-to-signup conversion rate", request, kind)) return "visit-to-signup conversion rate";
      if (/\bperformance\b/.test(text) && /\b(?:page|site|website)\b/.test(text)) return "page load time, median of 5 runs, in seconds";
      if (/\bquer(?:y|ies)\b/.test(text) && /\b(?:optimi[sz]e|takes?|slow)\b/.test(text)) return "query time, median of 5 runs";
      return namedNumber(text) ?? "";
    case "problems a repeatable check finds (failing tests, evals or defects), counted before and after":
      return namedNumber(text) ?? (WHOLE_PRODUCT.test(text) && !NOT_PRODUCT.test(text) ? metric : "");
    case "time to finish the main task, median of 5 runs, in seconds":
      return kind !== "launch" && (Boolean(project) || RUNS.test(text)) && !NOT_RUN.test(text) ? metric : "";
    case "visit-to-signup conversion rate":
      return WANTS_MORE.test(text) && !NOT_CONVERSION.test(text) ? metric : "";
    case "launch-day visits and signups":
      return A_LAUNCH.test(text) && !NOT_A_LAUNCH.test(text) ? metric : "";
    case "signups from each channel":
      return GROWS.test(text) && !NOT_MARKETING.test(text) ? metric : "";
    case "weekly active users":
      return PEOPLE.test(text) && !NOT_PEOPLE.test(text) ? metric : (namedNumber(text) ?? "");
    case "revenue per week":
      return REVENUE.test(text) && !NOT_REVENUE.test(text) ? metric : "";
    case "errors per day in the logs":
      return /\b(?:logs?|errors per|error rate|in production|every day|all the time|keep(?:s)? (?:getting|seeing)|sentry|users (?:see|get|report))\b/.test(text) ? metric : "";
    default:
      return metric;
  }
}
