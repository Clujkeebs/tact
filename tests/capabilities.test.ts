import { describe, expect, it } from "vitest";
import { CAPABILITIES, capabilitiesForGoal, capabilitiesOfItem, getCapability, isPageWork } from "../src/lib/agent/capabilities";

const needs = (goal: string, kind = "general") => capabilitiesForGoal(goal, kind).map((need) => need.id);

describe("the capability list", () => {
  it("gives every capability a unique id, a label and a search query", () => {
    expect(CAPABILITIES.length).toBeGreaterThanOrEqual(20);
    expect(new Set(CAPABILITIES.map((capability) => capability.id)).size).toBe(CAPABILITIES.length);
    for (const capability of CAPABILITIES) {
      expect(capability.id, capability.id).toMatch(/^[a-z_]+$/);
      expect(capability.label.length, capability.id).toBeGreaterThan(2);
      expect(capability.find.length, capability.id).toBeGreaterThan(1);
      // Labels are read by agents and users: no em dashes or en dashes.
      expect(/[\p{Pd}]/u.test(capability.label.replace(/-/g, "")), capability.id).toBe(false);
      expect(getCapability(capability.id)).toBe(capability);
    }
    expect(getCapability("teleport")).toBeNull();
  });

  it("knows which kinds of work end in a page", () => {
    for (const kind of ["build", "redesign", "improve", "brand", "copy", "launch"]) expect(isPageWork(kind), kind).toBe(true);
    for (const kind of ["bugfix", "feature", "refactor", "test", "review", "docs", "ops", "research", "general"]) {
      expect(isPageWork(kind), kind).toBe(false);
    }
  });
});

describe("what a request needs", () => {
  const cases: [string, string, string][] = [
    ["fix the stripe webhook bug in checkout", "bugfix", "payments"],
    ["add a postgres migration for the users table", "feature", "database"],
    ["deploy the api to vercel", "ops", "deploy"],
    ["take a screenshot of the pricing page in a real browser", "general", "browser"],
    ["open a pull request on github for this branch", "general", "code_host"],
    ["send a welcome email when someone signs up", "feature", "email"],
    ["import the figma mockups for the settings screen", "general", "design_files"],
    ["create a linear ticket for the flaky upload", "general", "issues"],
    ["post the release notes in the slack channel", "general", "messaging"],
    ["check the sentry errors from last night", "bugfix", "monitoring"],
    ["add oauth sign in with clerk", "feature", "auth"],
    ["set up posthog funnels for onboarding", "general", "analytics"],
    ["let users upload files to an s3 bucket", "feature", "storage"],
    ["research our competitors and their pricing", "research", "web_search"],
    ["export the orders as a csv", "feature", "spreadsheets"],
    ["check the docs for breaking changes in the new router", "general", "docs_lookup"],
  ];

  it.each(cases)("%s needs %s (%s)", (goal, kind, capability) => {
    expect(needs(goal, kind)).toContain(capability);
  });

  it("covers at least twelve capabilities with those cases", () => {
    expect(new Set(cases.map((entry) => entry[2])).size).toBeGreaterThanOrEqual(12);
  });

  it("says why in words the agent can repeat", () => {
    const payments = capabilitiesForGoal("fix the stripe webhook bug in checkout", "bugfix").find((need) => need.id === "payments");
    expect(payments).toEqual({ id: "payments", label: "Payments", why: "the request mentions stripe" });
  });

  it("adds what the kind of work always uses", () => {
    expect(needs("build a landing page for my coffee app", "build")).toEqual(expect.arrayContaining(["design_judgement", "browser"]));
    expect(needs("tidy the date helpers", "refactor")).toContain("testing");
    expect(needs("review the open prs", "bugfix")).toContain("code_host");
    expect(needs("tidy the date helpers", "general")).toEqual([]);
  });

  // Words that are also a product name. A false hit tells the agent it is missing something it does not need.
  const notNeeded: [string, string][] = [
    ["render the user list as a table", "deploy"],
    ["use a linear gradient behind the hero", "issues"],
    ["change the background to linear gradient", "issues"],
    ["make the buttons neon green", "database"],
    ["that sounds plausible, write the summary", "analytics"],
    ["animate the cards with framer motion", "design_files"],
    ["resend the form when the request fails", "email"],
    ["help new hires excel at onboarding", "spreadsheets"],
    ["explain the notion of a session to a new developer", "knowledge"],
    ["sketch a rough plan for the migration", "design_files"],
  ];

  it.each(notNeeded)("%s does not need %s", (goal, capability) => {
    expect(needs(goal, "feature")).not.toContain(capability);
  });

  it("still reads the product when the request names it as one", () => {
    expect(needs("deploy it on render")).toContain("deploy");
    expect(needs("move the ticket in linear to done")).toContain("issues");
    expect(needs("create a neon database branch for staging")).toContain("database");
    expect(needs("send the receipt with resend")).toContain("email");
  });
});

