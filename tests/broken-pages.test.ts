import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { classifyGoal } from "../src/lib/agent/mission";
import { startRun } from "../src/lib/agent/run";
import { LocalStore } from "../src/lib/store/local";

/** Found on the live site on December 22: naming a page or a button turned a plain bug into design work. */
const BROKEN = [
  "Fix the export button on the report page, it saves an empty file",
  "the login page throws a 500 when the password is wrong",
  "the checkout page is stuck on loading",
  "Clicking save on the settings page does nothing",
  "The images on the landing page don't load",
  "the contact form isn't sending emails",
  "Nothing happens when I press the buy button",
  "the signup page returns a 404",
  "the menu won't open on my phone",
  "the pricing page shows a blank screen",
];
const NOT_BROKEN: [string, string][] = [
  ["Fix the spacing on the pricing page", "improve"],
  ["the homepage looks bad, fix it", "improve"],
  ["make the landing page better", "improve"],
  ["Add a dark mode toggle to the settings page", "feature"],
  ["Add a retry when the page returns a 500", "feature"],
  ["Build a landing page for my bakery", "build"],
  ["Build a 404 page", "feature"],
  ["Write a cold email to a dentist", "general"],
  ["Do not open a pull request, just tell me what a webhook is", "general"],
];

describe("a broken page is a bug, not a design job", () => {
  it.each(BROKEN)("%s", (request) => expect(classifyGoal(request)).toBe("bugfix"));
  it.each(NOT_BROKEN)("%s stays %s", async (request, kind) => {
    const store = new LocalStore(await mkdtemp(join(tmpdir(), "tact-broken-")));
    const run = (await startRun(store, "u", "pro", { request, project: "demo" }, { appUrl: "https://www.tactmcp.com" })) as { understood: { kind: string } };
    expect(run.understood.kind).toBe(kind);
  });

  it("asks for the failing case to pass, not for an audit grade", async () => {
    const store = new LocalStore(await mkdtemp(join(tmpdir(), "tact-broken-")));
    for (const request of BROKEN) {
      const run = (await startRun(store, "u", "pro", { request, project: "demo" }, { appUrl: "https://www.tactmcp.com" })) as {
        understood: { kind: string }; contract: { success_metric?: string }; use: { tact: string[] };
      };
      expect(run.understood.kind, request).toBe("bugfix");
      expect(run.contract.success_metric ?? "", request).not.toMatch(/audit|grade/);
      expect(run.use.tact, request).not.toEqual(expect.arrayContaining(["audit_page"]));
      expect(run.use.tact, request).not.toEqual(expect.arrayContaining(["design_page"]));
    }
  });
});
