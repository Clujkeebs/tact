import { describe, expect, it } from "vitest";
import { intake } from "../src/lib/agent/intake";

const ctx = { memories: [], runs: [], now: new Date("2026-12-16T00:00:00Z"), project: "tact-mcp" } as never;

describe("a long request keeps every ask", () => {
  it("does not shrink a growth request to its money clause", () => {
    const goal = intake(
      "work on all scaling features, referal things, marketing, blogs, ads, ways we can be unique and sucseed. market it to many people in ways throught blogs and toher stuff, work on the funnel and how we can make money and properly scale, as well imrpve all things and lock the tf in",
      ctx,
    ).real_goal.toLowerCase();
    for (const ask of ["scaling", "referal", "blogs", "ads", "funnel", "money"]) expect(goal).toContain(ask);
    expect(goal).not.toMatch(/lock the tf/);
  });

  it("keeps 'use tact on tact' next to the listing ask and drops remarks", () => {
    const goal = intake(
      "i see you have done some work, pleae work harder, use tact on tact and see how it works and how it does not, please list on more mcp registys plus more launch places, we are already on product hunt.",
      ctx,
    ).real_goal.toLowerCase();
    expect(goal).toContain("use tact on tact");
    expect(goal).toContain("mcp registys");
    expect(goal).not.toMatch(/i see you have done|pleae|work harder/);
  });
});

describe("listing requests", () => {
  it("are launch work: no pagination skill and no test-count metric", async () => {
    const { searchSkills } = await import("../src/lib/agent/skills");
    const request = "please list on more mcp registys plus more launch places, we are already on product hunt";
    const ids = searchSkills(request).slice(0, 4).map((entry) => entry.skill.id);
    expect(ids).not.toContain("ui.pagination");
    expect(ids).toContain("growth.product-hunt");
    const memories = [{ id: "k", kind: "fact", text: "Key number: passing tests = 1364", scope: "tact-mcp", source: "run", created_at: "" }] as never;
    const contract = intake(request, { ...(ctx as object), memories } as never);
    expect(contract.success_metric).not.toMatch(/passing tests/);
  });

  it("still uses the saved test number for code work", () => {
    const memories = [{ id: "k", kind: "fact", text: "Key number: passing tests = 1364", scope: "tact-mcp", source: "run", created_at: "" }] as never;
    expect(intake("fix the login bug", { ...(ctx as object), memories } as never).success_metric).toMatch(/passing tests/);
  });
});

describe("swarm requests", () => {
  it("'open a swarm' does not pull in the open-redirect security skill", async () => {
    const { searchSkills } = await import("../src/lib/agent/skills");
    const ids = searchSkills("open a swarm of sub agents and build my roblox game").slice(0, 3).map((entry) => entry.skill.id);
    expect(ids).not.toContain("sec.open-redirect");
  });

  it("drops 'cook up' and a closing 'use tact' whole, leaving the ask", () => {
    const goal = intake("ADD MORE CLIE THINGS AND COOK UP USE TACT", ctx).real_goal;
    expect(goal).toMatch(/^Add more cli/i);
    expect(goal).not.toMatch(/\bup\b|use tact/i);
  });
});

describe("limits stay attached to external actions", () => {
  it("keeps explicit release limits on the new three-direction plan", () => {
    const request = "Show three distinct design options for the homepage. Do not publish or spend on ads until I approve.";
    const contract = intake(request, ctx);
    expect(contract.design_task).toBe("proposals");
    expect(contract.modes).toContain("plan_only");
    expect(contract.constraints).toContain("Do not publish or spend on ads until I approve.");
    expect(contract.constraints).toContain("No implementation until the user chooses a direction.");
  });

  it("never normalizes a prohibited ad action into a job", () => {
    const request = "Please review the funnel data and summarize the bottleneck for the owner using the figures from the existing reports. Do not activate Google Ads or publish the draft ads until I approve.";
    const contract = intake(request, ctx);
    expect(contract.real_goal).toBe(request);
    expect(contract.constraints).toContain("Do not activate Google Ads or publish the draft ads until I approve.");
    expect(contract.jobs).toBeUndefined();
    expect(contract.assumptions.join(" ")).not.toContain("approval: send");
  });

  it("keeps exact prohibitions in a numbered list", () => {
    const request = "1. Review recent results\n2. Do not send the pitch or buy ads\n3. Write draft wording";
    const contract = intake(request, ctx);
    expect(contract.real_goal).toBe(request);
    expect(contract.constraints).toContain("Do not send the pitch or buy ads");
    expect(contract.jobs).toBeUndefined();
  });

  it("does not turn bare Continue into a completed unrelated deployment", () => {
    const now = new Date("2026-12-16T00:00:00Z");
    const finished = { goal: "Verify Google Analytics production rollout", kind: "ops", scope: "tact", started_at: "2026-12-15T20:00:00Z", finished_at: "2026-12-15T21:00:00Z", outcome: "done" };
    const context = { project: "tact", memories: [], runs: [finished], now };
    expect(intake("Continue", context).continues).toBeUndefined();
    const open = { ...finished, goal: "Fix intake", finished_at: "2026-12-15T19:00:00Z", outcome: "partial" };
    expect(intake("Continue", { ...context, runs: [finished, open] }).continues?.goal).toBe("Fix intake");
  });
});
