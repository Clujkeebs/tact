import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { startRun, StartInput } from "../src/lib/agent/run";
import { optimizePrompt } from "../src/lib/prompts/optimize";
import { LocalStore } from "../src/lib/store/local";

async function read(request: string, project = "global") {
  const dir = mkdtempSync(path.join(tmpdir(), "tact-page-"));
  try {
    const run = (await startRun(new LocalStore(dir), "u", "pro", StartInput.parse({ request, project }), {} as never)) as { understood: { kind: string }; contract: { success_metric?: string } };
    return { kind: run.understood.kind, metric: run.contract.success_metric ?? "" };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
const GRADE = /audit_page grade/;

describe("the page grade measures page work and nothing else", () => {
  it.each([
    "Work through the open asks on Tact: check each one against the live site and repo, finish what is unfinished, and close only what has proof.",
    "audit my site for seo. Don't change titles, urls or redirects without my yes",
    "check whether the site is up",
    "write a letter to my son, he is leaving for the army on monday, no advice, just love, one page",
    "write an app idea in one page for my teacher, not technical, max 300 words",
    "10 results max per page",
    "reduce the page size from 50 to 20 items",
    "back up the site before you change anything",
    "add google analytics to my site",
    "rename the company from Acme to Northwind across the site",
    "my website is down since this morning",
    "the orders page shows the wrong total",
    "the login form logs people out on refresh",
    "write a scraper for apartment listings on this site",
    "fix the spelling mistakes across the site but leave the quotes from customers alone",
  ])("no grade: %s", async (request) => {
    expect((await read(request)).metric).not.toMatch(GRADE);
    expect((await read(request, "my-shop")).metric).not.toMatch(GRADE);
  });

  it.each([
    "build me a landing page for my bakery",
    "wedding website",
    "menu page for my cafe site",
    "make a site for my construction business",
    "our homepage looks dated, make it look modern",
    "the party invite page is ugly",
    "redesign the dashboard, it looks old",
    "make the menu page easier to read on phones our regulars are mostly older",
    "one page site for a wedding",
    "I want to redo our pricing page",
    "write a landing page for my kids cooking class",
    "make the hero on my landing page less boring",
    "create a page for refunds",
    "audit the site for accessibility problems",
    "restaurant website that takes reservations",
    "audit my homepage https://example.com",
    "website feedback please",
    "Add a video background to the site",
    "Take the old Wix site and rebuild it properly in Next",
    "Add some life to the about page, it's just a wall of text",
    "Convert the PDF brochure into a web page",
    "Put up a simple site for the block party",
    "Same page as before but for the French market",
    "Go ahead with the redesign, no database changes, no new accounts, or keys without my sign off",
    "no cookies, trackers or analytics on this page, its for a hospital client, build it as static html",
    "put together a landing page for the webinar on 12 March",
    "bring the old site up to date visually",
    "give me honest feedback on my website",
    "rebrand the website after the merger",
    "turn my resume into a personal website",
    "people keep asking for a website so could you make one",
    "my squarespace site is meh can you make it pop",
    "give the parish website a facelift",
    "clean up my homepage it has way too much going on",
    "build me a page",
    "put my menu on a nice web page",
    "rate my website out of 10",
    "my landing page isnt grabbing people, make it more eye catching",
    "i have a hair salon and the website my nephew made is awful and i want something elegant with a gallery and booking and prices",
    "clean up the site",
    "check the page and tell me what to fix",
    "Landing page for a yoga studio, calm, lots of white space, no popups or chat widgets",
    "landing page feels generic",
    "the landing page needs social proof",
    "add a testimonials section to my landing page",
    "add a budget page to the finance app",
    "plan the landing page and build it",
    "the menu page on my restaurant site is hard to read on a phone",
  ])("a grade: %s", async (request) => {
    expect((await read(request)).metric).toMatch(GRADE);
  });
});

describe("a page in the sentence does not make it page work", () => {
  it.each([
    ["the login form logs people out on refresh", "bugfix"],
    ["the shopping cart loses items on refresh", "bugfix"],
    ["undo history is lost on refresh", "bugfix"],
    ["the button on the contact page is not clickable", "bugfix"],
    ["my website is down since this morning", "bugfix"],
    ["the orders page shows the wrong total", "bugfix"],
    ["check whether the site is up", "general"],
    ["write a letter to my son, he is leaving for the army on monday, no advice, just love, one page", "general"],
    ["back up the site before you change anything", "ops"],
    ["add google analytics to my site", "feature"],
    ["users get logged out after an hour, refresh the token", "bugfix"],
    ["pivot table wont refresh", "bugfix"],
    ["Refresh my portfolio, I've moved from print to product design", "redesign"],
    ["website refresh for a small accounting firm, keep the logo", "redesign"],
    ["the kitchen page is due a refresh", "redesign"],
    ["refresh the dashboard every 30 seconds", "general"],
    ["the refresh button on the dashboard spins forever", "bugfix"],
    ["page refresh drops the filters on the reports table", "bugfix"],
    ["make it pop", "redesign"],
    ["refresh the look of my shop", "redesign"],
    ["give the website a refresh", "redesign"],
    ["redesign the onboarding flow, max 3 screens", "redesign"],
    ["build me a landing page for my bakery", "build"],
    ["wedding website", "build"],
  ])("%s", async (request, kind) => {
    expect((await read(request)).kind).toBe(kind);
  });
});

describe("a letter stays a letter inside a named project", () => {
  it.each([
    "write a letter to my son, he is leaving for the army on monday, one page",
    "write a cover letter for a teaching job, one page only",
  ])("%s", async (request) => {
    expect(await read(request, "my-shop")).toEqual({ kind: "general", metric: "" });
  });
});

describe("software named after a document stays software", () => {
  it.each(["make a recipe app", "create a story in storybook for the card", "create a contract signing step", "build a microsite for the annual report"])("%s", async (request) => {
    expect((await read(request, "my-shop")).kind).toBe("feature");
  });
  it("a falling stock portfolio is not a bug", async () => {
    expect((await read("My stock portfolio is down 12%, what happened?")).kind).not.toBe("bugfix");
  });
});

describe("a request to find something out about a site is not a new page", () => {
  it.each([
    "check the site for broken links",
    "find out why the site is not in Google",
    "list every page on the site that mentions the old price",
    "check that the signup emails arrive on the live site",
    "check which of my open asks are done on the live site and close them",
  ])("looks it up: %s", async (request) => {
    expect((await read(request)).kind).toBe("general");
    const dir = mkdtempSync(path.join(tmpdir(), "tact-page-"));
    const run = (await startRun(new LocalStore(dir), "u", "pro", StartInput.parse({ request }), {} as never)) as { ask_first: string[]; use: { tact: string[] } };
    rmSync(dir, { recursive: true, force: true });
    expect(run.ask_first).toEqual([]);
    expect(run.use.tact).not.toContain("design_page");
    expect(optimizePrompt(request).prompt).toContain("answer with what you found");
  });

  it("still hands over the search skill for a search job", async () => {
    const offered = async (request: string) => {
      const dir = mkdtempSync(path.join(tmpdir(), "tact-page-"));
      const run = (await startRun(new LocalStore(dir), "u", "pro", StartInput.parse({ request }), {} as never)) as { use: { skills: { id: string }[] } };
      rmSync(dir, { recursive: true, force: true });
      return run.use.skills.map((skill) => skill.id);
    };
    expect(await offered("find out why the site is not in Google")).toContain("rank.index-triage");
    expect(await offered("find keywords for my plumbing site")).toContain("rank.keyword-research");
  });

  it("keeps page work and defects as they were", async () => {
    expect((await read("check my landing page and redesign the hero")).kind).not.toBe("general");
    expect((await read("make a landing page for my bakery")).kind).toBe("build");
    expect((await read("check my landing page")).metric).toMatch(GRADE);
    expect(optimizePrompt("find the bug on the checkout page and fix it").kind).toBe("Debug");
    expect(optimizePrompt("make sure the kids page never shows ads").kind).not.toBe("Check");
  });
});

describe("the logo they already have", () => {
  const start = async (request: string) => {
    const dir = mkdtempSync(path.join(tmpdir(), "tact-page-"));
    const run = (await startRun(new LocalStore(dir), "u", "pro", StartInput.parse({ request }), {} as never)) as { understood: { kind: string }; use: { tact: string[] } };
    rmSync(dir, { recursive: true, force: true });
    return run;
  };

  it.each(["make the logo bigger", "move the logo to the left", "the logo is too small in the header", "put our logo on the invoice pdf", "make our logo clickable", "the logo is blurry on retina"])("is not brand work: %s", async (request) => {
    const run = await start(request);
    expect(run.understood.kind).toBe("general");
    expect(run.use.tact).not.toContain("design_logo");
    expect(run.use.tact).not.toContain("pick_fonts");
  });

  it.each(["make the logo", "design a logo for my bakery", "make the logo bigger and draw a new wordmark", "put the logo on a set of ads"])("still is brand work: %s", async (request) => {
    const run = await start(request);
    expect(run.understood.kind).toBe("brand");
    expect(run.use.tact).toContain("design_logo");
  });
});
