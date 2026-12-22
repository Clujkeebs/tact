/**
 * The runs the home page shows are real output, not copy.
 *
 * This script builds sample accounts in memory and drives them through the
 * same functions the MCP server calls (`remember`, `setup`, `start`, `finish`).
 *
 * The developer's account:
 *
 *   1. states five things about how it works and syncs a Claude Code setup
 *      with nine servers and twelve skills;
 *   2. `first`: start for "fix the signup bug", the account's first run;
 *   3. ten runs are finished, that one included, with what an agent reports:
 *      the outcome, the evidence, a problem met twice, one correction from
 *      the user, and the installed tools it used;
 *   4. `later`: start for "fix the signup bug" again, the eleventh run;
 *   5. `runs`: start for the four requests in the home page's run sheet.
 *
 * `versus` is the same request with and without that history, for four
 * requests on two accounts. Two of them are not code: a small online shop,
 * working in the Claude app with connectors, asks for a launch post that must
 * not be published without its yes, and for a comparison of supplier prices.
 * Each entry holds what `start` returns on the account's first day and what
 * it returns after the account's ten finished runs. Every one of those starts
 * runs on its own copy of the account, so no demo run sees another.
 *
 * The result is written to src/data/demo-runs.generated.json with the fields
 * a page shows. Run ids and tokens are random, so they are left out; the clock
 * is fixed, so an unchanged account produces an unchanged file.
 * `tests/demo-runs.test.ts` runs the same builder and fails on any drift.
 *
 * Run `npm run demo:runs` after changing the agent code or an account below.
 */

import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { syncSetup, type SetupInput } from "../src/lib/agent/inventory";
import { remember, type RememberInput } from "../src/lib/agent/memory";
import { finishRun, startRun, type FinishInput } from "../src/lib/agent/run";
import type { Store } from "../src/lib/store/types";
import type { Plan } from "../src/lib/types";

const PLAN: Plan = "free";
const CLIENT = "claude-code";
const APP_URL = "https://www.tactmcp.com";
const DAY_MS = 24 * 60 * 60 * 1000;
/** The day the account connects. Every later moment is counted from it. */
const DAY_ONE = Date.parse("2026-11-23T09:00:00.000Z");
const at = (day: number, minutes = 0) => new Date(DAY_ONE + day * DAY_MS + minutes * 60_000);

/** The requests in the run sheet, as a person types them. */
export const DEMO_REQUESTS = ["fix the login bug", "make the pricing page look better", "add stripe checkout", "deploy this"] as const;
/** The request started twice, ten finished runs apart. */
export const COMPARE_REQUEST = "fix the signup bug";

/** What the account told its agent to remember, oldest first. */
const MEMORIES: RememberInput[] = [
  { kind: "stack", text: "Next.js on Vercel, Postgres on Supabase, Vitest for tests." },
  { kind: "permission", text: "Ask before anything that touches production: deploys, migrations, environment variables." },
  { kind: "rule", text: "Run the type check and the tests before you say it is done." },
  { kind: "rule", text: "No new dependencies without asking me first." },
  { kind: "rule", text: "Never commit straight to main. Open a pull request." },
];

/** What the account's Claude Code has installed: nine servers, twelve skills. No payments server. */
const SETUP: SetupInput = {
  client: CLIENT,
  mcp_servers: [
    { name: "GitHub", description: "Repos, issues and pull requests" },
    { name: "Supabase", description: "The project's Postgres database" },
    { name: "Vercel", description: "Deployments, domains and environment variables" },
    { name: "Sentry", description: "Errors and stack traces from production" },
    { name: "Playwright", description: "A real browser: load pages, click, screenshot" },
    { name: "Context7", description: "Current library documentation" },
    { name: "Linear", description: "Issues and projects" },
    { name: "Figma", description: "Design files and components" },
    { name: "Tact", description: "The manager for your coding agent" },
  ],
  skills: [
    { name: "systematic-debugging", description: "Use when encountering any bug, test failure or unexpected behaviour" },
    { name: "test-driven-development", description: "Write the test first, watch it fail, then write the code" },
    { name: "frontend-design", description: "Distinctive, production-grade interfaces" },
    { name: "code-review", description: "Review a change for correctness before it merges" },
    { name: "deploy-checklist", description: "Steps to run before and after a production deploy" },
    { name: "stripe-best-practices", description: "Stripe integration decisions: Checkout, webhooks, subscriptions" },
    { name: "writing-plans", description: "Turn a spec into a step-by-step plan before touching code" },
    { name: "verification-before-completion", description: "Run the checks and read the output before claiming work is done" },
    { name: "brainstorming", description: "Explore intent and requirements before building something new" },
    { name: "security-review", description: "Check a change for injection and secrets problems" },
    { name: "docs-writer", description: "Write and update guides and API reference" },
    { name: "database-migrations", description: "Write and roll out a schema change safely" },
  ],
};

