import { describe, expect, it } from "vitest";
import { intake } from "@/lib/agent/intake";

const goal = (request: string) => intake(request, { memories: [], profile: null, project: "global", runs: [], skills: [], now: new Date() } as never).real_goal;

describe('"whatever" stays when it says what to act on', () => {
  it.each([
    ["Run the install commands and fix whatever fails", /fix whatever fails/i],
    ["bump react to 19 and fix whatever breaks", /fix whatever breaks/i],
    ["speed up the checkout page, use whatever library you like", /whatever library/i],
    ["refresh the token or whatever is best", /or whatever is best/i],
  ])("%s", (request, kept) => {
    expect(goal(request)).toMatch(kept);
  });

  it.each(["tweak the gravity or whatever to make the jump feel snappier", "fix the footer links or whatever", "whatever, fix the footer links"])("drops it as filler: %s", (request) => {
    expect(goal(request)).not.toMatch(/whatever/i);
  });
});