describe("what an installed item provides", () => {
  const provided: [string, string | undefined, string[] | undefined, string][] = [
    ["Stripe", undefined, undefined, "payments"],
    ["supabase-mcp-server", "Manage Supabase projects", undefined, "database"],
    ["Render", undefined, undefined, "deploy"],
    ["Playwright", undefined, ["browser_navigate", "browser_click", "browser_take_screenshot", "browser_snapshot"], "browser"],
    ["GitHub", "Repos, issues and pull requests", undefined, "code_host"],
    ["context7", "Up to date library docs for any package", undefined, "docs_lookup"],
    ["Firecrawl", undefined, undefined, "web_search"],
    ["Linear", undefined, undefined, "issues"],
    ["Notion", undefined, undefined, "knowledge"],
    ["Slack", undefined, undefined, "messaging"],
    ["Sentry", undefined, undefined, "monitoring"],
    ["Figma", undefined, undefined, "design_files"],
    ["Tact", undefined, undefined, "design_judgement"],
    ["Resend", undefined, undefined, "email"],
  ];

  it.each(provided)("%s provides its capability", (name, description, tools, capability) => {
    expect(capabilitiesOfItem(name, description, tools)).toContain(capability);
  });

  it("reads a product name written in one word with inner capitals", () => {
    const names: [string, string][] = [
      ["GitHub", "code_host"],
      ["GitLab", "code_host"],
      ["PostHog", "analytics"],
      ["SendGrid", "email"],
      ["DataDog", "monitoring"],
      ["PlanetScale", "database"],
      ["CloudFlare", "deploy"],
      ["DigitalOcean", "deploy"],
    ];
    for (const [name, capability] of names) expect(capabilitiesOfItem(name), name).toContain(capability);
  });

  it("ignores the noise words in a server name", () => {
    expect(capabilitiesOfItem("Official Stripe MCP Server")).toEqual(["payments"]);
  });

  it("reads tool names in any casing", () => {
    const tools = ["executeSql", "run-sql-query", "list_databases", "getProject"];
    expect(capabilitiesOfItem("acme", undefined, tools)).toContain("database");
  });

  it("does not take one render tool for a hosting provider", () => {
    const tools = ["render_preview", "create_design", "export_design", "list_designs"];
    const caps = capabilitiesOfItem("Canva", "Create and edit designs", tools);
    expect(caps).toContain("design_files");
    expect(caps).not.toContain("deploy");
  });

  it("needs two matching tool names from a large server, one from a small one", () => {
    const large = ["list_things", "get_thing", "send_email", "delete_thing"];
    expect(capabilitiesOfItem("acme", undefined, large)).not.toContain("email");
    expect(capabilitiesOfItem("acme", undefined, [...large, "read_inbox"])).toContain("email");
    expect(capabilitiesOfItem("acme", undefined, ["send_email"])).toContain("email");
  });

  it("returns nothing for a name that says nothing", () => {
    expect(capabilitiesOfItem("acme-internal")).toEqual([]);
  });
});