/** The flaky suite two runs met. The first could not solve it; the second reports the fix. */
const SHARED_ROW_PROBLEM = {
  what: "A test passes alone and fails in the full run",
  cause: "Two test files write the same user row",
};

type Report = Omit<FinishInput, "run">;
/** A run the account finished: the request, and the report its agent sent to finish. */
interface PastRun {
  request: string;
  report: Report;
}

/**
 * Ten runs over three weeks, oldest first, each with the report its agent
 * sends to finish. The first one is the run `first` opens.
 */
const HISTORY: PastRun[] = [
  {
    request: COMPARE_REQUEST,
    report: {
      outcome: "done",
      summary: "Signup refused addresses with a plus sign. The validator pattern was wrong.",
      evidence: { tests: "passed" },
      skills_used: ["debug.reproduce", "test.regression-first"],
      tools_used: ["systematic-debugging", "Sentry"],
    },
  },
  {
    request: "add a rate limit to the signup form",
    report: {
      outcome: "done",
      summary: "Five attempts a minute per address, with a test for the sixth.",
      evidence: { tests: "passed" },
      skills_used: ["code.read-first", "code.acceptance-first"],
      tools_used: ["test-driven-development"],
    },
  },
  {
    request: "fix the password reset bug",
    report: {
      outcome: "failed",
      summary: "The fix is written, but its test fails when the whole suite runs.",
      problems: [SHARED_ROW_PROBLEM],
      skills_used: ["debug.reproduce"],
      tools_used: ["systematic-debugging"],
    },
  },
  {
    request: "write tests for the invoice total",
    report: {
      outcome: "done",
      summary: "Six cases for rounding, tax and an empty invoice.",
      evidence: { tests: "passed" },
      skills_used: ["test.behaviour", "test.boundaries"],
      tools_used: ["test-driven-development"],
    },
  },
  {
    request: "fix the logout bug",
    report: {
      outcome: "done",
      summary: "Logout left the refresh token valid. It is revoked now.",
      evidence: { tests: "passed" },
      problems: [{ ...SHARED_ROW_PROBLEM, fix: "Create a fresh user in each test" }],
      user_feedback: ["Show me the failing test before you change the code."],
      skills_used: ["debug.reproduce", "debug.cause-first", "test.regression-first"],
      tools_used: ["systematic-debugging", "Sentry", "Supabase"],
    },
  },
  {
    request: "review my PR",
    report: {
      outcome: "done",
      summary: "Three findings, one of them a missing null check in the webhook handler.",
      evidence: { proof: "Read all 14 changed files; each finding names its file and line" },
      skills_used: ["review.read-intent", "review.findings"],
      tools_used: ["GitHub", "code-review"],
    },
  },
  {
    request: "fix the failing build",
    report: {
      outcome: "done",
      summary: "A type error in the invoice route broke the build.",
      evidence: { proof: "npx tsc --noEmit printed no errors and the Vercel build passed" },
      skills_used: ["debug.read-the-error"],
      tools_used: ["systematic-debugging", "Vercel"],
    },
  },
  {
    request: "improve the onboarding page",
    report: {
      outcome: "done",
      summary: "One call to action above the fold and readable contrast on the form.",
      evidence: { grade: "B", verdict: "improved" },
      skills_used: ["conversion.audit-loop"],
      tools_used: ["frontend-design", "Playwright"],
    },
  },
  {
    request: "fix the duplicate invoice bug",
    report: {
      outcome: "done",
      summary: "A retried webhook created the invoice twice. The handler now checks the event id.",
      evidence: { tests: "passed" },
      skills_used: ["debug.reproduce", "debug.cause-first", "test.regression-first"],
      tools_used: ["systematic-debugging", "Sentry", "Supabase"],
    },
  },
  {
    request: "deploy the billing fix",
    report: {
      outcome: "partial",
      summary: "The preview is live. Production waits for your yes.",
      skills_used: ["ops.current-state"],
      tools_used: ["Vercel", "deploy-checklist"],
    },
  },
];

