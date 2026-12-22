import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { intake } from "../src/lib/agent/intake";
import { remember } from "../src/lib/agent/memory";
import { startRun } from "../src/lib/agent/run";
import { INSTRUCTIONS } from "../src/lib/mcp/server";
import { LocalStore } from "../src/lib/store/local";

/** In 54 benchmark chats on December 22, 24 made an extra tool search for something start had already answered. */
const options = { appUrl: "https://www.tactmcp.com" };
const goal = (request: string) => intake(request, { project: "shop", memories: [], runs: [], now: new Date("2026-12-22T12:00:00Z") }).real_goal;

describe("start is enough to begin", () => {
  it("does not send a new chat to load what start returns", () => {
    const text = INSTRUCTIONS;
    expect(text).not.toMatch(/in a new session[^.]*call load_checkpoint/i);
    expect(text).toMatch(/only after a compaction load_checkpoint, then open_asks/i);
    // 22 of 54 benchmark chats loaded open_asks before start, because the every-task rules named it.
    expect(text.match(/open_asks/g)).toHaveLength(1);
    expect(text).toContain("start and finish are all a task needs");
  });

  it("says that what it left out does not fit, so nobody goes looking", async () => {
    const store = new LocalStore(await mkdtemp(join(tmpdir(), "tact-lean-")));
    await remember(store, "u", "pro", { kind: "rule", text: "Every customer email ends with the support line", scope: "shop" });
    const few = (await startRun(store, "u", "pro", { request: "Add a function that sorts orders", project: "shop" }, options)) as unknown as { know: { left_out?: string }; memory_review?: { next: string } };
    expect(few.know.left_out).toBeUndefined();
    expect(few.memory_review?.next ?? "").not.toContain("recall");
    for (const text of ["The office plants are watered on Mondays", "The accountant is called Ines", "The landlord wants rent by the fifth", "The van is parked behind the shop", "The kettle is on the second shelf"]) await remember(store, "u", "pro", { kind: "fact", text, scope: "shop" });
    const many = (await startRun(store, "u", "pro", { request: "Add a function that sorts orders", project: "shop" }, options)) as unknown as typeof few;
    expect(many.know.left_out).toMatch(/other work/);
  });
});

describe("names in code keep their capitals in the goal", () => {
  it.each([
    ["Add deleteCustomer(store, id) to src/customers.js. listCustomers must not show them any more.", ["deleteCustomer(store, id)", "listCustomers"]],
    ["Fix the OAuth callback in LoginForm.tsx", ["OAuth", "LoginForm.tsx"]],
    ["Can you please add getUserById to UserStore.ts", ["getUserById", "UserStore.ts"]],
    ["Customers should be able to change their name. Add renameCustomer(store, id, name).", ["Add renameCustomer(store, id, name)"]],
    ["Set STRIPE_SECRET_KEY on Railway", ["STRIPE_SECRET_KEY", "Railway"]],
  ])("%s", (request, names) => { for (const name of names) expect(goal(request)).toContain(name); });

  it("leaves a word alone that was written both ways", () => expect(goal("Check Google Ads and fix the draft ads page")).toMatch(/Google (?:Ads|ads).*draft ads/));

  it("does not shout back", () => expect(goal("FIX THE LOGIN BUTTON NOW")).toMatch(/^Fix the login button/));
});
