import { z } from "zod";
import { buildUtmUrl } from "../ads/exports";
import type { Store } from "../store/types";
import { cleanText, cutText } from "./memory";

/**
 * Marketing engine: one plan every connected assistant reads, drafts against
 * and reports to.
 *
 * A person who runs marketing through several assistants gets a different plan
 * from each of them. This module keeps the plan in the account instead: the
 * product, audience, offer, proof, voice, goal and channels, then the campaigns,
 * the creatives and the numbers that came back. Every assistant gets the same
 * answer to "what is the plan" and "what is next".
 *
 * It is a record and a judge, never an actor. Nothing here posts, sends or
 * spends, and nothing here calls a model or the network. The rules it enforces:
 *
 * - A creative starts as a draft. It moves to approved only when the write
 *   carries `approved_text` identical to the stored text, so the assistant must
 *   have put that exact text in front of the user. Only an approved creative
 *   can go live, and a text change sends it back to draft.
 * - A campaign goes live only with an approved creative, and campaign budgets
 *   on a channel cannot add up past the budget the plan gives that channel.
 *   Marking a creative live marks its draft or ready campaign live with it.
 * - Numbers are arithmetic: sums, ratios and fixed decision lines, the same
 *   thinking as src/lib/ads/metrics.ts. A ratio is left out when its
 *   denominator is zero.
 * - A plan write names its plan unless it can only mean main, so one product's
 *   plan is never overwritten with another's.
 *
 * Storage is one JSON document per account in the store's key/value cache with
 * a one-year TTL refreshed on every write, holding plans by project. The cache
 * has no compare-and-set and the account lock is not re-entrant, so this module
 * takes no lock: the caller wraps `marketingPlan` in withAccountLock.
 * `marketingBrief` only reads. Removed on account deletion through
 * `clearMarketing`.
 */

const TTL_SECONDS = 60 * 60 * 24 * 365;
const key = (userId: string) => `marketing:v1:${userId}`;

export const MARKETING_TOOL_NAME = "marketing_plan";

export const MARKETING_TOOL_TITLE = "Keep and follow the marketing plan";

export const MARKETING_TOOL_DESCRIPTION =
  "Keep the one marketing plan every connected assistant follows: product, audience, offer, proof, voice, goal, channels, campaigns, creatives and results. Call get before any marketing work, creative to draft a post or ad, result to log numbers and next to learn what to do now. Tact never posts or spends. You draft, show the user the exact text, then approve by sending status approved with approved_text identical to it. Use the campaign link so signups are credited. Other actions: save (plan fields), campaign, export (markdown) and clear. Use only facts in the plan: never invent numbers or proof. Free.";

export const MARKETING_ACTIONS = ["get", "save", "campaign", "creative", "result", "next", "export", "clear"] as const;
export const CAMPAIGN_STATUSES = ["draft", "ready", "live", "paused", "done"] as const;
export const CREATIVE_KINDS = ["post", "ad", "email", "reply", "video_script"] as const;
export const CREATIVE_STATUSES = ["draft", "approved", "live", "paused", "rejected"] as const;

export type MarketingAction = (typeof MARKETING_ACTIONS)[number];
export type CampaignStatus = (typeof CAMPAIGN_STATUSES)[number];
export type CreativeKind = (typeof CREATIVE_KINDS)[number];
export type CreativeStatus = (typeof CREATIVE_STATUSES)[number];

/**
 * Every cap and every decision line in one place. Counts drop or refuse, text
 * caps refuse with the number to send instead, and the decision lines are the
 * defaults a plan can replace with `plan.guardrails`.
 */
export const MARKETING_LIMITS = {
  /** Plans per account. */
  projects: 8,
  /** Campaigns per plan. */
  campaigns: 24,
  /** Creatives per campaign. */
  creatives: 40,
  /** Result rows kept per campaign. The oldest dates are dropped first and folded into one sum, so the totals stay true. */
  results: 120,
  /** The whole account document, serialized. A write past it is refused. */
  document_bytes: 600_000,
  /** Lines in next. */
  next: 6,
  /** Drafts listed under waiting_on_user. The rest are counted in waiting_more. */
  waiting: 5,
  /** marketingBrief: the longest line, the next lines kept, and the longest draft quoted in full. */
  brief: { line: 299, next: 3, text: 400 },
  /** The markdown export. Past it, whole campaigns are left out and named. */
  export_chars: 60_000,
  /** Creative text shown when one campaign is read in full. Past it, creatives are listed without their text. */
  detail_chars: 24_000,
  text: {
    id: 48,
    channel: 40,
    product: 200,
    offer: 300,
    item: 240,
    rule: 300,
    name: 120,
    metric: 120,
    purpose: 240,
    objective: 300,
    audience: 400,
    url: 500,
    utm: 80,
    note: 400,
    creative: 4000,
  },
  lists: { audience: 12, proof: 20, voice: 12, rules: 24, channels: 12 },
  /** A date before this is a typing slip in the year. */
  first_date: "2000-01-01",
  numbers: { money: 10_000_000, count: 1_000_000_000, cadence: 100 },
  /** A live campaign is asked for numbers when its last result row, or the day it went live when it has none, is this many days old. */
  results_stale_days: 3,
  /** Share of a campaign's total budget at which the user is asked what happens next. */
  budget_alert_share: 0.9,
  /** Window for the weekly cadence count. */
  cadence_days: 7,
  /** A plan not saved for this many days is put up for review. */
  plan_stale_days: 14,
  /**
   * Decision lines, in the order src/lib/ads/metrics.ts applies them. A plan
   * replaces the three targets with `plan.guardrails`. Without guardrails the
   * paying target follows the plan's price (price times payback_months), and
   * the signup target is the paying target divided by signups_per_paying.
   */
  decide: {
    /** Under this many clicks and under the pause spend, keep collecting. */
    min_clicks: 40,
    /** Months of revenue from one paying account to repay what it cost. */
    payback_months: 3,
    /** Target cost of one paying account in USD when the plan has no price and no guardrail. */
    paying_cost: 60,
    /** With no signup guardrail, one signup in this many is taken to pay. With paying_cost 60 that is 20 USD a signup. */
    signups_per_paying: 3,
    /** Pause when a signup costs more than the target times this. */
    pause_signup_cost_multiple: 2.5,
    /** Pause after spending the signup target times this with no signup. */
    pause_spend_multiple: 3,
    /** This many clicks with no signup points at the page or the link. */
    review_clicks_no_signup: 60,
    /** Paying accounts a campaign needs before a scale is suggested. */
    min_paying_to_scale: 2,
    /** Largest daily budget rise to suggest in one week. */
    scale_percent: 25,
  },
} as const;

const L = MARKETING_LIMITS;

export interface MarketingChannelLimit {
  name: string;
  /** Character limit for the post or body. Null where the channel has no fixed limit. */
  post: number | null;
  /** Character limit for the headline, title or tagline, where one exists. */
  headline?: number;
  /** What the headline is called on this channel. */
  headline_name?: string;
  /** Character limit for paid ad text where it is shorter than a post. */
  ad?: number;
  /** How the text is read: as one piece, as a first line then the rest, or one asset per line. */
  reads: "whole" | "headline_then_body" | "line_by_line";
  notes: string;
}

/**
 * Channel limits. Platforms change these without notice, so every finding
 * built from this table is a warning and never a block: the creative is saved
 * either way and the user decides.
 */
export const MARKETING_CHANNELS: readonly MarketingChannelLimit[] = [
  {
    name: "x",
    post: 280,
    reads: "whole",
    notes:
      "A link counts as 23 characters whatever its length. Paid accounts can post longer text. A website card headline is a separate field of up to 70 characters.",
  },
  {
    name: "reddit",
    post: 40_000,
    headline: 300,
    headline_name: "title",
    reads: "headline_then_body",
    notes:
      "The first line is read as the title. Feeds cut long titles, so put the point in the first 80 to 100 characters. Each community adds its own rules.",
  },
  {
    name: "google_search",
    post: 90,
    headline: 30,
    headline_name: "headline",
    reads: "line_by_line",
    notes:
      "Responsive search ad. Write one asset per line. A line of 30 characters or fewer is a headline. A longer line is a description and takes 90.",
  },
  {
    name: "linkedin",
    post: 3000,
    ad: 600,
    reads: "whole",
    notes:
      "A post takes 3000 characters. Sponsored content takes 600 of intro text, shows about 150 before the cut, and has a separate headline of up to 200.",
  },
  {
    name: "email",
    post: null,
    reads: "whole",
    notes: "No fixed limit. Write the subject on the first line. Gmail clips a message over about 102 KB.",
  },
  {
    name: "product_hunt",
    post: 260,
    headline: 60,
    headline_name: "tagline",
    reads: "headline_then_body",
    notes:
      "The first line is read as the tagline, the rest as the description. The description limit has been listed as 260 and as 500, so the lower one is used here.",
  },
  {
    name: "hacker_news",
    post: null,
    headline: 80,
    headline_name: "title",
    reads: "headline_then_body",
    notes:
      "The first line is read as the title. The guidelines ask for a plain title with no capitals for emphasis and no exclamation marks.",
  },
];

/** Returned with every result, so no assistant can say it was not told. */
export const MARKETING_RULES: readonly string[] = [
  "Draft only: never post, send or spend without the user's approval of the exact text.",
  "Use the campaign link so signups are credited.",
  "Log results with action result.",
  "Use only facts in plan.proof and plan.offer: never invent numbers, quotes or results.",
];

// ---------------------------------------------------------------------------
// Text
// ---------------------------------------------------------------------------