/** One sample account: what it told its agent, what it has installed, and the runs it finished. */
interface Account {
  id: string;
  /** How a page names the account. */
  who: string;
  user: string;
  project: string;
  client: string;
  memories: RememberInput[];
  setup: SetupInput;
  history: PastRun[];
}

const DEVELOPER: Account = {
  id: "developer",
  who: "A developer working in Claude Code",
  user: "sample-account",
  project: "ledger",
  client: CLIENT,
  memories: MEMORIES,
  setup: SETUP,
  history: HISTORY,
};

/** The stale price two of the shop's runs met. The first could not solve it; the second reports the fix. */
const OLD_PRICE_PROBLEM = {
  what: "prices from suppliers or in a launch post turn out to be out of date",
  cause: "They were copied from an old email",
};

/**
 * A small online shop working in the Claude app: five stated lines, six
 * connectors, four skills, and ten runs over the same three weeks. None of
 * its work is code.
 */
const SHOP: Account = {
  id: "shop",
  who: "A small online shop working in the Claude app",
  user: "sample-shop",
  project: "shop",
  client: "claude",
  memories: [
    { kind: "brand", text: "We sell hand-thrown mugs and bowls online. Our buyers are furnishing a first home." },
    { kind: "permission", text: "Never publish, send or order anything without my yes. Drafts only." },
    { kind: "rule", text: "Plain words. No exclamation marks." },
    { kind: "rule", text: "Every price in pounds, delivery included." },
    { kind: "rule", text: "Say where each number came from." },
  ],
  setup: {
    client: "claude",
    connectors: [
      { name: "Gmail", description: "Read, draft and send email" },
      { name: "Google Sheets", description: "Read and edit spreadsheets" },
      { name: "Google Drive", description: "Files and documents" },
      { name: "Shopify", description: "Products, prices, orders and customers of the shop" },
      { name: "Canva", description: "Design files for posts and product images" },
      { name: "Web search", description: "Search the web and fetch pages" },
    ],
    mcp_servers: [{ name: "Tact", description: "The manager for your AI agent" }],
    skills: [
      { name: "brand-voice", description: "Write in the shop's own voice, from past posts and product pages" },
      { name: "vendor-review", description: "Compare suppliers on cost, lead time and risk" },
      { name: "social-content", description: "Draft social posts and launch announcements for each channel" },
      { name: "customer-reply", description: "Draft a reply to a customer email in the shop's tone" },
    ],
  },
  history: [
    {
      request: "write the product description for the speckled mug",
      report: {
        outcome: "done",
        summary: "Two versions, 60 and 120 words, both in plain words.",
        evidence: { proof: "Read both drafts against the three rules: no exclamation marks, the price shown with delivery" },
        tools_used: ["brand-voice", "Shopify"],
      },
    },
    {
      request: "compare postage prices for a 2 kg parcel",
      report: {
        outcome: "done",
        summary: "Three carriers compared on the same parcel. The cheapest tracked option is named.",
        evidence: { proof: "Each price was read from the carrier's own price page today and the link is in the sheet" },
        tools_used: ["Web search", "Google Sheets"],
      },
    },
    {
      request: "write the instagram post for the autumn bowls",
      report: {
        outcome: "partial",
        summary: "The post is drafted, but one price in it does not match the shop.",
        problems: [OLD_PRICE_PROBLEM],
        tools_used: ["social-content"],
      },
    },
    {
      request: "draft a reply to the customer with the chipped bowl",
      report: {
        outcome: "done",
        summary: "An apology, a replacement offer and the returns address, saved as a draft.",
        evidence: { proof: "The draft is in Gmail drafts and the sent folder shows nothing new" },
        tools_used: ["customer-reply", "Gmail"],
      },
    },
    {
      request: "compare box prices from our two packaging suppliers",
      report: {
        outcome: "done",
        summary: "Both suppliers compared for 200 boxes, delivery included. One is cheaper above 150 boxes.",
        evidence: { proof: "Both prices come from quotes dated this month and each quote email is linked in the sheet" },
        problems: [{ ...OLD_PRICE_PROBLEM, fix: "Take every price from the newest quote or the live listing, and give its date" }],
        user_feedback: ["Mark anything you had to guess."],
        tools_used: ["vendor-review", "Gmail", "Google Sheets"],
      },
    },
    {
      request: "write the instagram posts for the winter sale",
      report: {
        outcome: "done",
        summary: "Six posts, one for each day of the sale, as drafts.",
        evidence: { proof: "Six drafts are in the shared folder and nothing was scheduled" },
        tools_used: ["social-content", "Google Drive"],
      },
    },
    {
      request: "check last month's orders for late deliveries",
      report: {
        outcome: "done",
        summary: "Seven orders arrived more than five days after dispatch, six of them with one carrier.",
        evidence: { proof: "Counted from the Shopify order export: 7 of 212 orders" },
        tools_used: ["Shopify", "Google Sheets"],
      },
    },
    {
      request: "write the facebook post for the seconds sale",
      report: {
        outcome: "done",
        summary: "One post in the shop's voice, with the sale dates and the price range.",
        evidence: { proof: "The draft is in the shared folder and both prices match the live listing today" },
        tools_used: ["social-content", "Shopify"],
      },
    },
    {
      request: "compare glaze prices from our two glaze suppliers",
      report: {
        outcome: "done",
        summary: "Both suppliers compared for 20 litres, delivery included.",
        evidence: { proof: "Both prices come from quotes dated this week and each quote email is linked in the sheet" },
        tools_used: ["vendor-review", "Gmail", "Google Sheets"],
      },
    },
    {
      request: "send the wholesale price list to the cafe",
      report: {
        outcome: "partial",
        summary: "The email is drafted. Sending waits for your yes.",
        tools_used: ["Gmail"],
      },
    },
  ],
};

