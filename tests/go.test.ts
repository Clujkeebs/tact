import { describe, expect, it } from "vitest";
import { classifyGoal, CODE_KINDS } from "../src/lib/agent/mission";
import { chatgptLink, claudeCodeCommand, claudeLink, GO_EXAMPLES, GO_MAX, GO_RECIPES, goPrompt, outcomeKind, standalonePrompt } from "../src/lib/go";
import { optimizePrompt } from "../src/lib/prompts/optimize";

describe("go", () => {
  it("hands off the original goal and its checks without asking for unrelated accounts", () => {
    const prompt = goPrompt("  get my first   100 paying customers ");
    expect(prompt).toContain("Use Tact for this. Call start with my goal");
    expect(prompt).not.toMatch(/login|account/);
    expect(prompt).toContain("finish with evidence");
    expect(prompt.endsWith("My goal: get my first 100 paying customers")).toBe(true);
    expect(goPrompt("x".repeat(GO_MAX + 500)).length).toBeLessThan(GO_MAX + 300);
  });

  it("opens Claude and ChatGPT with the prompt filled in", () => {
    expect(claudeLink("a b&c")).toBe("https://claude.ai/new?q=a%20b%26c");
    expect(chatgptLink("a b&c")).toBe("https://chatgpt.com/?q=a%20b%26c");
  });

  it("quotes the Claude Code command so the goal cannot break out of the shell string", () => {
    expect(claudeCodeCommand("it's $(rm -rf ~)")).toBe(`claude 'it'\\''s $(rm -rf ~)'`);
  });
});

/** The planner's own name for the two kinds of goal that are a result to reach, not a thing to build. */
const reaches = (goal: string) => ["goal", "marketing"].includes(classifyGoal(goal));

