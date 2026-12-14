/**
 * The runs the home page shows are real output, not copy.
 *
 * This script builds a sample account in memory and drives it through the same
 * functions the MCP server calls (`remember`, `setup`, `start`, `finish`):
 *
 *   1. the account states five things about how it works and syncs a Claude
 *      Code setup with nine servers and twelve skills;
 *   2. `first`: start for "fix the signup bug", the account's first run;
 *   3. ten runs are finished, that one included, with what an agent reports:
 *      the outcome, the evidence, a problem met twice, one correction from
 *      the user, and the installed tools it used;
 *   4. `later`: start for "fix the signup bug" again, the eleventh run;
 *   5. `runs`: start for the four requests in the home page's run sheet.
 *
 * The result is written to src/data/demo-runs.generated.json with the fields
 * a page shows. Run ids and tokens are random, so they are left out; the clock
 * is fixed, so an unchanged account produces an unchanged file.
 * `tests/demo-runs.test.ts` runs the same builder and fails on any drift.
 *
 * Run `npm run demo:runs` after changing the agent code or the account below.
 */

import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { syncSetup, type SetupInput } from "../src/lib/agent/inventory";
import { remember, type RememberInput } from "../src/lib/agent/memory";
import { finishRun, startRun, type FinishInput } from "../src/lib/agent/run";
import type { Store } from "../src/lib/store/types";
import type { Plan } from "../src/lib/types";

const USER = "sample-account";
const PLAN: Plan = "free";
const PROJECT = "ledger";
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

/**
 * Ten runs over three weeks, oldest first, each with the report its agent
 * sends to finish. The first one is the run `first` opens.
 */
const HISTORY: { request: string; report: Report }[] = [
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

/** The agent layer keeps everything in the key/value cache, so that is all this store has. */
function memoryStore(): Store {
  const rows = new Map<string, unknown>();
  const cache: Pick<Store, "cacheGet" | "cacheSet"> = {
    async cacheGet(key) {
      return rows.has(key) ? { output: structuredClone(rows.get(key)), hits: 0, created_at: at(0).toISOString() } : null;
    },
    async cacheSet({ key, output }) {
      rows.set(key, structuredClone(output));
    },
  };
  return cache as Store;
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
export interface DemoRuns {
  runs: DemoRun[];
  first: DemoRun;
  later: DemoRun;
}

export async function buildDemoRuns(): Promise<DemoRuns> {
  const store = memoryStore();
  const start = (request: string, now: Date) =>
    startRun(store, USER, PLAN, { request, project: PROJECT, client: CLIENT }, { appUrl: APP_URL, now });

  for (const memory of MEMORIES) {
    await remember(store, USER, PLAN, { ...memory, source: "user" }, { now: at(0), appUrl: APP_URL });
  }
  await syncSetup(store, USER, PLAN, SETUP, { appUrl: APP_URL, now: at(0) });

  const [opening, ...rest] = HISTORY;
  const first = await start(opening.request, at(0, 10));
  await finishRun(store, USER, PLAN, { ...opening.report, run: first.run }, { appUrl: APP_URL, now: at(0, 40) });
  for (const [index, { request, report }] of rest.entries()) {
    const day = (index + 1) * 2;
    const run = await start(request, at(day));
    await finishRun(store, USER, PLAN, { ...report, run: run.run }, { appUrl: APP_URL, now: at(day, 30) });
  }

  const today = HISTORY.length * 2 + 1;
  const later = await start(COMPARE_REQUEST, at(today));
  const runs: DemoRun[] = [];
  for (const [index, request] of DEMO_REQUESTS.entries()) runs.push(shown(request, await start(request, at(today, 60 + index))));

  return { runs, first: shown(opening.request, first), later: shown(COMPARE_REQUEST, later) };
}

export const DEMO_RUNS_FILE = "src/data/demo-runs.generated.json";

async function main() {
  const demo = await buildDemoRuns();
  const file = path.join(process.cwd(), DEMO_RUNS_FILE);
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, `${JSON.stringify(demo, null, 2)}\n`, "utf8");
  console.log(`Wrote ${DEMO_RUNS_FILE}`);
  for (const run of [demo.first, demo.later, ...demo.runs]) {
    const known = Object.entries(run.know).filter(([group]) => group !== "total");
    console.log(
      `  ${run.request}: ${run.understood.kind}, ${run.understood.size}, ${run.plan.steps.length} steps, knows ${known.map(([group, lines]) => `${(lines as string[]).length} ${group}`).join(", ")}`,
    );
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}