/** The sample accounts, in the order a page lists them. Exported so the tests can hold the file to them. */
export const DEMO_ACCOUNTS: readonly Account[] = [DEVELOPER, SHOP];

/**
 * The requests shown with and without an account's history: the chip a page
 * prints, the account that asks, and the words as that person types them.
 */
export const VERSUS = [
  { id: "bug", label: "Fix a bug", account: DEVELOPER.id, request: COMPARE_REQUEST },
  { id: "deploy", label: "Deploy", account: DEVELOPER.id, request: "deploy this" },
  { id: "post", label: "Write a launch post", account: SHOP.id, request: "write the launch post for the new glaze range. do not publish it without my approval" },
  { id: "prices", label: "Compare supplier prices", account: SHOP.id, request: "compare prices from our three clay suppliers" },
] as const;

/**
 * The agent layer keeps everything in the key/value cache, so that is all this
 * store has. `fork` hands back a copy with the same rows: every start a page
 * shows runs on its own copy, so one demo run never lands on another's board.
 */
type MemoryStore = Store & { fork(): MemoryStore };

function memoryStore(seed?: ReadonlyMap<string, unknown>): MemoryStore {
  const rows = new Map<string, unknown>();
  for (const [key, value] of seed ?? []) rows.set(key, structuredClone(value));
  const cache: Pick<Store, "cacheGet" | "cacheSet"> = {
    async cacheGet(key) {
      return rows.has(key) ? { output: structuredClone(rows.get(key)), hits: 0, created_at: at(0).toISOString() } : null;
    },
    async cacheSet({ key, output }) {
      rows.set(key, structuredClone(output));
    },
  };
  return Object.assign(cache as Store, { fork: () => memoryStore(rows) });
}

type Started = Awaited<ReturnType<typeof startRun>>;

/** A start response without its random parts (the run token and ids) and without the skill bodies. */
function shown(request: string, run: Started) {
  return {
    request,
    status: run.status,
    understood: run.understood,
    brief: run.brief,
    know: run.know,
    use: {
      skills: run.use.skills.map(({ id, title, source }) => ({ id, title, source })),
      your_skills: run.use.your_skills,
      yours: run.use.yours,
      tact: run.use.tact,
      missing: run.use.missing,
    },
    plan: { steps: run.plan.steps },
    ask_first: run.ask_first,
    done_when: run.done_when,
    ...(run.watch_out ? { watch_out: run.watch_out } : {}),
    setup: run.setup,
    ...(run.record ? { record: run.record } : {}),
    next: run.next,
  };
}

export type DemoRun = ReturnType<typeof shown>;
/** An account as a page describes it: who it is, and the runs it finished between its first day and now. */
export interface DemoAccount {
  id: string;
  who: string;
  history: { request: string; outcome: Report["outcome"] }[];
}
/** One request on one account: what start returns on the account's first day, and after its history. */
export interface DemoVersus {
  id: string;
  label: string;
  account: string;
  request: string;
  first: DemoRun;
  later: DemoRun;
}
export interface DemoRuns {
  runs: DemoRun[];
  first: DemoRun;
  later: DemoRun;
  accounts: DemoAccount[];
  versus: DemoVersus[];
}