/** Creative text keeps its line breaks. Each line is cleaned like any other text and blank runs collapse to one. */
function cleanBlock(value: string): string {
  return value
    .replace(/\r\n?|[\u2028\u2029]/g, "\n")
    .split("\n")
    .map((line) => cleanText(line))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Lowercase letters, digits and hyphens. Not cut: the callers refuse or cut what is too long. */
function slug(value: string): string {
  return cleanText(value)
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

const CHANNEL_ALIASES = new Map<string, string>([
  ["twitter", "x"],
  ["twitter_ads", "x"],
  ["x_ads", "x"],
  ["x_com", "x"],
  ["google", "google_search"],
  ["google_ads", "google_search"],
  ["adwords", "google_search"],
  ["reddit_ads", "reddit"],
  ["linkedin_ads", "linkedin"],
  ["newsletter", "email"],
  ["producthunt", "product_hunt"],
  ["ph", "product_hunt"],
  ["hackernews", "hacker_news"],
  ["hn", "hacker_news"],
]);

function channelKey(value: string): string {
  const name = slug(value).replace(/-/g, "_");
  return CHANNEL_ALIASES.get(name) ?? name;
}

const round = (value: number, places = 2): number => {
  const factor = 10 ** places;
  return Math.round((value + Number.EPSILON) * factor) / factor;
};

const usd = (value: number): string => (Number.isInteger(value) ? `$${value}` : `$${value.toFixed(2)}`);

const plural = (count: number, one: string, many = `${one}s`): string => `${count} ${count === 1 ? one : many}`;

const listed = (items: string[], max = 8): string =>
  items.length <= max ? items.join(", ") : `${items.slice(0, max).join(", ")} and ${items.length - max} more`;

const dayOf = (iso: string): string => iso.slice(0, 10);

/** A copy without the fields that are undefined. */
const tidy = <T extends object>(value: T): T => Object.fromEntries(Object.entries(value).filter(([, item]) => item !== undefined)) as T;

const dayNumber = (date: string): number => Math.floor(Date.parse(`${dayOf(date)}T00:00:00Z`) / 86_400_000);

/** Whole days from one date to another. Negative when `to` is earlier. */
const daysBetween = (from: string, to: string): number => dayNumber(to) - dayNumber(from);

// ---------------------------------------------------------------------------
// Input
// ---------------------------------------------------------------------------

// Transport caps only. They sit far above MARKETING_LIMITS so that an over-limit
// value reaches the handler and comes back as status "invalid" with the number
// to send instead, rather than as a protocol error.
const WIRE = { line: 2000, block: 20_000, list: 100 } as const;

const one = () => z.string().max(WIRE.line).overwrite(cleanText);
const block = () => z.string().max(WIRE.block).overwrite(cleanBlock);
const lines = () => z.array(one()).max(WIRE.list);

const PlanInput = z.strictObject({
  product: one().optional().describe("One line: what it is and who it is for."),
  audience: lines().optional().describe("Who it is for, one group per item."),
  offer: one().optional().describe("What a new person gets and what it costs."),
  proof: lines().optional().describe("True, checkable facts only. Numbers in a creative are checked against this list."),
  voice: lines().optional().describe("Rules for tone and wording."),
  goal: z
    .strictObject({ metric: one().optional(), target: z.number().optional(), by: one().optional().describe("YYYY-MM-DD") })
    .optional()
    .describe("The one number to move: metric, target and an optional date."),
  price: z.number().optional().describe("USD per month per paying account. Used for payback."),
  channels: z
    .array(
      z.strictObject({
        name: one().optional(),
        purpose: one().optional(),
        cadence_per_week: z.number().optional(),
        budget_daily: z.number().optional(),
        budget_total: z.number().optional(),
      }),
    )
    .max(WIRE.list)
    .optional()
    .describe("Where the plan runs. name is x, reddit, google_search, linkedin, email, product_hunt, hacker_news or your own. Budgets in USD cap the campaigns on that channel."),
  rules: lines().optional().describe("The user's own rules for this plan."),
  guardrails: z
    .strictObject({ signup_cost: z.number().optional(), paying_cost: z.number().optional(), payback_months: z.number().optional() })
    .optional()
    .describe("Optional decision lines: USD a signup may cost, USD a paying account may cost, months to repay. Defaults follow price: a paying account may cost price times 3, a signup a third of that."),
});

const CampaignInput = z.strictObject({
  id: one().optional().describe("Leave out to make it from the name. Send it to change a campaign."),
  channel: one().optional(),
  name: one().optional(),
  objective: one().optional(),
  audience: one().optional(),
  landing_url: one().optional().describe("The https page the campaign sends people to."),
  utm: z
    .strictObject({ source: one().optional(), medium: one().optional(), campaign: one().optional(), content: one().optional() })
    .optional()
    .describe("source, medium and campaign build the campaign link. content is optional."),
  budget_daily: z.number().optional().describe("USD a day."),
  budget_total: z.number().optional().describe("USD for the whole campaign."),
  status: z.enum(CAMPAIGN_STATUSES).optional().describe("live needs an approved creative."),
  starts: one().optional().describe("YYYY-MM-DD"),
  ends: one().optional().describe("YYYY-MM-DD"),
});

const CreativeInput = z.strictObject({
  campaign: one().optional().describe("Campaign id. Always needed."),
  id: one().optional().describe("Leave out for a new creative."),
  kind: z.enum(CREATIVE_KINDS).optional().describe("Default post, or email on the email channel and ad on google_search."),
  text: block().optional().describe("The exact text. Line breaks are kept."),
  status: z.enum(CREATIVE_STATUSES).optional().describe("approved needs approved_text. Only an approved creative can go live."),
  approved_text: block().optional().describe("The exact text the user approved. It must equal the stored text."),
  note: one().optional(),
});

const ResultInput = z.strictObject({
  campaign: one().optional().describe("Campaign id. Always needed."),
  creative: one().optional().describe("Creative id, when the numbers are for one creative."),
  date: one().optional().describe("YYYY-MM-DD. Always needed."),
  spend: z.number().optional().describe("USD"),
  impressions: z.number().optional(),
  clicks: z.number().optional(),
  signups: z.number().optional(),
  paid: z.number().optional().describe("New paying accounts."),
  revenue: z.number().optional().describe("USD"),
});

/** The raw shape for MCP registration. */
export const MarketingShape = {
  action: z
    .enum(MARKETING_ACTIONS)
    .describe("get reads the plan, the numbers and what to do next. next is the same read. save writes plan fields. campaign, creative and result each write one. export returns markdown. clear removes a plan, or one campaign or creative when named."),
  project: one().optional().describe("Plan name, lowercase. Default main, or the account's only plan."),
  plan: PlanInput.optional().describe("For save. Send only the fields that change. A new plan needs product."),
  campaign: CampaignInput.optional().describe("For campaign. A new one needs channel and name. With get, next or export, send id alone to read one campaign in full."),
  creative: CreativeInput.optional().describe("For creative. A new one needs campaign and text and starts as a draft."),
  result: ResultInput.optional().describe("For result. One row per campaign, creative and date. Sending it again replaces the row."),
};

export const MarketingInput = z.object(MarketingShape);

export type MarketingArgs = z.input<typeof MarketingInput>;

type Args = z.output<typeof MarketingInput>;
type PlanArgs = NonNullable<Args["plan"]>;
type CampaignArgs = NonNullable<Args["campaign"]>;
type CreativeArgs = NonNullable<Args["creative"]>;
type ResultArgs = NonNullable<Args["result"]>;

// ---------------------------------------------------------------------------
// Stored document
// ---------------------------------------------------------------------------

export interface MarketingPlanBody {
  product: string;
  audience: string[];
  offer?: string;
  proof: string[];
  voice: string[];
  goal?: { metric: string; target: number; by?: string };
  price?: number;
  channels: { name: string; purpose?: string; cadence_per_week?: number; budget_daily?: number; budget_total?: number }[];
  rules: string[];
  guardrails?: { signup_cost?: number; paying_cost?: number; payback_months?: number };
}

const METRICS = ["spend", "impressions", "clicks", "signups", "paid", "revenue"] as const;

export type MarketingSums = Record<(typeof METRICS)[number], number>;

export interface MarketingResultRow extends Partial<MarketingSums> {
  date: string;
  creative?: string;
}

export interface MarketingCreative {
  id: string;
  kind: CreativeKind;
  text: string;
  status: CreativeStatus;
  note?: string;
  created: string;
  updated: string;
  /** When the current text was approved. Cleared by any text change. */
  approved_at?: string;
  /** When it last went live. Read by the weekly cadence count. */
  live_at?: string;
}

export interface MarketingCampaign {
  id: string;
  channel: string;
  name: string;
  objective?: string;
  audience?: string;
  landing_url?: string;
  utm?: { source: string; medium: string; campaign: string; content?: string };
  budget_daily?: number;
  budget_total?: number;
  status: CampaignStatus;
  starts?: string;
  ends?: string;
  creatives: MarketingCreative[];
  /** Sorted by date. At most MARKETING_LIMITS.results rows. */
  results: MarketingResultRow[];
  /** Dates dropped to stay under the row cap, kept as one sum so the totals stay true. */
  earlier?: MarketingSums & { through: string; rows: number };
  created: string;
  updated: string;
  live_at?: string;
}

/** One plan with its campaigns, as stored. */
export interface MarketingProject {
  project: string;
  plan: MarketingPlanBody;
  campaigns: MarketingCampaign[];
  created: string;
  /** When the plan itself was last saved. Campaign writes do not move it. */
  updated: string;
}

interface MarketingDoc {
  v: 1;
  projects: MarketingProject[];
}

// ---------------------------------------------------------------------------
// Result
// ---------------------------------------------------------------------------

export interface MarketingNumbersRow extends MarketingSums {
  /** Clicks divided by impressions, as a share from 0 to 1. */
  ctr?: number;
  cost_per_click?: number;
  cost_per_signup?: number;
  cost_per_paying?: number;
  payback_months?: number;
}

export interface MarketingCampaignView {
  id: string;
  channel: string;
  name: string;
  status: CampaignStatus;
  /** The landing page with the campaign's utm tags. Present when both are set. */
  link?: string;
  budget_daily?: number;
  budget_total?: number;
  creatives: Partial<Record<CreativeStatus, number>>;
  totals: MarketingSums;
  last_result?: string;
}

export interface MarketingDecision {
  campaign: string;
  status: "live" | "paused";
  action: "scale" | "hold" | "pause" | "collect" | "review";
  /** One sentence. */
  reason: string;
  /** The measured numbers and the lines they were held against. */
  numbers: Record<string, number>;
  suggested_budget_daily?: number;
}

export interface MarketingNext {
  do: string;
  why: string;
  who: "agent" | "user";
}

export interface MarketingWaiting {
  /** "<campaign>/<creative>". */
  id: string;
  /** What to ask the user. It ends with the exact stored text in double quotes, the text to send back unchanged as approved_text. */
  what: string;
}

export interface MarketingCheck {
  check: "length" | "links" | "link" | "hashtags" | "numbers" | "hype";
  finding: string;
}

export interface MarketingCampaignDetail extends Omit<MarketingCampaign, "creatives" | "results" | "earlier"> {
  link?: string;
  creatives: (Omit<MarketingCreative, "text"> & { text?: string })[];
  /** How many creatives are listed without their text to keep the answer short. */
  texts_left_out: number;
  latest_results: MarketingResultRow[];
}

interface State {
  plan: MarketingPlanBody & { updated: string };
  campaigns: MarketingCampaignView[];
  numbers: { totals: MarketingNumbersRow; campaigns: (MarketingNumbersRow & { id: string })[] };
  decisions: MarketingDecision[];
  next: MarketingNext[];
  waiting_on_user: MarketingWaiting[];
  /** Drafts waiting beyond the ones listed. */
  waiting_more: number;
}

export interface MarketingResult extends Partial<State> {
  status: "ok" | "empty" | "invalid" | "cleared";
  project: string;
  /** One sentence. On "invalid" it says what to send instead. */
  message?: string;
  /** The account's plan names, when the one asked for does not exist. */
  projects?: string[];
  saved?: { type: "plan" | "campaign" | "creative" | "result"; id: string; status?: string };
  removed?: { projects: number; campaigns: number; creatives: number; results: number };
  /** Findings for the creative just written. An empty list means none. */
  checks?: MarketingCheck[];
  campaign?: MarketingCampaignDetail;
  markdown?: string;
  rules: string[];
}

export interface MarketingBrief {
  line: string;
  next: string[];
  waiting: MarketingWaiting[];
}

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------

/** Bad input. Caught in marketingPlan and returned as status "invalid", never thrown to the caller. */
class Invalid extends Error {
  constructor(
    message: string,
    readonly extra: Partial<MarketingResult> = {},
  ) {
    super(message);
  }
}

function fail(message: string, extra: Partial<MarketingResult> = {}): never {
  throw new Invalid(message, extra);
}

function optionalText(value: string | undefined, where: string, max: number): string | undefined {
  if (!value) return undefined;
  return value.length > max ? fail(`${where} is ${value.length} characters, so send at most ${max}.`) : value;
}

function requiredText(value: string | undefined, where: string, max: number): string {
  return optionalText(value, where, max) ?? fail(`${where} is missing, so send it as text of at most ${max} characters.`);
}

function listOf(value: string[], where: string, maxItems: number, maxLength: number): string[] {
  const items = [...new Set(value.filter((item) => item.length > 0))];
  if (items.length > maxItems) fail(`${where} has ${items.length} items, so send at most ${maxItems}.`);
  items.forEach((item, index) => optionalText(item, `${where} item ${index + 1}`, maxLength));
  return items;
}

/** A target that need not be money: signups, accounts, a rate. Kept as sent, so a small rate is not rounded away. */
function amountOf(value: number, where: string, what = "a number"): number {
  if (value < 0 || value > L.numbers.money) fail(`${where} must be ${what} from 0 to ${L.numbers.money}, so send a plain number.`);
  return value;
}

const moneyOf = (value: number, where: string): number => round(amountOf(value, where, "an amount in USD"));

function countOf(value: number, where: string, max: number = L.numbers.count): number {
  if (!Number.isInteger(value) || value < 0 || value > max) fail(`${where} must be a whole number from 0 to ${max}, so send a plain count.`);
  return value;
}

function dateOf(value: string | undefined, where: string): string {
  if (value === undefined || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return fail(`${where} must be a date written as YYYY-MM-DD, so send it in that form.`);
  }
  const time = Date.parse(`${value}T00:00:00Z`);
  if (Number.isNaN(time) || dayOf(new Date(time).toISOString()) !== value) {
    return fail(`${where} is not a real calendar date, so send one written as YYYY-MM-DD.`);
  }
  if (value < L.first_date) return fail(`${where} ${value} is before ${L.first_date}, so check the year.`);
  return value;
}

function urlOf(value: string, where: string): string {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return fail(`${where} is not a full link, so send one that starts with https.`);
  }
  if (url.protocol !== "https:" || !url.hostname.includes(".") || url.username !== "" || url.password !== "") {
    fail(`${where} must be a public https link with no login in it, so send the page people should land on.`);
  }
  return requiredText(url.toString(), where, L.text.url);
}

function tagOf(value: string | undefined, where: string): string | undefined {
  if (!value) return undefined;
  if (value.length > L.text.utm || !/^[A-Za-z0-9_.~-]+$/.test(value)) {
    fail(`${where} must be letters, digits, dots, hyphens or underscores and at most ${L.text.utm} characters, so send a short tag.`);
  }
  return value;
}

/** An id sent by the caller. One past the cap is refused, not cut: two long ids cut to the same text would share one record. */
function idOf(value: string, where: string): string {
  const id = slug(value);
  if (id.length === 0) fail(`${where} must contain letters or digits from a to z and 0 to 9, so send a short name in lowercase.`);
  return requiredText(id, where, L.text.id);
}

/** An id made from a name, cut to the cap and numbered when another record already has it. */
function freeId(base: string, taken: string[]): string {
  let id = base.slice(0, L.text.id).replace(/-+$/, "");
  for (let index = 2; taken.includes(id); index += 1) id = `${base.slice(0, L.text.id - 1 - String(index).length).replace(/-+$/, "")}-${index}`;
  return id;
}

function issueSentence(issue: z.core.$ZodIssue): string {
  const where = issue.path.length > 0 ? issue.path.map(String).join(".") : "The input";
  if (issue.code === "invalid_value") return `${where} must be one of: ${issue.values.map(String).join(", ")}.`;
  if (issue.code === "invalid_type") return `${where} must be ${/^[aeiou]/.test(issue.expected) ? "an" : "a"} ${issue.expected}, so send it in that form.`;
  if (issue.code === "too_big") return `${where} is too long, so send a shorter value.`;
  if (issue.code === "unrecognized_keys") {
    return `${where} has no field named ${cutText(issue.keys.join(" or "), 200)}, so remove it or check the spelling.`;
  }
  return `${where} is not valid, so check its type and value.`;
}

// ---------------------------------------------------------------------------
// Storage
// ---------------------------------------------------------------------------

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** A copy of what is stored, with anything that is not a plan left out, so a damaged entry reads as empty rather than crashing. */
function parse(raw: unknown): MarketingDoc {
  const records = (value: unknown): Record<string, unknown>[] => (Array.isArray(value) ? value.filter(isRecord) : []);
  const time = (value: unknown): string => (typeof value === "string" ? value : new Date(0).toISOString());
  if (!isRecord(raw) || raw.v !== 1) return { v: 1, projects: [] };
  const projects = records(structuredClone(raw.projects)).filter(
    (item) => typeof item.project === "string" && isRecord(item.plan) && typeof item.plan.product === "string",
  );
  for (const item of projects) {
    const plan = item.plan as Record<string, unknown>;
    for (const list of ["audience", "proof", "voice", "rules"]) if (!Array.isArray(plan[list])) plan[list] = [];
    plan.channels = records(plan.channels);
    item.created = time(item.created);
    item.updated = time(item.updated);
    item.campaigns = records(item.campaigns).filter((campaign) => typeof campaign.id === "string");
    for (const campaign of item.campaigns as Record<string, unknown>[]) {
      campaign.creatives = records(campaign.creatives);
      campaign.results = records(campaign.results);
    }
  }
  return { v: 1, projects: projects.slice(0, L.projects) as unknown as MarketingProject[] };
}

async function read(store: Store, userId: string): Promise<MarketingDoc> {
  return parse((await store.cacheGet(key(userId)))?.output);
}

async function write(store: Store, userId: string, doc: MarketingDoc): Promise<void> {
  const text = JSON.stringify(doc);
  const bytes = new TextEncoder().encode(text).length;
  if (bytes > L.document_bytes) {
    fail(
      `The marketing document would be ${bytes} bytes, over the ${L.document_bytes} allowed, so shorten the text or remove a finished campaign with action clear.`,
    );
  }
  // The store gets its own copy, so nothing a caller does to a result can reach what is stored.
  await store.cacheSet({ key: key(userId), tool: "marketing", output: JSON.parse(text) as MarketingDoc, ttlSeconds: TTL_SECONDS });
}

/** One stored plan with its campaigns, or null. With no project named, the account's only plan. */
export async function marketingProject(store: Store, userId: string, project?: string): Promise<MarketingProject | null> {
  const doc = await read(store, userId);
  return doc.projects.find((item) => item.project === defaultProject(doc, project)) ?? null;
}

/**
 * For account deletion. Returns how many plans were removed. Whatever sits
 * under the account's key goes, readable or not, so a damaged entry does not
 * outlive the account. An account with nothing stored is not written to.
 */
export async function clearMarketing(store: Store, userId: string): Promise<number> {
  const entry = await store.cacheGet(key(userId));
  const empty: MarketingDoc = { v: 1, projects: [] };
  if (!entry || JSON.stringify(entry.output) === JSON.stringify(empty)) return 0;
  await store.cacheSet({ key: key(userId), tool: "marketing", output: empty, ttlSeconds: 1 });
  return parse(entry.output).projects.length;
}

/** The plan a call means: the one named, else main, else the account's only plan. */
function defaultProject(doc: MarketingDoc, raw: string | undefined): string {
  const named = slug(raw ?? "");
  if (named.length > 0) return named;
  return doc.projects.length === 1 ? doc.projects[0].project : "main";
}

// ---------------------------------------------------------------------------
// Numbers
// ---------------------------------------------------------------------------

const zero = (): MarketingSums => ({ spend: 0, impressions: 0, clicks: 0, signups: 0, paid: 0, revenue: 0 });

/**
 * One date's numbers. A row for the whole campaign wins, metric by metric, and
 * rows for single creatives fill in what it leaves out, so logging both the
 * campaign and its creatives for a day never counts the day twice.
 */
function dateSums(rows: MarketingResultRow[]): MarketingSums {
  const whole = rows.find((row) => row.creative === undefined);
  const total = zero();
  for (const metric of METRICS) {
    total[metric] = whole?.[metric] ?? rows.reduce((sum, row) => (row.creative === undefined ? sum : sum + (row[metric] ?? 0)), 0);
  }
  return total;
}

function addSums(total: MarketingSums, part: Partial<MarketingSums>): void {
  for (const metric of METRICS) total[metric] = round(total[metric] + (part[metric] ?? 0));
}

function campaignSums(campaign: MarketingCampaign): MarketingSums {
  const total = zero();
  if (campaign.earlier) addSums(total, campaign.earlier);
  for (const date of new Set(campaign.results.map((row) => row.date))) addSums(total, dateSums(campaign.results.filter((row) => row.date === date)));
  return total;
}

/** Keep the newest dates and fold the oldest into one sum, so a long campaign keeps true totals. */
function foldOldest(campaign: MarketingCampaign): void {
  while (campaign.results.length > L.results) {
    const oldest = campaign.results[0].date;
    const rows = campaign.results.filter((row) => row.date === oldest);
    const earlier = campaign.earlier ?? { ...zero(), through: oldest, rows: 0 };
    addSums(earlier, dateSums(rows));
    campaign.earlier = { ...earlier, through: oldest, rows: earlier.rows + rows.length };
    campaign.results = campaign.results.filter((row) => row.date !== oldest);
  }
}

const lastResult = (campaign: MarketingCampaign): string | undefined => campaign.results.at(-1)?.date ?? campaign.earlier?.through;

const resultRows = (campaign: MarketingCampaign): number => campaign.results.length + (campaign.earlier?.rows ?? 0);

/** Each ratio only when its denominator is above zero. */
function derive(sums: MarketingSums, price: number | undefined): MarketingNumbersRow {
  const row: MarketingNumbersRow = { ...sums };
  if (sums.impressions > 0) row.ctr = round(sums.clicks / sums.impressions, 4);
  if (sums.clicks > 0) row.cost_per_click = round(sums.spend / sums.clicks);
  if (sums.signups > 0) row.cost_per_signup = round(sums.spend / sums.signups);
  if (sums.paid > 0) {
    row.cost_per_paying = round(sums.spend / sums.paid);
    if (price !== undefined && price > 0) row.payback_months = round(row.cost_per_paying / price);
  }
  return row;
}

// ---------------------------------------------------------------------------
// Decisions
// ---------------------------------------------------------------------------

/**
 * The lines a campaign is held against: USD one signup and one paying account
 * may cost, and months to repay. The plan's own guardrails win. Without them
 * the paying target follows the price, so a product at 19 USD a month and one
 * at 500 USD a month are not judged by the same number.
 */
function targetsOf(plan: MarketingPlanBody): { signup: number; paying: number; payback: number } {
  const d = L.decide;
  const payback = plan.guardrails?.payback_months ?? d.payback_months;
  const paying = Math.max(0.01, plan.guardrails?.paying_cost ?? (plan.price ? round(plan.price * payback) : d.paying_cost));
  const signup = Math.max(0.01, plan.guardrails?.signup_cost ?? round(paying / d.signups_per_paying));
  return { signup, paying, payback };
}

/**
 * What the plan's daily budget for a channel leaves one campaign, after the
 * other campaigns on that channel. Undefined when the plan sets no daily budget
 * for the channel.
 */
function dailyRoom(project: MarketingProject, campaign: MarketingCampaign): number | undefined {
  const cap = project.plan.channels.find((item) => item.name === campaign.channel)?.budget_daily;
  if (cap === undefined) return undefined;
  const others = project.campaigns.filter((item) => item.id !== campaign.id && item.channel === campaign.channel && item.status !== "done");
  return Math.max(0, round(cap - others.reduce((sum, item) => sum + (item.budget_daily ?? 0), 0)));
}

/**
 * One campaign, one action, one sentence. The order is the order of
 * src/lib/ads/metrics.ts: first whether the rows can be trusted, then whether
 * there is enough to judge, then the stop lines, then whether paying accounts
 * repay fast enough to scale. A scale that would pass the channel's daily
 * budget is a hold, as it is there.
 */
function decide(campaign: MarketingCampaign, row: MarketingNumbersRow, plan: MarketingPlanBody, room?: number): MarketingDecision {
  const d = L.decide;
  const target = targetsOf(plan);
  const pauseSpend = round(target.signup * d.pause_spend_multiple);
  const pauseLine = round(target.signup * d.pause_signup_cost_multiple);
  const { spend, impressions, clicks, signups, paid } = row;
  const { budget_daily, budget_total } = campaign;
  const make = (action: MarketingDecision["action"], reason: string, numbers: Record<string, number>): MarketingDecision => ({
    campaign: campaign.id,
    status: campaign.status === "paused" ? "paused" : "live",
    action,
    reason,
    numbers,
  });
  const mismatch = (more: string, less: string, check: string, numbers: Record<string, number>) =>
    make("review", `${more} against ${less} do not line up, so check ${check} before any budget change.`, numbers);

  if (resultRows(campaign) === 0) return make("collect", "No results are logged yet, so there is nothing to judge.", {});
  if (paid > signups) return mismatch(plural(paid, "paying account"), plural(signups, "signup"), "the logged rows", { paid, signups });
  if (clicks > 0 && signups > clicks) {
    return mismatch(plural(signups, "signup"), plural(clicks, "click"), "the campaign link and the logged dates", { signups, clicks });
  }
  if (impressions > 0 && clicks > impressions) {
    return mismatch(plural(clicks, "click"), plural(impressions, "impression"), "the logged rows", { clicks, impressions });
  }
  if (budget_total !== undefined && spend > 0 && spend >= budget_total) {
    return make("pause", `The total budget of ${usd(budget_total)} is spent, so stop here until the user approves more.`, { spend, budget_total });
  }
  if (clicks < d.min_clicks && spend < pauseSpend) {
    return make(
      "collect",
      `${plural(clicks, "click")} and ${usd(spend)} spent are under the ${d.min_clicks} click and ${usd(pauseSpend)} lines, so keep the budget flat and collect more.`,
      { clicks, spend, min_clicks: d.min_clicks, pause_spend: pauseSpend },
    );
  }
  if (signups === 0) {
    if (spend >= pauseSpend) {
      return make("pause", `${usd(spend)} spent with no signups is at or over the ${usd(pauseSpend)} line.`, { spend, signups, pause_spend: pauseSpend });
    }
    if (clicks >= d.review_clicks_no_signup) {
      return make("review", `${plural(clicks, "click")} and no signups point at the landing page or the link, so check both before spending more.`, {
        clicks,
        signups,
        spend,
        review_clicks: d.review_clicks_no_signup,
      });
    }
    return make("hold", `${plural(clicks, "click")} and no signups yet, so hold the budget and watch the next rows.`, { clicks, signups, spend });
  }
  // A cost of zero is not a cheap signup. It is an unpaid campaign or a spend nobody logged, and neither supports a bigger budget.
  if (spend === 0) {
    return make(
      "hold",
      `${plural(signups, "signup")} and ${plural(paid, "paying account")} came in with no spend logged, so keep going and log the spend if any of it was paid for.`,
      { signups, paid, spend },
    );
  }

  const signupCost = row.cost_per_signup ?? 0;
  const signupNumbers = { cost_per_signup: signupCost, signup_cost_target: target.signup };
  if (signupCost > pauseLine) {
    return make(
      "pause",
      `Cost per signup ${usd(signupCost)} is over the pause line of ${usd(pauseLine)}, ${d.pause_signup_cost_multiple} times the ${usd(target.signup)} target.`,
      { ...signupNumbers, pause_line: pauseLine },
    );
  }

  const { cost_per_paying, payback_months } = row;
  if (paid >= d.min_paying_to_scale && cost_per_paying !== undefined) {
    if (payback_months === undefined) {
      return make(
        "hold",
        `${plural(paid, "paying account")} cost ${usd(cost_per_paying)} each, but the plan has no price, so payback cannot be judged until plan.price is saved.`,
        { paid, cost_per_paying, paying_cost_target: target.paying },
      );
    }
    const used = { paid, cost_per_paying, payback_months, paying_cost_target: target.paying, payback_target: target.payback };
    const measured = `${plural(paid, "paying account")} at ${usd(cost_per_paying)} each repay in ${plural(payback_months, "month")}`;
    const lines = `the ${usd(target.paying)} and ${plural(target.payback, "month")} lines`;
    if (cost_per_paying > target.paying || payback_months > target.payback) {
      return make("hold", `${measured}, outside ${lines}, so hold the budget.`, used);
    }
    if (!budget_daily) {
      return make("scale", `${measured}, inside ${lines}, so the daily budget can rise by up to ${d.scale_percent} percent with the user's approval.`, used);
    }
    const suggested = round(budget_daily * (1 + d.scale_percent / 100));
    if (room !== undefined && suggested > room) {
      return make(
        "hold",
        `${measured}, inside ${lines}, but a rise to ${usd(suggested)} a day would pass the ${usd(room)} a day the plan leaves this campaign on ${campaign.channel}, so hold until the user raises that channel budget.`,
        { ...used, budget_daily, channel_room_daily: room },
      );
    }
    return {
      ...make("scale", `${measured}, inside ${lines}, so the daily budget can rise from ${usd(budget_daily)} to ${usd(suggested)} with the user's approval.`, {
        ...used,
        budget_daily,
      }),
      suggested_budget_daily: suggested,
    };
  }
  if (signupCost <= target.signup) {
    return make(
      "hold",
      `Cost per signup ${usd(signupCost)} is on target, but ${plural(paid, "paying account")} ${paid === 1 ? "is" : "are"} too few to scale on.`,
      { ...signupNumbers, paid, min_paying: d.min_paying_to_scale },
    );
  }
  return make(
    "hold",
    `Cost per signup ${usd(signupCost)} is above the ${usd(target.signup)} target but under the pause line of ${usd(pauseLine)}, so review the audience and the creative.`,
    { ...signupNumbers, pause_line: pauseLine },
  );
}

// ---------------------------------------------------------------------------
// Creative checks
// ---------------------------------------------------------------------------

const GRAPHEMES = new Intl.Segmenter("en", { granularity: "grapheme" });
const LINK = /\b(?:https?:\/\/|www\.)[^\s<>"'`]+/giu;
const HASHTAG = /(?<![\p{L}\p{N}_&])#(?=[\p{L}\p{N}_]*\p{L})[\p{L}\p{N}_]+/gu;
// A number that stands alone: "50", "$19", "1,000", "45%", "10x". Not part of a name such as "ISO-5", "v2.1" or "MP4".
const NUMBER = /(?<![\p{L}\p{N}_.,:/#@-])[$€£]?\d[\d,]*(?:\.\d+)?(?:%|[xXkKmM](?![\p{L}\p{N}]))?/gu;
const LIST_MARKER = /^\s*\d+[.)]\s+/gmu;
// The detection list for the hype check. It is matched against creative text and never shown as wording to use.
const HYPE =
  /\b(?:ultimate|revolutionary|game[- ]chang\w*|seamless\w*|powerful|effortless\w*|supercharg\w*|blazing\w*|unleash\w*|magic\w*|best[- ]in[- ]class|world[- ]class|cutting[- ]edge|next[- ]gen\w*|industry[- ]leading|top[- ]rated|the best|number one|risk[- ]free|miracle)\b|#1(?!\d)/giu;
// A guarantee is a promise. It passes only when the plan's offer or proof states one.
const GUARANTEE = /\bguarantee\w*/giu;

function linksIn(text: string): string[] {
  return (text.match(LINK) ?? []).map((link) => link.replace(/[.,;:!?)\]]+$/u, ""));
}

const length = (text: string): number => Array.from(text).length;

/** How X counts a post: a link is 23, an emoji is 2, and characters outside the Latin ranges are 2. */
function xLength(text: string): number {
  let count = 0;
  for (const { segment } of GRAPHEMES.segment(text.replace(LINK, "x".repeat(23)))) {
    if (/\p{Extended_Pictographic}/u.test(segment)) {
      count += 2;
      continue;
    }
    for (const character of segment) {
      const point = character.codePointAt(0) ?? 0;
      const single =
        point <= 0x10ff || (point >= 0x2000 && point <= 0x200d) || (point >= 0x2010 && point <= 0x201f) || (point >= 0x2032 && point <= 0x2037);
      count += single ? 1 : 2;
    }
  }
  return count;
}

function numberToken(raw: string): string {
  const match = /^[$€£]?([\d,]+(?:\.\d+)?)(.*)$/u.exec(raw);
  if (!match) return raw.toLowerCase();
  const value = Number(match[1].replace(/,/g, ""));
  return `${Number.isFinite(value) ? String(value) : match[1]}${match[2].toLowerCase()}`;
}

/** The numbers a text states, each as its value with its unit sign: "1,000" is 1000, "45 percent" is 45%, "$19" is 19. Links and list markers are not claims. */
function numbersIn(text: string): string[] {
  const bare = text
    .replace(LINK, " ")
    .replace(LIST_MARKER, "")
    .replace(/(\d)\s*per\s?cent\b/giu, "$1%");
  return [...new Set((bare.match(NUMBER) ?? []).map(numberToken))];
}

/** True when a link in the text is this campaign's tracked link, with or without a content tag of its own. */
function credited(link: string, campaign: MarketingCampaign): boolean {
  if (!campaign.landing_url || !campaign.utm) return false;
  try {
    const url = new URL(/^www\./i.test(link) ? `https://${link}` : link);
    return (
      url.host === new URL(campaign.landing_url).host &&
      url.searchParams.get("utm_source") === campaign.utm.source &&
      url.searchParams.get("utm_medium") === campaign.utm.medium &&
      url.searchParams.get("utm_campaign") === campaign.utm.campaign
    );
  } catch {
    return false;
  }
}

/** Deterministic findings for one creative. Every one is a warning: the creative is saved either way. */
function checkCreative(creative: MarketingCreative, campaign: MarketingCampaign, plan: MarketingPlanBody, now: Date): MarketingCheck[] {
  const checks: MarketingCheck[] = [];
  const add = (check: MarketingCheck["check"], finding: string) => void checks.push({ check, finding });
  const { text, kind } = creative;
  const limit = MARKETING_CHANNELS.find((item) => item.name === campaign.channel);

  if (limit && kind !== "video_script") {
    const post = (kind === "ad" ? limit.ad : undefined) ?? limit.post ?? Number.POSITIVE_INFINITY;
    if (limit.reads === "line_by_line") {
      text.split("\n").forEach((line, index) => {
        if (length(line) > post) add("length", `Line ${index + 1} is ${length(line)} characters, over the ${post} a description takes on ${limit.name}.`);
      });
    } else if (limit.reads === "headline_then_body" && kind !== "reply") {
      const [first, ...rest] = text.split("\n");
      const body = length(rest.join("\n").trim());
      if (limit.headline !== undefined && length(first) > limit.headline) {
        add(
          "length",
          `The first line is read as the ${limit.headline_name ?? "headline"} and is ${length(first)} characters, over the ${limit.headline} that ${limit.name} takes.`,
        );
      }
      if (body > post) add("length", `The text after the first line is ${body} characters, over the ${post} that ${limit.name} takes.`);
    } else {
      const count = limit.name === "x" ? xLength(text) : length(text);
      if (count > post) add("length", `The text counts ${count} characters on ${limit.name}, over the limit of ${post}.`);
    }
  }

  const short = kind === "post" || kind === "ad" || kind === "reply";
  const links = linksIn(text);
  if (short && links.length > 1) add("links", `The text has ${links.length} links, so keep one, the campaign link.`);
  if (links.length > 0) {
    const link = campaignLink(campaign);
    if (!link) {
      add("link", `Campaign ${campaign.id} has no tracking link, so set landing_url and utm on it or signups from this text are not credited.`);
    } else if (!links.some((item) => credited(item, campaign))) {
      add("link", `No link in the text is the campaign link, so use ${link} or signups are not credited.`);
    }
  }

  const hashtags = text.match(HASHTAG) ?? [];
  if (short && hashtags.length > 2) add("hashtags", `The text has ${hashtags.length} hashtags, so keep two at most.`);

  // A number is backed when the plan states it: in the product line, the offer, the proof list or the price.
  // A year near today is a date, not a claim.
  const facts = new Set(numbersIn([plan.product, plan.offer ?? "", ...plan.proof, plan.price === undefined ? "" : String(plan.price)].join("\n")));
  const year = now.getUTCFullYear();
  const isYear = (token: string): boolean => /^\d{4}$/.test(token) && Number(token) >= year - 10 && Number(token) <= year + 5;
  const unproven = numbersIn(text).filter((token) => !facts.has(token) && !isYear(token));
  if (unproven.length > 0) {
    const [noun, verb, them] = unproven.length === 1 ? ["The number", "is", "it"] : ["The numbers", "are", "them"];
    add("numbers", `${noun} ${listed(unproven)} ${verb} not in plan.proof or plan.offer, so add the fact there or take ${them} out.`);
  }

  const promised = /\bguarantee/iu.test([plan.offer ?? "", ...plan.proof].join("\n"));
  const loud = [...(text.match(HYPE) ?? []), ...(promised ? [] : (text.match(GUARANTEE) ?? []))];
  const hype = [...new Set(loud.map((word) => word.toLowerCase()))];
  if (hype.length > 0) add("hype", `Hype wording found (${listed(hype)}), so say the plain fact instead.`);
  return checks;
}

// ---------------------------------------------------------------------------
// The view every read and write returns
// ---------------------------------------------------------------------------

function campaignLink(campaign: MarketingCampaign): string | undefined {
  if (!campaign.landing_url || !campaign.utm) return undefined;
  const url = new URL(campaign.landing_url);
  return buildUtmUrl({ origin: url.origin, path: `${url.pathname}${url.search}${url.hash}`, ...campaign.utm });
}

const handle = (campaign: MarketingCampaign, creative: MarketingCreative): string => `${campaign.id}/${creative.id}`;

const kindName = (kind: CreativeKind): string => kind.replace("_", " ");

/** The kind a new creative gets when none is sent: what its channel carries. Any other channel gets a post. */
const CHANNEL_KIND = new Map<string, CreativeKind>([
  ["email", "email"],
  ["google_search", "ad"],
]);

/**
 * What to ask the user about one draft. The exact text is quoted whole, so it
 * can be shown as it is and sent back unchanged as approved_text. With `max`, a
 * longer text is cut and the line says where to read all of it.
 */
function waitingItem(campaign: MarketingCampaign, creative: MarketingCreative, max?: number): MarketingWaiting {
  const kind = kindName(creative.kind);
  const piece = kind === campaign.channel ? `this ${kind}` : `this ${kind} for ${campaign.channel}`;
  const id = handle(campaign, creative);
  if (max === undefined || creative.text.length <= max) return { id, what: `Approve the exact text of ${piece}: "${creative.text}"` };
  return {
    id,
    what: `Read ${piece} in full with action get and campaign.id ${campaign.id}, then ask the user to approve its exact text. It is ${creative.text.length} characters and starts: "${cutText(creative.text, max)}"`,
  };
}

const STATUS_ORDER: Record<CampaignStatus, number> = { live: 0, ready: 1, draft: 2, paused: 3, done: 4 };

/** Live campaigns first, finished ones last. Campaigns of one status keep the order they were created in. */
const byStatus = (campaigns: MarketingCampaign[]): MarketingCampaign[] =>
  [...campaigns].sort((a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status]);

const idsWith = (campaign: MarketingCampaign, status: CreativeStatus): string[] =>
  campaign.creatives.filter((creative) => creative.status === status).map((creative) => creative.id);

/** Every draft that waits for the user. Drafts of a finished campaign are left out. */
function waitingOn(project: MarketingProject, max?: number): MarketingWaiting[] {
  return byStatus(project.campaigns)
    .filter((campaign) => campaign.status !== "done")
    .flatMap((campaign) =>
      campaign.creatives.filter((creative) => creative.status === "draft").map((creative) => waitingItem(campaign, creative, max)),
    );
}

/** What to do next, in rank order. At most MARKETING_LIMITS.next lines. */
function nextOf(project: MarketingProject, sums: Map<string, MarketingSums>, decisions: MarketingDecision[], today: string): MarketingNext[] {
  const { plan } = project;
  const ordered = byStatus(project.campaigns);
  const found: { rule: number; turn: number; line: MarketingNext }[] = [];
  const add = (rule: number, who: MarketingNext["who"], what: string, why: string): void => {
    found.push({ rule, turn: found.filter((item) => item.rule === rule).length, line: { do: what, why, who } });
  };

  // 1. Plan basics missing.
  const missing = (["audience", "offer", "goal", "price", "channels"] as const).filter((field) => {
    const value = plan[field];
    return value === undefined || (Array.isArray(value) && value.length === 0);
  });
  if (missing.length > 0) {
    add(
      1,
      "agent",
      `Save the missing plan basics for project ${project.project} with action save: ${missing.join(", ")}.`,
      "Drafts and decisions rest on them, so ask the user and do not guess.",
    );
  }

  for (const campaign of ordered) {
    const { id, status } = campaign;
    if (status === "done") continue;

    // 2. Drafts waiting for the user's approval.
    const drafts = idsWith(campaign, "draft");
    if (drafts.length > 0) {
      add(
        2,
        "user",
        `Ask the user to approve ${plural(drafts.length, "draft")} in campaign ${id}: ${listed(drafts, 4)}.`,
        `Nothing goes live until the user has approved the exact text, and action get with campaign.id ${id} shows every text.`,
      );
    }

    // 3. Approved creatives not yet live.
    const approved = idsWith(campaign, "approved");
    if (approved.length > 0 && status !== "paused") {
      const many = approved.length > 1;
      add(
        3,
        "agent",
        `Give the user approved ${many ? "creatives" : "creative"} ${listed(approved, 4)} of campaign ${id} to publish exactly as approved, then mark ${many ? "each" : "it"} live with action creative and status live.`,
        "The text is approved and waiting, and only the user, or an assistant the user told to post, may publish it.",
      );
    }
    if (status !== "live") continue;

    // 4. No result logged in the last few days. A campaign that just went live, or came back, gets the same days
    // before it is asked, because numbers that do not exist yet can only be made up.
    const last = lastResult(campaign);
    const began = campaign.live_at ? dayOf(campaign.live_at) : undefined;
    const since = [last, began].filter((date) => date !== undefined).sort().at(-1);
    if (since === undefined || daysBetween(since, today) >= L.results_stale_days) {
      add(
        4,
        "agent",
        `Log results for campaign ${id} with action result, using the numbers its platform reports.`,
        last
          ? `It is live and its last result row is dated ${last}, ${plural(daysBetween(last, today), "day")} ago.`
          : `It ${began ? `has been live since ${began} and` : "is live and"} has no result rows yet.`,
      );
    }

    // 5. At or above 90 percent of its total budget.
    const spend = sums.get(id)?.spend ?? 0;
    const total = campaign.budget_total ?? 0;
    const asked = total > 0 && spend >= total * L.budget_alert_share;
    if (asked) {
      add(
        5,
        "user",
        `Ask the user whether campaign ${id} stops at its total budget or gets more.`,
        `${usd(spend)} of ${usd(total)} is spent, ${Math.floor((spend / total) * 100)} percent.`,
      );
    }

    // 6. A decision that says pause. A spent budget already asked about under rule 5 is not asked twice.
    const decision = decisions.find((item) => item.campaign === id);
    if (decision?.action === "pause" && !(asked && decision.numbers.budget_total !== undefined)) {
      add(6, "user", `Ask the user to pause campaign ${id} on its platform, then save status paused with action campaign.`, decision.reason);
    }
  }
  for (const decision of decisions) {
    if (decision.action === "review") add(6, "agent", `Review campaign ${decision.campaign} before more is spent on it.`, decision.reason);
  }

  // 7. Channels behind their weekly cadence, counted by the creatives that went live in the window.
  for (const { name, cadence_per_week: cadence = 0 } of plan.channels) {
    const onChannel = ordered.filter((campaign) => campaign.channel === name);
    const wentLive = onChannel
      .flatMap((campaign) => campaign.creatives)
      .filter(({ live_at }) => live_at && daysBetween(live_at, today) >= 0 && daysBetween(live_at, today) < L.cadence_days).length;
    const open = onChannel.filter((campaign) => campaign.status !== "paused" && campaign.status !== "done");
    // Approved creatives are already asked for under rule 3, so only the ones still to be written or approved are counted here.
    const behind = cadence - wentLive - open.reduce((sum, campaign) => sum + idsWith(campaign, "approved").length, 0);
    if (behind <= 0) continue;
    const why = `The plan says ${cadence} a week on ${name} and ${wentLive} went live in the last ${L.cadence_days} days.`;
    if (open.length === 0) {
      // A channel the user paused is left alone. One with no campaign, or only finished ones, needs a campaign first.
      if (onChannel.some((campaign) => campaign.status === "paused")) continue;
      add(7, "agent", `Create a campaign on channel ${name} with action campaign, then draft ${plural(behind, "creative")} for it.`, why);
      continue;
    }
    const drafts = open.flatMap((campaign) => idsWith(campaign, "draft").map((id) => `${campaign.id}/${id}`));
    add(
      7,
      "agent",
      drafts.length >= behind
        ? `Get ${plural(behind, "draft")} approved and live on channel ${name} this week, starting with ${drafts[0]}.`
        : `Draft ${plural(behind - drafts.length, "more creative")} for campaign ${open[0].id} on channel ${name} with action creative.`,
      why,
    );
  }

  // 8. A plan not saved in two weeks.
  const planAge = daysBetween(project.updated, today);
  if (planAge >= L.plan_stale_days) {
    add(
      8,
      "agent",
      `Review the plan for project ${project.project} with the user, then save it with action save, even if nothing changes.`,
      `The plan was last saved ${plural(planAge, "day")} ago, and a save marks it reviewed.`,
    );
  }

  // After the ranked rules: a rise the numbers support, then the first steps of a plan with nothing running yet.
  for (const { action, status, campaign, reason, suggested_budget_daily: most } of decisions) {
    if (action !== "scale" || status !== "live") continue;
    add(9, "user", `Ask the user whether campaign ${campaign} gets a higher daily budget${most === undefined ? "" : `, ${usd(most)} at most`}.`, reason);
  }
  if (project.campaigns.length === 0) {
    add(
      10,
      "agent",
      `Create the first campaign for project ${project.project} with action campaign: channel and name.`,
      "The plan has no campaign yet, so there is nothing to draft against.",
    );
  }
  for (const campaign of ordered) {
    if (campaign.status === "done" || campaign.status === "paused" || campaign.creatives.length > 0) continue;
    add(11, "agent", `Draft a creative for campaign ${campaign.id} with action creative.`, "The campaign has no creative yet.");
  }

  // When there are more lines than room, every rule gets one line before any rule gets a second, so nine campaigns
  // with drafts cannot hide the one that should be paused. What is kept stays in rank order.
  return found
    .sort((a, b) => a.turn - b.turn || a.rule - b.rule)
    .slice(0, L.next)
    .sort((a, b) => a.rule - b.rule || a.turn - b.turn)
    .map((item) => item.line);
}

function stateOf(project: MarketingProject, now: Date): State {
  const { plan } = project;
  const sums = new Map(project.campaigns.map((campaign) => [campaign.id, campaignSums(campaign)]));
  const rows = project.campaigns.map((campaign) => ({ id: campaign.id, ...derive(sums.get(campaign.id) ?? zero(), plan.price) }));
  const all = zero();
  for (const value of sums.values()) addSums(all, value);

  const campaigns = project.campaigns.map((campaign): MarketingCampaignView => {
    const creatives: MarketingCampaignView["creatives"] = {};
    for (const { status } of campaign.creatives) creatives[status] = (creatives[status] ?? 0) + 1;
    return tidy({
      id: campaign.id,
      channel: campaign.channel,
      name: campaign.name,
      status: campaign.status,
      creatives,
      totals: sums.get(campaign.id) ?? zero(),
      link: campaignLink(campaign),
      budget_daily: campaign.budget_daily,
      budget_total: campaign.budget_total,
      last_result: lastResult(campaign),
    });
  });
  const decisions = byStatus(project.campaigns)
    .filter((campaign) => campaign.status === "live" || campaign.status === "paused")
    .map((campaign) => decide(campaign, derive(sums.get(campaign.id) ?? zero(), plan.price), plan, dailyRoom(project, campaign)));
  const waiting = waitingOn(project);

  return {
    plan: tidy({ ...plan, updated: project.updated }),
    campaigns,
    numbers: { totals: derive(all, plan.price), campaigns: rows },
    decisions,
    next: nextOf(project, sums, decisions, dayOf(now.toISOString())),
    waiting_on_user: waiting.slice(0, L.waiting),
    waiting_more: Math.max(0, waiting.length - L.waiting),
  };
}

function campaignDetail(campaign: MarketingCampaign): MarketingCampaignDetail {
  let budget: number = L.detail_chars;
  const shown = campaign.creatives.map(({ text, ...creative }) => {
    if (text.length > budget) return creative;
    budget -= text.length;
    return { ...creative, text };
  });
  const { results, ...rest } = { ...campaign, earlier: undefined };
  return tidy({
    ...rest,
    link: campaignLink(campaign),
    creatives: shown,
    texts_left_out: shown.filter((creative) => !("text" in creative)).length,
    latest_results: results.slice(-14),
  });
}

// ---------------------------------------------------------------------------
// Writes
// ---------------------------------------------------------------------------

const names = (doc: MarketingDoc): string[] => doc.projects.map((item) => item.project);

const noPlan = (doc: MarketingDoc, name: string): string =>
  `No plan is saved for project "${name}", so ${doc.projects.length > 0 ? `use one of: ${listed(names(doc))}, or ` : ""}send action save with plan.product ${doc.projects.length > 0 ? "to start it" : "first"}.`;

function requireCampaign(project: MarketingProject, raw: string | undefined, where: string): MarketingCampaign {
  const ids = project.campaigns.map((campaign) => campaign.id);
  const instead = ids.length > 0 ? `send one of: ${listed(ids)}` : "create one with action campaign first";
  if (!raw) return fail(`${where} is missing, so ${ids.length > 0 ? `send the campaign id, one of: ${listed(ids)}` : instead}.`);
  const campaign = project.campaigns.find((item) => item.id === slug(raw));
  return campaign ?? fail(`No campaign "${cutText(slug(raw) || raw, 60)}" exists in project "${project.project}", so ${instead}.`);
}

/** A creative id may arrive alone or as "<campaign>/<creative>". */
function creativeId(raw: string, campaign: MarketingCampaign, where: string): string {
  const slash = raw.indexOf("/");
  if (slash >= 0 && slug(raw.slice(0, slash)) !== campaign.id) {
    fail(`${where} names another campaign than "${campaign.id}", so send the creative id alone.`);
  }
  return idOf(raw.slice(slash + 1), where);
}

/** Campaign budgets on one channel may not add up past what the plan gives that channel. */
function assertChannelBudgets(project: MarketingProject, channelName: string): void {
  const channel = project.plan.channels.find((item) => item.name === channelName);
  const running = project.campaigns.filter((campaign) => campaign.channel === channelName && campaign.status !== "done");
  for (const [field, span] of [["budget_daily", "a day"], ["budget_total", "in total"]] as const) {
    const cap = channel?.[field];
    const planned = round(running.reduce((sum, campaign) => sum + (campaign[field] ?? 0), 0));
    if (cap !== undefined && planned > cap) {
      fail(
        `Campaigns on channel ${channelName} would add up to ${usd(planned)} ${span}, above the ${usd(cap)} ${span} the plan gives that channel, so lower a campaign budget or have the user raise the channel budget with action save.`,
      );
    }
  }
}

function applyPlan(plan: MarketingPlanBody, input: PlanArgs): void {
  if (Object.values(input).every((value) => value === undefined)) {
    fail("plan has no fields in it, so send at least one of: product, audience, offer, proof, voice, goal, price, channels, rules.");
  }
  if (input.product !== undefined) plan.product = requiredText(input.product, "plan.product", L.text.product);
  if (input.offer !== undefined) plan.offer = optionalText(input.offer, "plan.offer", L.text.offer);
  if (input.price !== undefined) plan.price = moneyOf(input.price, "plan.price");
  for (const field of ["audience", "proof", "voice", "rules"] as const) {
    const value = input[field];
    if (value) plan[field] = listOf(value, `plan.${field}`, L.lists[field], field === "rules" ? L.text.rule : L.text.item);
  }
  if (input.goal !== undefined) {
    const metric = requiredText(input.goal.metric, "plan.goal.metric", L.text.metric);
    if (input.goal.target === undefined) fail("plan.goal.target is missing, so send the number the metric should reach.");
    plan.goal = tidy({
      metric,
      target: amountOf(input.goal.target, "plan.goal.target"),
      by: input.goal.by ? dateOf(input.goal.by, "plan.goal.by") : undefined,
    });
  }
  if (input.channels !== undefined) {
    if (input.channels.length > L.lists.channels) fail(`plan.channels has ${input.channels.length} items, so send at most ${L.lists.channels}.`);
    plan.channels = input.channels.map((item, index) => {
      const where = `plan.channels item ${index + 1}`;
      const money = (field: "budget_daily" | "budget_total") => (item[field] === undefined ? undefined : moneyOf(item[field], `${where} ${field}`));
      return tidy({
        name: channelOf(item.name, `${where} name`),
        purpose: optionalText(item.purpose, `${where} purpose`, L.text.purpose),
        cadence_per_week:
          item.cadence_per_week === undefined ? undefined : countOf(item.cadence_per_week, `${where} cadence_per_week`, L.numbers.cadence),
        budget_daily: money("budget_daily"),
        budget_total: money("budget_total"),
      });
    });
    const twice = plan.channels.find((channel, index) => plan.channels.findIndex((item) => item.name === channel.name) !== index);
    if (twice) fail(`plan.channels lists ${twice.name} twice, so send each channel once.`);
  }
  if (input.guardrails !== undefined) {
    const guardrails: NonNullable<MarketingPlanBody["guardrails"]> = {};
    for (const field of ["signup_cost", "paying_cost", "payback_months"] as const) {
      const value = input.guardrails[field];
      if (value === undefined) continue;
      if (round(value) <= 0 || value > L.numbers.money) fail(`plan.guardrails.${field} must be a number above 0, so send a plain number.`);
      guardrails[field] = round(value);
    }
    plan.guardrails = Object.keys(guardrails).length > 0 ? guardrails : undefined;
  }
}

function channelOf(value: string | undefined, where: string): string {
  const name = channelKey(requiredText(value, where, L.text.channel));
  return name || fail(`${where} must contain letters or digits, so send a channel such as x or email.`);
}

function savePlan(doc: MarketingDoc, name: string, input: PlanArgs, at: string): MarketingProject {
  let project = doc.projects.find((item) => item.project === name);
  if (!project) {
    if (doc.projects.length >= L.projects) {
      fail(`This account already holds ${L.projects} plans, the most allowed, so reuse one of: ${listed(names(doc))}, or clear one first.`);
    }
    if (!input.product) fail(`A new plan needs plan.product, so send one line that says what "${name}" is and who it is for.`);
    project = { project: name, plan: { product: "", audience: [], proof: [], voice: [], channels: [], rules: [] }, campaigns: [], created: at, updated: at };
    doc.projects.push(project);
  }
  applyPlan(project.plan, input);
  for (const channel of project.plan.channels) assertChannelBudgets(project, channel.name);
  project.updated = at;
  return project;
}

/**
 * The campaign a write means. With no id it is the one with the same name on
 * the same channel, or a new one. A name that only turns into the same id, or
 * the same name on another channel, never overwrites the campaign that has it.
 */
function campaignFor(project: MarketingProject, input: CampaignArgs, at: string): MarketingCampaign {
  const given = input.id ? idOf(input.id, "campaign.id") : undefined;
  if (given === undefined && input.name === undefined) fail("campaign needs id or name, so send the id of an existing campaign or a name for a new one.");
  const name = input.name === undefined ? "" : requiredText(input.name, "campaign.name", L.text.name);
  const channel = input.channel === undefined ? undefined : channelOf(input.channel, "campaign.channel");
  const base = given ?? slug(name);
  if (base.length === 0) fail("campaign.name has no letters from a to z or digits to make an id from, so send campaign.id as well.");
  const known = project.campaigns.find((item) =>
    given === undefined && channel !== undefined ? item.channel === channel && item.name.toLowerCase() === name.toLowerCase() : item.id === base,
  );
  if (known) return known;
  const ids = project.campaigns.map((item) => item.id);
  if (!name || !channel) {
    return fail(
      `No campaign "${cutText(base, 60)}" exists in project "${project.project}", so send channel and name to create it${ids.length > 0 ? ` or use one of: ${listed(ids)}` : ""}.`,
    );
  }
  if (ids.length >= L.campaigns) {
    fail(`Project "${project.project}" already holds ${L.campaigns} campaigns, the most allowed, so remove a finished one with action clear first.`);
  }
  const campaign: MarketingCampaign = { id: given ?? freeId(base, ids), channel, name, status: "draft", creatives: [], results: [], created: at, updated: at };
  project.campaigns.push(campaign);
  return campaign;
}

function saveCampaign(project: MarketingProject, input: CampaignArgs, at: string): MarketingCampaign {
  const campaign = campaignFor(project, input, at);
  if (input.name !== undefined) campaign.name = requiredText(input.name, "campaign.name", L.text.name);
  if (input.channel !== undefined) campaign.channel = channelOf(input.channel, "campaign.channel");
  // An empty text clears the field.
  if (input.objective !== undefined) campaign.objective = optionalText(input.objective, "campaign.objective", L.text.objective);
  if (input.audience !== undefined) campaign.audience = optionalText(input.audience, "campaign.audience", L.text.audience);
  if (input.landing_url !== undefined) campaign.landing_url = input.landing_url ? urlOf(input.landing_url, "campaign.landing_url") : undefined;
  if (input.utm !== undefined) {
    const [source, medium, tag, content] = (["source", "medium", "campaign", "content"] as const).map((field) => tagOf(input.utm?.[field], `campaign.utm.${field}`));
    if (!source || !medium || !tag) return fail("campaign.utm needs source, medium and campaign, so send all three as short tags.");
    campaign.utm = tidy({ source, medium, campaign: tag, content });
  }
  for (const field of ["budget_daily", "budget_total"] as const) {
    const value = input[field];
    if (value !== undefined) campaign[field] = moneyOf(value, `campaign.${field}`);
  }
  for (const field of ["starts", "ends"] as const) {
    const value = input[field];
    if (value !== undefined) campaign[field] = value ? dateOf(value, `campaign.${field}`) : undefined;
  }
  if (campaign.starts && campaign.ends && campaign.ends < campaign.starts) {
    fail(`campaign.ends ${campaign.ends} is before campaign.starts ${campaign.starts}, so send an end date on or after the start.`);
  }
  if (input.status !== undefined) {
    if (input.status === "live" && !campaign.creatives.some((creative) => creative.status === "approved" || creative.status === "live")) {
      fail(`Campaign "${campaign.id}" has no approved creative, so approve one with action creative before it goes live.`);
    }
    if (input.status === "live" && campaign.status !== "live") campaign.live_at = at;
    campaign.status = input.status;
  }
  assertChannelBudgets(project, campaign.channel);
  campaign.updated = at;
  return campaign;
}

interface CreativeWrite {
  campaign: MarketingCampaign;
  creative: MarketingCreative;
  message: string;
}

function saveCreative(project: MarketingProject, input: CreativeArgs, at: string): CreativeWrite {
  const campaign = requireCampaign(project, input.campaign, "creative.campaign");
  const text = optionalText(input.text, "creative.text", L.text.creative);
  const note = optionalText(input.note, "creative.note", L.text.note);
  const givenId = input.id ? creativeId(input.id, campaign, "creative.id") : undefined;
  const creative = campaign.creatives.find((item) => (givenId === undefined ? item.text === text : item.id === givenId));
  campaign.updated = at;

  if (!creative) {
    const ids = campaign.creatives.map((item) => item.id);
    if (text === undefined) {
      return fail(
        givenId !== undefined
          ? `No creative "${givenId}" exists in campaign "${campaign.id}", so send text to draft it${ids.length > 0 ? ` or use one of: ${listed(ids)}` : ""}.`
          : "creative needs id or text, so send the id of an existing creative or the text of a new one.",
      );
    }
    if (input.status !== undefined && input.status !== "draft") {
      fail("A new creative starts as a draft, so send it without status, show the user the exact text, then approve it with approved_text.");
    }
    if (input.approved_text !== undefined) {
      fail("A new creative cannot be approved in the same write, so save the draft first and approve it after the user has seen the exact text.");
    }
    if (ids.length >= L.creatives) {
      fail(`Campaign "${campaign.id}" already holds ${L.creatives} creatives, the most allowed, so reuse an id or remove one with action clear.`);
    }
    const kind = input.kind ?? CHANNEL_KIND.get(campaign.channel) ?? "post";
    // An id made here is never one that result rows of a removed creative still carry, so old numbers do not pass to a new text.
    const taken = new Set([...ids, ...campaign.results.map((row) => row.creative)]);
    let index = 1;
    while (taken.has(`${kind.replace("_", "-")}-${index}`)) index += 1;
    const fresh = tidy<MarketingCreative>({ id: givenId ?? `${kind.replace("_", "-")}-${index}`, kind, text, status: "draft", note, created: at, updated: at });
    campaign.creatives.push(fresh);
    return { campaign, creative: fresh, message: `Saved ${handle(campaign, fresh)} as a draft that needs the user's approval of the exact text.` };
  }

  const name = handle(campaign, creative);
  const show = () => ({ waiting_on_user: [waitingItem(campaign, creative)], waiting_more: 0 });
  const was = creative.status;
  let message = `Saved ${name}.`;
  creative.updated = at;
  if (input.kind !== undefined) creative.kind = input.kind;
  if (input.note !== undefined) creative.note = note;

  if (text !== undefined && text !== creative.text) {
    if (input.status !== undefined && input.status !== "draft") {
      fail("Changing the text returns the creative to draft, so send the new text alone and approve it after the user has seen it.");
    }
    if (input.approved_text !== undefined) {
      fail("Changing the text and approving it cannot share one write, so send the new text first and approve it after the user has seen it.");
    }
    creative.text = text;
    creative.status = "draft";
    delete creative.approved_at;
    message =
      was === "draft"
        ? `Saved the new text of ${name}, still a draft.`
        : `The text of ${name} changed, so it is a draft again and needs the user's approval.`;
    return { campaign, creative, message };
  }
  if (input.status === undefined) {
    if (input.approved_text !== undefined) fail("approved_text goes with status approved, so send both in one write.");
    return { campaign, creative, message };
  }

  if (input.approved_text !== undefined && input.approved_text !== creative.text) {
    fail(`approved_text is not identical to the stored text of ${name}, so show the user the stored text and send it back unchanged.`, show());
  }
  const approvedNow = input.approved_text !== undefined;
  switch (input.status) {
    case "draft":
      delete creative.approved_at;
      message = `${name} is a draft and needs the user's approval of the exact text.`;
      break;
    case "approved":
      if (!approvedNow) {
        fail(`Approving ${name} needs approved_text identical to its stored text, so show the user that exact text and send it back unchanged.`, show());
      }
      creative.approved_at = at;
      message = `${name} is approved exactly as stored.`;
      break;
    case "live":
      if (approvedNow) creative.approved_at = at;
      if (!creative.approved_at) {
        fail(`${name} is not approved, so approve it first with status approved and approved_text identical to its text.`, show());
      }
      if (campaign.status === "paused" || campaign.status === "done") {
        fail(`Campaign "${campaign.id}" is ${campaign.status}, so set it live with action campaign before marking ${name} live.`);
      }
      // A creative that was paused and comes back keeps the day it first went live, so the weekly count does not see it twice.
      if (was !== "live" && !(was === "paused" && creative.live_at)) creative.live_at = at;
      message = `${name} is marked live.`;
      if (campaign.status !== "live") {
        campaign.status = "live";
        campaign.live_at = at;
        message = `${name} is marked live, and campaign ${campaign.id} is now marked live.`;
      }
      break;
    case "paused":
      if (was !== "live" && was !== "paused") {
        fail(`${name} is ${was}, and only a live creative can be paused, so send status rejected or draft instead.`);
      }
      message = `${name} is paused.`;
      break;
    case "rejected":
      delete creative.approved_at;
      message = `${name} is rejected and will not go live.`;
      break;
  }
  creative.status = input.status;
  return { campaign, creative, message };
}

function saveResult(project: MarketingProject, input: ResultArgs, now: Date): { id: string; message: string } {
  const campaign = requireCampaign(project, input.campaign, "result.campaign");
  const date = dateOf(input.date, "result.date");
  const today = dayOf(now.toISOString());
  if (daysBetween(today, date) > 1) fail(`result.date ${date} is in the future, so send the day the numbers are for, ${today} at the latest.`);
  if (campaign.earlier && date <= campaign.earlier.through) {
    fail(`Results up to ${campaign.earlier.through} are already folded into the totals of "${campaign.id}", so log a later date.`);
  }
  const row: MarketingResultRow = { date };
  if (input.creative) {
    row.creative = creativeId(input.creative, campaign, "result.creative");
    const ids = campaign.creatives.map((creative) => creative.id);
    if (!ids.includes(row.creative)) {
      fail(
        ids.length > 0
          ? `No creative "${row.creative}" exists in campaign "${campaign.id}", so send one of: ${listed(ids)}, or leave creative out to log the whole campaign.`
          : `Campaign "${campaign.id}" has no creative, so leave creative out to log the whole campaign.`,
      );
    }
  }
  for (const metric of METRICS) {
    const value = input[metric];
    if (value !== undefined) row[metric] = (metric === "spend" || metric === "revenue" ? moneyOf : countOf)(value, `result.${metric}`);
  }
  if (METRICS.every((metric) => row[metric] === undefined)) fail(`result has no numbers in it, so send at least one of: ${METRICS.join(", ")}.`);
  if (row.clicks !== undefined && row.impressions !== undefined && row.clicks > row.impressions) {
    fail(`result.clicks ${row.clicks} is above result.impressions ${row.impressions}, so send the numbers as the platform reports them.`);
  }
  const others = campaign.results.filter((item) => item.date !== date || item.creative !== row.creative);
  const verb = others.length < campaign.results.length ? "Replaced" : "Logged";
  campaign.results = [...others, row].sort((a, b) => a.date.localeCompare(b.date) || (a.creative ?? "").localeCompare(b.creative ?? ""));
  foldOldest(campaign);
  campaign.updated = now.toISOString();
  const id = `${campaign.id}${row.creative ? `/${row.creative}` : ""} ${date}`;
  const idle = campaign.status === "draft" || campaign.status === "ready";
  return {
    id,
    message: `${verb} the result row for ${id}${idle ? `, and the campaign is still marked ${campaign.status}, so set its status if it is running` : ""}.`,
  };
}

// ---------------------------------------------------------------------------
// Export
// ---------------------------------------------------------------------------

const cell = (value: string | number | undefined): string => (value === undefined ? "" : String(value).replace(/\|/g, "/").replace(/\n/g, " "));

const money = (value: number | undefined): string => (value === undefined ? "" : usd(value));

const table = (titles: string[], rows: (string | number | undefined)[][]): string[] =>
  [titles, titles.map(() => "---"), ...rows].map((row) => `| ${row.map(cell).join(" | ")} |`).concat("");

const bullets = (title: string, items: string[], none = "None saved."): string[] => [
  `### ${title}`,
  "",
  ...(items.length > 0 ? items.map((item) => `- ${item}`) : [none]),
  "",
];

/** "- Label: value" for every value that is set. */
const facts = (pairs: [string, string | undefined][]): string[] => pairs.flatMap(([label, value]) => (value ? [`- ${label}: ${value}`] : []));

const soFar = (sums: MarketingSums): string =>
  `${usd(sums.spend)} spent, ${plural(sums.clicks, "click")}, ${plural(sums.signups, "signup")}, ${plural(sums.paid, "paying account")}`;

function campaignMarkdown(campaign: MarketingCampaign): string {
  const link = campaignLink(campaign);
  const out = [
    `### ${campaign.name} (${campaign.id})`,
    "",
    ...facts([
      ["Channel", campaign.channel],
      ["Status", campaign.status],
      ["Objective", campaign.objective],
      ["Audience", campaign.audience],
      [link ? "Link" : "Landing page", link ?? campaign.landing_url],
      ["Daily budget", money(campaign.budget_daily)],
      ["Total budget", money(campaign.budget_total)],
      ["Dates", campaign.starts || campaign.ends ? `${campaign.starts ?? "open"} to ${campaign.ends ?? "open"}` : undefined],
      ["So far", soFar(campaignSums(campaign))],
    ]),
    "",
  ];
  if (campaign.creatives.length === 0) out.push("No creatives yet.", "");
  for (const creative of campaign.creatives) {
    out.push(`#### ${creative.id} (${kindName(creative.kind)}, ${creative.status})`, "");
    out.push(...creative.text.split("\n").map((line) => (line.length > 0 ? `> ${line}` : ">")), "");
    if (creative.note) out.push(`Note: ${creative.note}`, "");
  }
  const rows = campaign.results.slice(-14);
  if (rows.length > 0) {
    out.push(`Latest ${plural(rows.length, "result row")} of ${resultRows(campaign)}:`, "");
    out.push(
      ...table(
        ["Date", "Creative", "Spend", "Impressions", "Clicks", "Signups", "Paying", "Revenue"],
        rows.map((row) => [row.date, row.creative ?? "all", row.spend, row.impressions, row.clicks, row.signups, row.paid, row.revenue]),
      ),
    );
  }
  return out.join("\n");
}

/**
 * The whole plan as readable markdown: the plan, the numbers, what is next,
 * then every campaign with the exact text of its creatives. `only` narrows it
 * to one campaign. A very large plan is cut at a campaign boundary and says so.
 */
export function exportMarkdown(plan: MarketingProject, now: Date = new Date(), only?: string): string {
  const { plan: body, campaigns } = plan;
  const out: string[] = [`# Marketing plan: ${plan.project}`, "", `Plan saved ${dayOf(plan.updated)}. Exported ${dayOf(now.toISOString())}.`, ""];

  if (only === undefined) {
    const { numbers, decisions, next, waiting_on_user, waiting_more } = stateOf(plan, now);
    const waiting = waiting_on_user.length + waiting_more;
    out.push(
      "## Plan",
      "",
      ...facts([
        ["Product", body.product],
        ["Offer", body.offer],
        ["Price", body.price === undefined ? undefined : `${usd(body.price)} a month per paying account`],
        ["Goal", body.goal && goalText(body.goal)],
      ]),
      "",
      ...bullets("Audience", body.audience),
      ...bullets("Proof", body.proof, "None saved. Use no numbers or results in copy until a fact is added."),
      ...bullets("Voice", body.voice),
      ...bullets("Plan rules", body.rules),
      "### Channels",
      "",
      ...(body.channels.length === 0
        ? ["None saved.", ""]
        : table(
            ["Channel", "Purpose", "A week", "Daily budget", "Total budget"],
            body.channels.map((item) => [item.name, item.purpose, item.cadence_per_week, money(item.budget_daily), money(item.budget_total)]),
          )),
      "## Numbers",
      "",
      `${soFar(numbers.totals)}, ${usd(numbers.totals.revenue)} revenue.`,
      "",
      ...(decisions.length > 0 ? bullets("Decisions", decisions.map((item) => `${item.campaign}: ${item.action}. ${item.reason}`)) : []),
      "## Next",
      "",
      ...(next.length > 0 ? next.map((item, index) => `${index + 1}. ${item.do} (${item.who}) ${item.why}`) : ["Nothing is due."]),
      "",
      ...(waiting > 0 ? [`${plural(waiting, "draft")} ${waiting === 1 ? "waits" : "wait"} for the user's approval of the exact text.`, ""] : []),
    );
  }

  out.push("## Campaigns", "");
  if (campaigns.length === 0) out.push("No campaigns yet.", "");
  let size = out.join("\n").length;
  const leftOut: string[] = [];
  for (const campaign of campaigns) {
    if (only !== undefined && campaign.id !== only) continue;
    const section = campaignMarkdown(campaign);
    if (leftOut.length > 0 || size + section.length > L.export_chars) {
      leftOut.push(campaign.id);
      continue;
    }
    out.push(section);
    size += section.length + 1;
  }
  if (leftOut.length > 0) {
    out.push(`Left out to keep this export short: ${leftOut.join(", ")}. Ask for one with action export and campaign.id.`, "");
  }
  out.push("## Rules", "", ...MARKETING_RULES.map((rule) => `- ${rule}`), "");
  return out.join("\n");
}

const goalText = (goal: NonNullable<MarketingPlanBody["goal"]>, max: number = L.text.metric): string =>
  `${cutText(goal.metric, max)}, target ${goal.target}${goal.by ? ` by ${goal.by}` : ""}`;

// ---------------------------------------------------------------------------
// The tool
// ---------------------------------------------------------------------------

const PARTS = ["plan", "campaign", "creative", "result"] as const;
type Part = (typeof PARTS)[number];

const TAKES: Record<MarketingAction, readonly Part[]> = {
  get: ["campaign"],
  next: ["campaign"],
  save: ["plan"],
  campaign: ["campaign"],
  creative: ["creative"],
  result: ["result"],
  export: ["campaign"],
  clear: ["campaign", "creative"],
};

/** Remove one creative, one campaign or a whole plan. */
function clearPart(doc: MarketingDoc, project: MarketingProject, args: Args): { message: string; removed: NonNullable<MarketingResult["removed"]> } {
  const removed = { projects: 0, campaigns: 0, creatives: 0, results: 0 };
  if (args.creative !== undefined) {
    const campaign = requireCampaign(project, args.creative.campaign, "creative.campaign");
    const id = creativeId(requiredText(args.creative.id, "creative.id", WIRE.line), campaign, "creative.id");
    const left = campaign.creatives.filter((creative) => creative.id !== id);
    if (left.length === campaign.creatives.length) fail(`No creative "${id}" exists in campaign "${campaign.id}", so there is nothing to remove.`);
    campaign.creatives = left;
    const kept = campaign.results.filter((row) => row.creative === id).length;
    const rows = kept > 0 ? `, and its ${plural(kept, "result row")} ${kept === 1 ? "stays" : "stay"} in the totals of campaign ${campaign.id}` : "";
    return { removed: { ...removed, creatives: 1 }, message: `Removed creative ${campaign.id}/${id}${rows}.` };
  }
  const one = args.campaign === undefined ? undefined : requireCampaign(project, args.campaign.id, "campaign.id");
  const gone = one ? [one] : project.campaigns;
  removed.campaigns = gone.length;
  for (const campaign of gone) {
    removed.creatives += campaign.creatives.length;
    removed.results += resultRows(campaign);
  }
  if (one) {
    project.campaigns = project.campaigns.filter((item) => item !== one);
    return { removed, message: `Removed campaign ${one.id} with its creatives and results.` };
  }
  doc.projects = doc.projects.filter((item) => item !== project);
  removed.projects = 1;
  return { removed, message: `Removed the plan for project ${project.project} with its campaigns, creatives and results.` };
}

async function run(store: Store, userId: string, args: Args, doc: MarketingDoc, name: string, now: Date): Promise<Omit<MarketingResult, "rules">> {
  const { action } = args;
  const at = now.toISOString();
  const ok = (project: MarketingProject, extra: Partial<MarketingResult> = {}) =>
    ({ status: "ok", project: project.project, ...extra, ...stateOf(project, now) }) as const;
  const saved = async (project: MarketingProject, extra: Partial<MarketingResult>) => {
    await write(store, userId, doc);
    return ok(project, extra);
  };

  if (action === "save") {
    // A plan write with no project named means main. When the account holds other plans and no main,
    // the write says which plan it is for, so one product's plan is never overwritten with another's.
    if (args.project === undefined && doc.projects.length > 0 && !names(doc).includes("main")) {
      fail(
        `No project was named and this account's plans are: ${listed(names(doc))}, so send project with one of them to change it, or with a new name to start another plan.`,
        { projects: names(doc) },
      );
    }
    const project = savePlan(doc, name, args.plan ?? {}, at);
    return saved(project, { saved: { type: "plan", id: project.project }, message: `Saved the plan for project ${project.project}.` });
  }
  if (action === "clear" && args.project === undefined) fail("Action clear needs project, so send the exact name of the plan to clear.");

  const project = doc.projects.find((item) => item.project === name);
  if (!project) {
    if (action !== "get" && action !== "next") return fail(noPlan(doc, name), { projects: names(doc) });
    const first: MarketingNext = {
      do: `Ask the user for the product, audience, offer, goal, price and channels, then save them for project ${name} with action save.`,
      why: "No plan is saved yet, so every assistant would improvise its own.",
      who: "agent",
    };
    return { status: "empty", project: name, message: noPlan(doc, name), projects: names(doc), next: [first], waiting_on_user: [], waiting_more: 0 };
  }

  if (action === "clear") {
    const cleared = clearPart(doc, project, args);
    if (cleared.removed.projects === 0) return saved(project, cleared);
    await write(store, userId, doc);
    return { status: "cleared", project: name, ...cleared, projects: names(doc) };
  }
  if (action === "campaign") {
    const { id, status } = saveCampaign(project, args.campaign ?? {}, at);
    return saved(project, { saved: { type: "campaign", id, status }, message: `Saved campaign ${id} as ${status}.` });
  }
  if (action === "creative") {
    const { campaign, creative, message } = saveCreative(project, args.creative ?? {}, at);
    return saved(project, {
      saved: { type: "creative", id: handle(campaign, creative), status: creative.status },
      message,
      checks: checkCreative(creative, campaign, project.plan, now),
    });
  }
  if (action === "result") {
    const { id, message } = saveResult(project, args.result ?? {}, now);
    return saved(project, { saved: { type: "result", id }, message });
  }

  const one = args.campaign === undefined ? undefined : requireCampaign(project, args.campaign.id, "campaign.id");
  if (action === "export") return { status: "ok", project: name, markdown: exportMarkdown(project, now, one?.id) };
  return ok(project, one && { campaign: campaignDetail(one) });
}

/**
 * The marketing_plan tool. Reads never write. A write is refused whole or saved
 * whole. Bad input never throws: it comes back as status "invalid" with one
 * sentence saying what to send instead.
 */
export async function marketingPlan(store: Store, userId: string, input: unknown, now: Date = new Date()): Promise<MarketingResult> {
  const rules = [...MARKETING_RULES];
  let name = (isRecord(input) && typeof input.project === "string" && cutText(slug(input.project), L.text.id)) || "main";
  try {
    const parsed = MarketingInput.safeParse(input);
    if (!parsed.success) return fail(issueSentence(parsed.error.issues[0]));
    const args = parsed.data;
    const { action } = args;
    for (const part of PARTS) {
      if (args[part] !== undefined && !TAKES[action].includes(part)) {
        fail(`Action ${action} does not take ${part}, so send ${part} with action ${part === "plan" ? "save" : part}.`);
      }
    }
    const needed = PARTS.find((part) => part === (action === "save" ? "plan" : action));
    if (needed !== undefined && args[needed] === undefined) fail(`Action ${action} needs ${needed}, so send ${needed} with the fields to store.`);
    if (args.project !== undefined) idOf(args.project, "project");
    const doc = await read(store, userId);
    name = defaultProject(doc, args.project);
    return { ...(await run(store, userId, args, doc, name, Number.isNaN(now.getTime()) ? new Date() : now)), rules };
  } catch (error) {
    if (error instanceof Invalid) return { status: "invalid", project: name, message: error.message, ...error.extra, rules };
    throw error;
  }
}

/**
 * The short version for start on marketing work: null when the account has no
 * plan for that project, otherwise one line under 300 characters (product,
 * goal, live campaigns, spend and paying accounts so far), the top three things
 * to do and the drafts that wait for the user. It only reads. A project left
 * out, empty or "global" means the default plan: main, else the account's only
 * plan. A draft longer than MARKETING_LIMITS.brief.text is cut here and says
 * where to read all of it.
 */
export async function marketingBrief(store: Store, userId: string, project?: string, now: Date = new Date()): Promise<MarketingBrief | null> {
  const doc = await read(store, userId);
  const wanted = slug(project ?? "") === "global" ? "" : slug(project ?? "");
  // A plan saved without a name is the account's, whatever project the work is in. With two plans it could be another product's.
  const unnamed = doc.projects.length === 1 && doc.projects[0].project === "main" ? doc.projects[0] : null;
  const found = doc.projects.find((item) => item.project === defaultProject(doc, wanted)) ?? unnamed;
  if (!found) return null;
  const { numbers, next } = stateOf(found, Number.isNaN(now.getTime()) ? new Date() : now);
  const live = found.campaigns.filter((campaign) => campaign.status === "live").map((campaign) => campaign.id);
  const head = `Marketing plan ${found.project}: `;
  const goal = found.plan.goal ? `Goal: ${goalText(found.plan.goal, 40)}.` : "No goal saved yet.";
  const count = live.length > 0 ? `${plural(live.length, "campaign")} marked live` : "No campaign marked live";
  const tail = (running: string): string => `. ${goal} ${running}. Logged so far: ${usd(numbers.totals.spend)} spent, ${plural(numbers.totals.paid, "paying account")}.`;
  // The numbers are never the part that is cut: the campaign names go first, then the product line gives way.
  const named = tail(live.length > 0 ? `${count}: ${listed(live, 2)}` : count);
  const end = head.length + named.length + 40 <= L.brief.line ? named : tail(count);
  const product = cutText(found.plan.product, Math.max(12, L.brief.line - head.length - end.length)).replace(/[.\s]+$/u, "");
  return {
    line: cutText(`${head}${product}${end}`, L.brief.line),
    next: next.slice(0, L.brief.next).map((item) => item.do),
    waiting: waitingOn(found, L.brief.text).slice(0, L.waiting),
  };
}
