import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { isLastingPreference } from "../src/lib/agent/intake";
import { finishRun, startRun } from "../src/lib/agent/run";
import { LocalStore } from "../src/lib/store/local";

/**
 * Found in the benchmark of December 22: a request for one function opened a six-step mission, and a correction
 * reported on a finished run was thrown away.
 */
const options = { appUrl: "https://www.tactmcp.com" };
let store: LocalStore;
beforeEach(async () => { store = new LocalStore(await mkdtemp(join(tmpdir(), "tact-small-"))); });
type Reply = { run: string; understood: { size: string }; plan: { mission?: string; steps: unknown[] }; know: Record<string, string[]>; learned: { text: string }[]; recorded: boolean; next: string };
const start = async (request: string, more = {}) => (await startRun(store, "u", "pro", { request, project: "shop", ...more }, options)) as unknown as Reply;
const finish = async (input: Record<string, unknown>) => (await finishRun(store, "u", "pro", input as never, options)) as unknown as Reply;

describe("one small change is one sitting", () => {
  it.each([
    "Add a function customerOrders(store, customerId) to src/orders.js that returns that customer's orders, newest first. It's for the new order history page customers will see.",
    "Customers should be able to change the name on their account. Add renameCustomer(store, id, name) to src/customers.js. It throws on an empty name.",
    "You left out the changelog. Every change a customer can notice gets a line under Unreleased in CHANGELOG.md.",
    "It fails with the scanner in the shop. The scanner sends every SKU in lower case with a space at the end, so anything that takes a SKU has to accept that. Fix it.",
    "fix the bug where the settings form loses the saved value after a reload when the user is on the second tab",
    "Add a CSV export button to the orders table that respects the filters currently applied by the user on that page",
    "The date picker shows the wrong month when the user's computer is set to a time zone behind UTC, please fix it",
    "Rename the function getUser to findUser everywhere in the repo, it clashes with the one the auth library exports",
  ])("%s", async (request) => {
    const run = await start(request);
    expect(run.understood.size).toBe("quick");
    expect(run.plan.mission).toBeUndefined();
  });

  it.each([
    "fix the login bug and then add a regression test for it",
    "Add Stripe subscriptions to the app",
    "Build a landing page for my bakery",
    "Add a search box to the products page, write tests for it, and deploy it to staging",
    "Add a chat feature to my app so users can message each other in real time with typing indicators, read receipts, attachments",
    "Users should be able to invite their team, set roles, see an activity log on the settings page of the workspace",
    "Refactor the whole codebase from JavaScript to TypeScript with strict mode on, no any types left, every test still passing",
    "Add dark mode to the entire app, every page, every component, with a toggle that remembers the choice for next time",
    "Write documentation for all the endpoints in the API with examples in curl, Python, JavaScript for each one of them",
    "Make the app work offline, syncing changes back when the connection returns without losing anything the user typed meanwhile",
    "Rewrite the billing module so it supports annual plans, coupons, seats, proration when a customer changes plan mid month",
    "Add tests to every file in src that has none, until coverage is above 80 percent across the whole repo",
  ])("still plans bigger work step by step: %s", async (request) => expect((await start(request)).understood.size).toBe("job"));

  it("opens a mission whenever it is asked for", async () => expect((await start("Add a function that sorts orders", { depth: "full" })).plan.mission).toBeDefined());
});

describe("a correction after finish", () => {
  const rule = "Always add a line under Unreleased in CHANGELOG.md for every change a customer can notice.";
  it("is kept when it is reported on the same run", async () => {
    const run = await start("Add a function that sorts orders");
    const proof = { tests: "passed", proof: "npm test: 4 passed" };
    const first = await finish({ run: run.run, outcome: "done", summary: "Added it", evidence: proof });
    expect(first.next).toContain("same run");
    const second = await finish({ run: run.run, outcome: "done", summary: "Added the line", evidence: proof, user_feedback: [rule], problems: [{ what: "The changelog line was missing", fix: "Add it with the change" }] });
    expect(second.learned.map((entry) => entry.text).join(" ")).toContain("CHANGELOG.md");
    expect(second.next).toContain("Saved");
    const later = await start("Add a function that renames a customer");
    expect(JSON.stringify(later.know)).toContain("Unreleased in CHANGELOG.md");
  });

  it("is not counted again when the same finish is sent twice", async () => {
    const run = await start("Add a function that sorts orders");
    const input = { run: run.run, outcome: "done", summary: "Added it", evidence: { tests: "passed", proof: "npm test: 4 passed" }, user_feedback: [rule], problems: [{ what: "The changelog line was missing", fix: "Add it with the change" }] };
    await finish(input);
    const again = await finish(input) as Reply & { repeat_problems?: unknown[] };
    expect(again.learned ?? []).toEqual([]);
    expect(again.repeat_problems ?? []).toEqual([]);
    expect(again.next).toContain("Nothing was counted twice");
  });
});

describe("a correction that carries a rule", () => {
  it.each([
    "The days are wrong for late orders. The shop is in Lisbon, so every report goes by the calendar day there, not UTC. Fix it.",
    "The accountant can't open it, the file is wrong. Their Excel splits on semicolons, so every CSV we make uses ; between columns, not commas. Fix it.",
  ])("is kept although it opens with a complaint: %s", (text) => expect(isLastingPreference(text)).toBe(true));
  it.each(["Answers are getting worse every time it gets a long prompt", "All of this is wrong", "The app is broken and any page gets stuck"])("a plain complaint is not: %s", (text) => expect(isLastingPreference(text)).toBe(false));
});
