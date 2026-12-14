import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import demo from "@/data/demo-runs.generated.json";
import { buildDemoRuns, COMPARE_REQUEST, DEMO_REQUESTS, DEMO_RUNS_FILE } from "../scripts/demo-runs";

/**
 * The home page says its run sheet is "real output of the start call for a
 * sample account". These checks make that a contract: the committed file must
 * equal a fresh run of the same account through the real start, finish, setup
 * and remember code, and it must still show what the page points at.
 */

const fresh = await buildDemoRuns();
/** What a fresh build looks like once written to disk and read back. */
const asWritten = JSON.parse(JSON.stringify(fresh)) as typeof demo;

describe("the committed demo runs are generated", () => {
  it("is exactly what the agent code returns for the sample account", () => {
    expect(demo).toEqual(asWritten);
  });

  it("is written the way the script writes it", () => {
    const file = readFileSync(join(process.cwd(), DEMO_RUNS_FILE), "utf8");
    expect(file).toBe(`${JSON.stringify(fresh, null, 2)}\n`);
  });

  it("is the same on every build", async () => {
    expect(await buildDemoRuns()).toEqual(fresh);
  });

  it("carries nothing random and no dashes the site's copy rules forbid", () => {
    const text = JSON.stringify(demo);
    expect(text).not.toMatch(/"run(?:_id)?":/);
    expect(text).not.toMatch(/[\u2013\u2014]/);
  });
});

describe("the run sheet's four requests", () => {
  it("has one ready run per request, in the order the switcher shows them", () => {
    expect(demo.runs.map((run) => run.request)).toEqual([...DEMO_REQUESTS]);
    for (const run of demo.runs) expect(run.status).toBe("ready");
  });

  it("reads each request as a different kind of work", () => {
    expect(demo.runs.map((run) => run.understood.kind)).toEqual(["bugfix", "improve", "feature", "ops"]);
  });

  it("returns the account's rules, its permission and the trap on every one", () => {
    for (const run of demo.runs) {
      expect(run.know.rules).toHaveLength(3);
      expect(run.know.permissions).toHaveLength(1);
      expect(run.know.traps).toHaveLength(1);
      expect(run.know.traps[0]).toMatch(/\(seen 2 times\)$/);
    }
  });

  it("routes each one to something the account has installed, and says what is missing", () => {
    const [bug, page, checkout, deploy] = demo.runs;
    expect(bug.use.your_skills[0].name).toBe("systematic-debugging");
    expect(bug.use.yours.map((tool) => tool.name)).toEqual(["Sentry", "Supabase"]);
    expect(page.use.your_skills[0].name).toBe("frontend-design");
    expect(page.use.tact).toEqual(["audit_page", "verify_fix"]);
    expect(checkout.use.your_skills[0].name).toBe("stripe-best-practices");
    expect(checkout.use.missing.map((gap) => gap.label)).toEqual(["Payments"]);
    expect(deploy.use.yours.map((tool) => tool.name)).toEqual(["Vercel"]);
    expect(deploy.watch_out).toMatch(/left partial/);
  });

  it("gives every plan step a check, and every run a finish line", () => {
    for (const run of demo.runs) {
      expect(run.plan.steps.length).toBeGreaterThanOrEqual(3);
      for (const step of run.plan.steps) {
        expect(step.do.length).toBeGreaterThan(10);
        expect(step.check.length).toBeGreaterThan(10);
      }
      expect(run.done_when.length).toBeGreaterThanOrEqual(3);
    }
  });
});

describe("the first run and the eleventh", () => {
  it("starts the same request twice", () => {
    expect(demo.first.request).toBe(COMPARE_REQUEST);
    expect(demo.later.request).toBe(COMPARE_REQUEST);
    expect(demo.later.plan).toEqual(demo.first.plan);
    expect(demo.later.know.rules).toEqual(demo.first.know.rules);
  });

  it("knows no trap, no stated preference and no record on the first run", () => {
    expect(demo.first.know).not.toHaveProperty("traps");
    expect(demo.first.know).not.toHaveProperty("preferences");
    expect(demo.first).not.toHaveProperty("record");
    expect(demo.first.use.yours.map((tool) => tool.name)).toEqual(["Sentry"]);
  });

  it("has learned all three by the eleventh", () => {
    expect(demo.later.record).toEqual({ runs: 10, done: 8, partial: 1, failed: 1 });
    expect(demo.later.know.traps).toHaveLength(1);
    expect(demo.later.know.preferences).toEqual(["Show me the failing test before you change the code."]);
    expect(demo.later.use.your_skills[0].why).toMatch(/used on 4 verified runs of this kind/);
    expect(demo.later.use.yours.map((tool) => tool.name)).toEqual(["Sentry", "Supabase"]);
    expect(demo.later.use.yours[1].why).toMatch(/used on 2 verified runs of this kind/);
  });
});