describe("the prompt for an agent without Tact", () => {
  // Goals about customers, money or marketing. Most mention an app, an API or a repo, which is what made them read as code.
  const OUTCOMES = [
    ["Get my first 100 paying customers for my app", "outcome"],
    ["Make money with my app", "outcome"],
    ["Reach 10k followers on X for my app", "outcome"],
    ["Hit 1,000 signups for the beta of my app", "outcome"],
    ["I want to earn money from my code", "outcome"],
    ["Trade crypto for me with my API keys", "outcome"],
    ["Do the marketing for my launch on X, LinkedIn and Reddit", "marketing"],
    ["Promote my new repo on Hacker News", "marketing"],
    ["Get users for my API", "marketing"],
    ["Please do marketing for my app", "marketing"],
    ["Create a marketing campaign for my app", "marketing"],
    ["Go viral with my app", "marketing"],
  ] as const;

  // Product work, including work on a product that sells, trades or markets something.
  const PRODUCT_WORK = [
    "Fix the login bug in my app",
    "Add tests for the cart",
    "Add a referral feature to get users",
    "Implement marketing analytics in the API",
    "Build a referral system with an API so we get users",
    "Refactor the stock trading service",
    "Refactor the checkout code",
    "Migrate the database to Postgres",
    "Update the marketing email template in the repo",
    "Set up paid ads tracking in the backend",
    "Build a landing page for my app",
    "Build a marketing site for my app",
    "Add a dark mode toggle in the settings page",
  ];

  it("gives every example on /go that is a result to reach a plan for that, never a coding recipe", () => {
    const outcomes = GO_EXAMPLES.filter(reaches);
    expect(outcomes.length).toBeGreaterThan(0);
    for (const goal of outcomes) {
      const kind = outcomeKind(goal);
      expect(kind, goal).not.toBeNull();
      const prompt = standalonePrompt(goal);
      expect(prompt, goal).toBe([goal, ...GO_RECIPES[kind!]].join("\n\n"));
      expect(prompt, goal).not.toMatch(/existing implementation|relevant tests|boundary case/i);
    }
    // The examples that are something else keep the prompt Tact already writes for them.
    for (const goal of GO_EXAMPLES.filter((example) => !reaches(example))) {
      expect(standalonePrompt(goal), goal).toBe(optimizePrompt(goal).prompt);
    }
  });

  it("reads a goal about customers, money or marketing the way the mission planner does", () => {
    for (const [goal, kind] of OUTCOMES) {
      expect(outcomeKind(goal), goal).toBe(kind);
      expect(reaches(goal), `the planner on: ${goal}`).toBe(true);
      const prompt = standalonePrompt(goal);
      expect(prompt.startsWith(`${goal}\n\n`), goal).toBe(true);
      expect(prompt, goal).toContain(GO_RECIPES[kind][0]);
      expect(prompt, goal).toContain(GO_RECIPES[kind][1]);
      expect(prompt, goal).not.toMatch(/existing implementation|relevant tests/i);
    }
  });

  it("leaves product work alone, even on a product that sells or markets something", () => {
    for (const goal of PRODUCT_WORK) {
      expect(outcomeKind(goal), goal).toBeNull();
      expect(reaches(goal), `the planner on: ${goal}`).toBe(false);
      expect(standalonePrompt(goal), goal).toBe(optimizePrompt(goal).prompt);
    }
    // The coding recipe is still what a coding request gets.
    for (const goal of ["Refactor the checkout code", "Add tests for the cart"]) {
      expect((CODE_KINDS as readonly string[]).includes(classifyGoal(goal)), goal).toBe(true);
      expect(optimizePrompt(goal).kind, goal).toBe("Code");
    }
  });

  it("does not take a lookup or a list of ideas for a goal to reach", () => {
    for (const goal of [
      "Get 100 users from the database and export them",
      "Get users by id from the API",
      "Get customers from Stripe into the database",
      "Come up with marketing ideas for my app",
      "Write a script to promote my repo",
      "Write tests for the options trading module",
    ]) {
      expect(outcomeKind(goal), goal).toBeNull();
      expect(standalonePrompt(goal), goal).toBe(optimizePrompt(goal).prompt);
    }
  });

  it("reads past a greeting, and takes round numbers and \"get me\"", () => {
    expect(outcomeKind("Can you get me my first 10 customers for my API?")).toBe("outcome");
    expect(outcomeKind("Okay so, um, I want to get to 500 subscribers")).toBe("outcome");
    expect(outcomeKind("Grow my newsletter to 5000 subscribers")).toBe("outcome");
    expect(outcomeKind("Make me money with my trading bot")).toBe("outcome");
    expect(outcomeKind("Please add a referral feature to get users")).toBeNull();
    expect(outcomeKind("")).toBeNull();
    expect(standalonePrompt("")).toBe(optimizePrompt("").prompt);
  });

  it("keeps answers, drafts and messages with several asks as Tact wrote them", () => {
    const several = "Okay so, um, get my first 100 customers for the app. And the pricing page looks dated, make the headline bigger. Add tests for the cart. Add a dark mode toggle in the settings page.";
    const read = optimizePrompt(several);
    expect("jobs" in read && read.jobs && read.jobs.length).toBeGreaterThan(1);
    expect(standalonePrompt(several)).toBe(read.prompt);
    for (const goal of ["How do I get my first 100 customers for my app?", "Write a launch post about my app for LinkedIn"]) {
      expect(["Question", "Draft"]).toContain(optimizePrompt(goal).kind);
      expect(standalonePrompt(goal), goal).toBe(optimizePrompt(goal).prompt);
    }
  });

  it("keeps the layout of a spoken message and changes only the recipe under it", () => {
    const spoken = "Okay so, um, I want to get my first 100 paying customers for my app. I do not have a budget for ads. Keep going until it is done.";
    const read = optimizePrompt(spoken);
    // Only meaningful while the reader lays this message out as one ask. If it starts to read it as a job list, that path is covered above.
    if ("reading" in read && read.reading && !("jobs" in read && read.jobs) && (read.kind === "Code" || read.kind === "Task")) {
      const brief = optimizePrompt(spoken, "brief").prompt;
      expect(standalonePrompt(spoken)).toBe([brief, ...GO_RECIPES.outcome].join("\n\n"));
      expect(read.prompt.startsWith(brief)).toBe(true);
    } else {
      expect(standalonePrompt(spoken)).not.toMatch(/existing implementation|relevant tests/i);
    }
  });

  it("says nothing with a long dash, and each recipe is a way to work and a way to check", () => {
    for (const recipe of Object.values(GO_RECIPES)) {
      expect(recipe).toHaveLength(2);
      for (const line of recipe) {
        expect(line).not.toMatch(/[\u2013\u2014]/);
        expect(line.length).toBeLessThan(260);
      }
    }
  });
});
