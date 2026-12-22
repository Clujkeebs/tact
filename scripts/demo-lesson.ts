/**
 * The lesson at the top of the home page is real output, not copy.
 *
 * This script opens an empty account on a LocalStore in a temporary folder and
 * drives it through the two functions the MCP server calls:
 *
 *   1. start, for a webhook that charges a card, from Claude Code;
 *   2. finish, with the report an agent sends: the webhook charged twice, why,
 *      and what fixed it;
 *   3. start again eight days later, for a different webhook, from Cursor.
 *
 * What the agent is asked and what it reports are examples written below.
 * Everything Tact says back is what those functions returned.
 *
 * Two more starts show the lesson is the cause and that it is kept to the work
 * it fits: `without` is the third step on an account that never finished the
 * first, and `unrelated` is a small text fix on the account that did.
 *
 * Run tokens and ids are random, so they are left out; the clock is fixed, so
 * unchanged code writes an unchanged file. `tests/demo-lesson.test.ts` runs the
 * same builder and fails on any drift.
 *
 * Run `npx tsx scripts/demo-lesson.ts` after changing the agent code.
 */

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { finishRun, startRun, type FinishInput } from "../src/lib/agent/run";
import { LocalStore } from "../src/lib/store/local";

const APP_URL = "https://www.tactmcp.com";
const USER = "sample";
const PROJECT = "shop";
const DAY_MS = 24 * 60 * 60 * 1000;
const DAY_ONE = Date.parse("2026-12-01T09:00:00.000Z");
const DAYS_BETWEEN = 8;
const at = (day: number, minutes = 0) => new Date(DAY_ONE + day * DAY_MS + minutes * 60_000);
const options = (now: Date) => ({ appUrl: APP_URL, now });

const FIRST = { client: "claude-code", request: "add a Stripe webhook that charges the card when an order ships" };
const SECOND = { client: "cursor", request: "add a webhook that renews subscriptions" };
const UNRELATED = { client: "cursor", request: "fix the typo in the footer" };

/** What the agent sends to finish: the problem it met, its cause and its fix. */
const REPORT = {
  outcome: "done",
  summary: "The webhook charges once per order. An event sent twice is ignored.",
  evidence: { tests: "passed", proof: "npx vitest run webhook: 6 passed, 0 failed" },
  problems: [
    {
      what: "Stripe sent the webhook twice and the card was charged twice",
      cause: "the handler charged before it checked for a repeat",
      fix: "save the event id first and skip any id already saved",
    },
  ],
} satisfies Omit<FinishInput, "run">;

async function onStore<T>(work: (store: LocalStore) => Promise<T>): Promise<T> {
  const dir = mkdtempSync(path.join(tmpdir(), "tact-lesson-"));
  try {
    return await work(new LocalStore(dir));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const start = (store: LocalStore, task: { client: string; request: string }, now: Date) =>
  startRun(store, USER, "free", { ...task, project: PROJECT }, options(now));

const shown = (task: { client: string; request: string }, run: Awaited<ReturnType<typeof startRun>>) => ({
  ...task,
  know: run.know,
  ...(run.record ? { record: run.record } : {}),
});

export async function buildDemoLesson() {
  const lived = await onStore(async (store) => {
    const first = await start(store, FIRST, at(0));
    const finished = await finishRun(store, USER, "free", { ...REPORT, run: first.run }, options(at(0, 40)));
    if (!finished.recorded) throw new Error("finish did not record the sample run");
    return {
      first: shown(FIRST, first),
      finish: { recorded: finished.recorded, learned: finished.learned.map(({ type, text }) => ({ type, text })) },
      second: shown(SECOND, await start(store, SECOND, at(DAYS_BETWEEN))),
      unrelated: shown(UNRELATED, await start(store, UNRELATED, at(DAYS_BETWEEN, 60))),
    };
  });
  const without = await onStore(async (store) => shown(SECOND, await start(store, SECOND, at(DAYS_BETWEEN))));

  const lesson = lived.finish.learned.find((item) => item.type === "lesson")?.text;
  if (!lesson || !lived.second.know.lessons?.includes(lesson)) {
    throw new Error("The next start no longer returns the lesson finish kept, so the home page has nothing true to show.");
  }
  // The same trip through JSON the saved file takes, so the two compare equal.
  return JSON.parse(JSON.stringify({ days: DAYS_BETWEEN, report: REPORT, ...lived, without })) as {
    days: number;
    report: typeof REPORT;
    without: ReturnType<typeof shown>;
  } & typeof lived;
}

export type DemoLesson = Awaited<ReturnType<typeof buildDemoLesson>>;

export const DEMO_LESSON_FILE = "src/data/demo-lesson.generated.json";

async function main() {
  const demo = await buildDemoLesson();
  const file = path.join(process.cwd(), DEMO_LESSON_FILE);
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, `${JSON.stringify(demo, null, 2)}\n`, "utf8");
  console.log(`Wrote ${DEMO_LESSON_FILE}`);
  console.log(`  kept: ${demo.finish.learned.map((item) => item.text).join(" / ")}`);
  console.log(`  returned ${demo.days} days later: ${demo.second.know.lessons?.join(" / ")}`);
  console.log(`  lessons without the first run: ${demo.without.know.lessons?.length ?? 0}, on the unrelated task: ${demo.unrelated.know.lessons?.length ?? 0}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}
