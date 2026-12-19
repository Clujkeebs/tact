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
