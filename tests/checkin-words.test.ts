import { describe, expect, it } from "vitest";
import { isCheckIn } from "../src/lib/agent/checkin";
import { intake } from "../src/lib/agent/intake";

describe("what counts as a check-in", () => {
  it.each([
    "Tact, check in", "check in", "Check in.", "check-in please", "do your check-in", "Tact, check in and fix the top one", "Every few hours, run: Tact, check in.",
    "check in on everything", "what should I work on next?", "what should we do today", "what's open?", "check what's open", "what is stuck right now", "What needs my attention?",
    "what\u2019s urgent", "show me my priorities", "give me a status update", "morning brief", "keep everything running", "optimize everything", "Good morning. What should I focus on today?",
    "check in and keep everything moving", "what's open and what needs me?",
  ])("yes: %s", (request) => expect(isCheckIn(request)).toBe(true));

  it.each([
    "now go: keep working. Check what happens when an account's memory reaches its limit, and that a completed payment switches the plan on. Fix what is broken",
    "Check what is broken in checkout and fix it", "fix what's broken on the login page", "what should I do next to fix the header overlap?",
    "build a check-in screen for my gym app", "add a check in button to the hotel booking page", "the check-in form crashes on submit", "check-in page is slow, speed it up",
    "add daily check-ins to the habit tracker", "write a status update for the investors", "sort the tickets by priorities", "add a priorities column to the board",
    "design a morning brief email template", "draft a daily brief about the crypto market", "explain what is running on port 3000", "check in with the client about the invoice",
    "check in the code and open a PR", "what is open source?", "find out what is urgent in the support inbox and answer it", "what is running slow in this query and why",
  ])("no: %s", (request) => expect(isCheckIn(request)).toBe(false));

  it("a job with those words keeps its own asks and goal", () => {
    const contract = intake("build a check-in screen for my gym app, and add a priorities column to the board", { project: "gym", memories: [], runs: [], now: new Date() });
    expect(contract.modes).not.toContain("check_in");
    expect(contract.real_goal).toMatch(/check-in screen/i);
  });
});
