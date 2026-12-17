import { describe, expect, it } from "vitest";
import { classifyGoal } from "../src/lib/agent/mission";
import { frustrationIn } from "../src/lib/agent/intake";

describe("an apology is not a bug report or frustration", () => {
  it.each([
    "mb i asked the chat the wrong questions. just keep cooking on tact",
    "my bad, wrong chat. keep cooking",
    "sorry i asked the wrong thing. keep going on tact",
  ])("%s", (request) => {
    expect(classifyGoal(request)).toBe("general");
    expect(frustrationIn(request)).toBeUndefined();
  });

  it("real frustration still counts", () => {
    expect(frustrationIn("i asked you to fix the login twice")).toBe('"i asked"');
    expect(classifyGoal("i asked you to fix the login twice")).toBe("bugfix");
  });
});

describe("'make it so X can ...' asks for a capability", () => {
  it.each(["make it so tact mcp can design cli things", "make it so the mcp can send emails", "make it so i can wiork with freeubuff to"])("%s is a feature", (request) => {
    expect(classifyGoal(request)).toBe("feature");
  });

  it("still a page job when a page is named", () => {
    expect(classifyGoal("make it so the landing page can collect emails")).not.toBe("feature");
  });
});
