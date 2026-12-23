import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { classifyGoal } from "../src/lib/agent/mission";
import { startRun, StartInput } from "../src/lib/agent/run";
import { LocalStore } from "../src/lib/store/local";

const start = async (request: string, project = "shop") =>
  startRun(new LocalStore(mkdtempSync(path.join(tmpdir(), "tact-speed-"))), "u", "pro", StartInput.parse({ request, project }), {} as never);

describe("a request to make something faster", () => {
  for (const request of ["My website is slow", "The page is slow, speed it up", "The checkout is slow, make it faster", "Speed up the API", "Make the build faster", "the dashboard takes forever to load", "our site feels really sluggish"])
    for (const project of ["shop", "global"])
      it(`is measured before and after, never a new page: ${request} (${project})`, async () => {
        const run = await start(request, project);
        expect(run.contract.modes).toContain("optimize");
        expect(run.contract.success_metric).toMatch(/time|seconds/);
        expect(JSON.stringify(run.plan)).toMatch(/baseline/i);
        expect(JSON.stringify(run.plan)).not.toContain("design_page");
        expect(run.use.tact.map((tool) => (typeof tool === "string" ? tool : JSON.stringify(tool))).join(" ")).not.toMatch(/design_page|audit_page/);
        expect(run.optimized_prompt).toMatch(/Measure how long it takes now\. .*Measure again the same way/);
      });

  for (const request of ["Sales are slow this month, help me", "Speed up this video clip", "Make the hero animation faster", "The intro of my talk is too slow", "Why is my website slow?", "Add a faster checkout option for returning buyers", "Build a landing page for my speed reading app", "Make me a faster runner"])
    it(`leaves alone what is not about load or run time: ${request}`, async () => {
      expect((await start(request)).contract.modes).not.toContain("optimize");
    });
});

describe("promote", () => {
  it("is a deploy when it moves code to an environment, and marketing otherwise", () => {
    for (const goal of ["Promote this branch to production", "Promote the staging build to prod", "promote v2 to staging"]) expect(classifyGoal(goal), goal).toBe("ops");
    for (const goal of ["Promote my bakery on Instagram", "Promote our production company", "promote it"]) expect(classifyGoal(goal), goal).toBe("marketing");
  });
});

describe("optimized_prompt", () => {
  it("closes the request with a full stop, and leaves a path or a finished sentence as typed", async () => {
    expect((await start("Fix the login redirect")).optimized_prompt).toMatch(/^Fix the login redirect\. Reproduce the failure/);
    expect((await start("Fix the login redirect!")).optimized_prompt).toMatch(/^Fix the login redirect! Reproduce/);
    expect((await start("Fix the crash in src/app/login.ts")).optimized_prompt).toContain("src/app/login.ts Reproduce");
  });
});