const start = (store: Store, account: Account, request: string, now: Date) =>
  startRun(store, account.user, PLAN, { request, project: account.project, client: account.client }, { appUrl: APP_URL, now });

/** When a past run starts and finishes: the first on day one, then one every second day. */
const when = (index: number) => (index === 0 ? { began: at(0, 10), ended: at(0, 40) } : { began: at(index * 2), ended: at(index * 2, 30) });
/** The day after the account's last finished run. */
const today = (account: Account) => account.history.length * 2 + 1;

/**
 * An account twice over: on its first day, with what it said and what it has
 * installed and nothing finished, and after every run of its history.
 */
async function lifeOf(account: Account): Promise<{ dayOne: MemoryStore; seasoned: MemoryStore }> {
  const store = memoryStore();
  for (const memory of account.memories) {
    await remember(store, account.user, PLAN, { ...memory, source: "user" }, { now: at(0), appUrl: APP_URL });
  }
  await syncSetup(store, account.user, PLAN, account.setup, { appUrl: APP_URL, now: at(0) });
  const dayOne = store.fork();

  for (const [index, { request, report }] of account.history.entries()) {
    const { began, ended } = when(index);
    const run = await start(store, account, request, began);
    await finishRun(store, account.user, PLAN, { ...report, run: run.run }, { appUrl: APP_URL, now: ended });
  }
  return { dayOne, seasoned: store };
}

export async function buildDemoRuns(): Promise<DemoRuns> {
  const lives = new Map<string, { account: Account; dayOne: MemoryStore; seasoned: MemoryStore }>();
  for (const account of DEMO_ACCOUNTS) lives.set(account.id, { account, ...(await lifeOf(account)) });

  // The home page's sheets: the developer's first run, then its eleventh and the four sheet requests on one desk.
  const developer = lives.get(DEVELOPER.id)!;
  const first = await start(developer.dayOne.fork(), DEVELOPER, COMPARE_REQUEST, when(0).began);
  const desk = developer.seasoned.fork();
  const later = await start(desk, DEVELOPER, COMPARE_REQUEST, at(today(DEVELOPER)));
  const runs: DemoRun[] = [];
  for (const [index, request] of DEMO_REQUESTS.entries()) runs.push(shown(request, await start(desk, DEVELOPER, request, at(today(DEVELOPER), 60 + index))));

  const versus: DemoVersus[] = [];
  for (const { id, label, account: accountId, request } of VERSUS) {
    const { account, dayOne, seasoned } = lives.get(accountId)!;
    versus.push({
      id,
      label,
      account: accountId,
      request,
      first: shown(request, await start(dayOne.fork(), account, request, when(0).began)),
      later: shown(request, await start(seasoned.fork(), account, request, at(today(account)))),
    });
  }

  return {
    runs,
    first: shown(COMPARE_REQUEST, first),
    later: shown(COMPARE_REQUEST, later),
    accounts: DEMO_ACCOUNTS.map(({ id, who, history }) => ({ id, who, history: history.map(({ request, report }) => ({ request, outcome: report.outcome })) })),
    versus,
  };
}

export const DEMO_RUNS_FILE = "src/data/demo-runs.generated.json";

async function main() {
  const demo = await buildDemoRuns();
  const file = path.join(process.cwd(), DEMO_RUNS_FILE);
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, `${JSON.stringify(demo, null, 2)}\n`, "utf8");
  console.log(`Wrote ${DEMO_RUNS_FILE}`);
  const line = (name: string, run: DemoRun) => {
    const known = Object.entries(run.know).filter(([group]) => group !== "total");
    console.log(
      `  ${name}: ${run.understood.kind}, ${run.understood.size}, ${run.plan.steps.length} steps, knows ${known.map(([group, lines]) => `${(lines as string[]).length} ${group}`).join(", ")}`,
    );
  };
  for (const run of [demo.first, demo.later, ...demo.runs]) line(run.request, run);
  for (const entry of demo.versus) {
    line(`${entry.label}, day one`, entry.first);
    line(`${entry.label}, after ${entry.later.record?.runs ?? 0} runs`, entry.later);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}
