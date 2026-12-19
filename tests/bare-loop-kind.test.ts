import { describe, expect, it } from "vitest";
import { intake } from "../src/lib/agent/intake";

const now = new Date("2026-12-18T11:00:00Z");
const runs = (kind: string) => [{ goal: "Mega prompt for wingman", kind, scope: "tact-mcp", started_at: now.toISOString() }];

describe("a bare go-word keeps the project moving, whatever the last job was", () => {
  it.each(["copy", "brand", "redesign", "general"])("a last %s job does not make 'keep cooking on tact' a %s job", (kind) => {
    const contract = intake("keep cooking on tact", { project: "tact-mcp", memories: [], runs: runs(kind) as never, now });
    expect(contract.modes).toContain("loop");
    expect(contract.kind).toBe("general");
  });

  it("an explicit kind still wins", () => {
    const contract = intake("keep cooking on tact", { project: "tact-mcp", kind: "bugfix", memories: [], runs: runs("copy") as never, now });
    expect(contract.kind).toBe("bugfix");
  });

  it.each(["copy", "brand", "redesign", "general"])("a last %s job is not quoted in the loop's goal", (kind) => {
    const contract = intake("keep cooking on tact", { project: "tact-mcp", memories: [], runs: runs(kind) as never, now });
    expect(contract.real_goal ?? (contract as never as { realGoal: string }).realGoal).not.toMatch(/Mega prompt/);
  });

  it("a last build job is still named as context", () => {
    const contract = intake("keep cooking on tact", { project: "tact-mcp", memories: [], runs: runs("build") as never, now });
    expect(JSON.stringify(contract)).toMatch(/Mega prompt/);
  });
});

describe("a one-word reply is never the loop's 'last job'", () => {
  it.each(["puhs", "yse", "push", "yes"])("last run '%s' is skipped when 'keep cooking' looks for context", (goal) => {
    const earlier = [
      { goal, kind: "general", scope: "tact-mcp", started_at: now.toISOString() },
      { goal: "Fix the signup redirect", kind: "bugfix", scope: "tact-mcp", started_at: now.toISOString() },
    ];
    const contract = intake("keep cooking on tact", { project: "tact-mcp", memories: [], runs: earlier as never, now });
    expect(contract.continues?.goal).toBe("Fix the signup redirect");
  });
});

describe("the loop's goal never quotes the last job", () => {
  it.each(["improve", "bugfix", "feature", "build"])("a last %s job stays in continues, not in the goal", (kind) => {
    const contract = intake("keep cooking on tact", { project: "tact-mcp", memories: [], runs: runs(kind) as never, now });
    expect(contract.real_goal ?? (contract as never as { realGoal: string }).realGoal).not.toMatch(/Mega prompt/);
    expect(contract.continues?.goal).toBe("Mega prompt for wingman");
  });
});
