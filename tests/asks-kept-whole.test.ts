import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { startRun, StartInput } from "../src/lib/agent/run";
import { LocalStore } from "../src/lib/store/local";

async function read(request: string) {
  const dir = mkdtempSync(path.join(tmpdir(), "tact-asks-"));
  try {
    const run = (await startRun(new LocalStore(dir), "u", "pro", StartInput.parse({ request, project: "shop" }), {} as never)) as { contract: { real_goal: string; jobs?: string[] } };
    return { goal: run.contract.real_goal, jobs: run.contract.jobs ?? [] };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

describe("each ask of a message keeps the words that say what to do", () => {
  it.each([
    ["Fix the start tool so it names the design grade as the measure only when a page is being built, redesigned or graded. Write the failing tests first.", "Fix the start tool so it names the design grade as the measure only when a page is being built, redesigned or graded"],
    ["fix the bug where users (mostly on android, but also some on old iphones) cant upload photos, then ship it", "Fix the bug where users (mostly on android, but also some on old iphones) cant upload photos"],
    ["Update the parser so that it skips every line that is empty, commented out or longer than two thousand characters. Run the tests. Add a note to the docs.", "Update the parser so that it skips every line that is empty, commented out or longer than two thousand characters"],
  ])("%s", async (request, first) => {
    const { goal, jobs } = await read(request);
    expect(jobs[0]).toBe(first);
    expect(goal.toLowerCase()).toContain(first.toLowerCase());
  });
});

describe("an order that names failing tests is not a complaint", () => {
  it.each([
    "Fix how start shortens a request into its goal and jobs, so the goal never loses the part that says what to do. Failing tests first, then check it live.",
    "Fix how the cart adds up a request with several coupons and gift cards, so that the total never loses the tax line. Failing test first, then ship it.",
  ])("%s", async (request) => {
    const { jobs } = await read(request);
    expect(jobs.join("\n")).not.toMatch(/Fix: failing/i);
    expect(jobs).toContainEqual(expect.stringMatching(/^Write the failing tests? first$/));
  });
  it("still reads a real complaint about failing tests", async () => {
    const { jobs } = await read("The failing tests are back again on the main branch and nobody can merge anything because of them. Also add dark mode to the settings page.");
    expect(jobs.join("\n")).toMatch(/failing tests are back/i);
  });
});
