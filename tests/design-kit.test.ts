import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { asksForDesignTools, craftSkillFor, DESIGN_JOBS, DESIGN_KIT, designKit, isDesignWork } from "../src/lib/agent/design-kit";
import { startRun } from "../src/lib/agent/run";
import { getSkill, searchSkills, SKILLS } from "../src/lib/agent/skills";
import { LocalStore } from "../src/lib/store/local";

const dirs: string[] = [];
afterAll(async () => { await Promise.all(dirs.map((dir) => rm(dir, { recursive: true, force: true }))); });
async function start(request: string) {
  const dir = await mkdtemp(path.join(tmpdir(), "tact-kit-"));
  dirs.push(dir);
  return startRun(new LocalStore(dir), "u", "pro", { request }, { appUrl: "https://tact.test" });
}
const picks = (request: string) => designKit(request)?.picks.map((pick) => pick.name);

describe("the design kit", () => {
  it("holds the 14 projects, each with a license, a commit and a first step", () => {
    expect(DESIGN_KIT).toHaveLength(14);
    expect(new Set(DESIGN_KIT.map((tool) => tool.repo)).size).toBe(14);
    for (const tool of DESIGN_KIT) {
      expect(tool.repo).toMatch(/^[\w.-]+\/[\w.-]+$/);
      expect(tool.revision).toMatch(/^[a-f0-9]{40}$/);
      expect(tool.license && tool.install && tool.best).toBeTruthy();
      expect(JSON.stringify(tool)).not.toMatch(/[\u2013\u2014]/);
    }
    // Each job has a default: a first tool that needs no word in the request.
    for (const job of DESIGN_JOBS) expect(DESIGN_KIT.find((tool) => tool.job === job.id)?.when, job.id).toBeUndefined();
    expect(DESIGN_KIT.find((tool) => tool.name === "React Bits")?.license).toContain("Commons Clause");
  });

  it("gives one pick per job and lets the work choose it", () => {
    expect(picks("make my landing page look less generic")).toEqual(["Taste Skill", "designlang", "UI Skills", "Impeccable"]);
    expect(picks("build the UI from my Figma file")).toContain("Framelink MCP for Figma");
    expect(picks("the modal animation in my UI feels janky")).toContain("Emil Kowalski's skills");
    expect(picks("check the accessibility of my website")).toContain("Vercel agent skills");
    expect(picks("design a new website from scratch")).toContain("Hallmark");
    expect(designKit("make my homepage pretty")?.rule).toMatch(/only after the user says yes/);
  });

  it("stays out of design that is not about a screen", () => {
    for (const text of ["review the database design", "design the API schema", "system design interview prep", "write a birthday message", "fix the login bug", "help with my experiment design", "draft a motion to compel discovery", "explain design patterns in Java", "design a rate limiter", "website is down, 502 from nginx"]) {
      expect(isDesignWork(text), text).toBe(false);
      expect(designKit(text), text).toBeUndefined();
    }
  });

  it("start names them only when the user asks what to add", async () => {
    expect((await start("Which design skills should I install so my agent makes better UI?")).use.design_kit?.picks).toHaveLength(4);
    for (const request of ["what can I install so my agent designs better", "any skills for nicer buttons", "recommend a skill so my pages stop looking AI generated"]) expect(asksForDesignTools(request), request).toBe(true);
    for (const request of ["Redesign my landing page so it looks premium", "Fix the button animation on the homepage", "What tools do I need to hang a shelf?", "find a tool to scrape a website", "add a skills section to my website", "what skills do I need for a UX researcher job", "best plugins for sound design"]) {
      expect(asksForDesignTools(request), request).toBe(false);
      expect((await start(request)).use.design_kit, request).toBeUndefined();
    }
  });
});

describe("the craft skills", () => {
  const craft = SKILLS.filter((skill) => skill.id.startsWith("craft."));
  it("each credits a project in the kit", () => {
    expect(craft.length).toBeGreaterThanOrEqual(20);
    const repos = new Set(DESIGN_KIT.map((tool) => tool.repo));
    for (const skill of craft) {
      expect(repos.has(skill.origin?.repo ?? ""), skill.id).toBe(true);
      expect(skill.origin!.url).toMatch(/^https:\/\/github\.com\/[^/]+\/[^/]+\/blob\/[a-f0-9]{40}\//);
      expect(skill.steps.length, skill.id).toBeGreaterThanOrEqual(4);
      expect(getSkill(skill.id)).toBe(skill);
    }
  });
  it.each(["my page looks AI generated", "the animation feels janky", "the layout jumps when images load"])("search finds one for: %s", (request) => {
    expect(searchSkills(request, { limit: 5 }).map((entry) => entry.skill.id).join(" ")).toContain("craft.");
  });
  const PROBLEMS: Record<string, string[]> = {
    "craft.trace-layout-shift": ["the page jumps around while images load", "everything jumps around when the page loads", "when images load the page jumps", "page shifted after the banner loaded", "CLS is 0.4 on mobile", "images push the text down when they load"],
    "craft.distill-busy-screen": ["make the settings screen less cluttered", "my landing page feels busy", "the settings screen is crowded", "there is too much on this page"],
    "craft.quieter-page": ["my homepage is too loud, make it calmer", "the page is too colourful", "tone the homepage down"],
    "craft.bolder-section": ["the hero section is too bland", "my homepage is boring", "make the hero pop"],
    "craft.critique-with-evidence": ["critique my homepage", "I want you to roast my landing page", "what is wrong with my landing page"],
    "craft.design-md-from-code": ["make a DESIGN.md from my codebase", "write the DESIGN.md for my website project from the code"],
    "craft.design-md-from-url": ["make a DESIGN.md from my live site"],
  };
  it.each(Object.entries(PROBLEMS))("start leads with %s for its problem", async (id, requests) => {
    for (const request of requests) {
      const use = (await start(request)).use;
      expect(use.skills[0]?.id, request).toBe(id);
      expect([...use.skills, ...use.more_skills].map((skill) => skill.id), request).not.toContain("page.saas-hero-proof-cta");
    }
  });

  it.each([
    "my dog jumps around when I load the car", "declutter my garage", "critique my essay", "the music is too loud", "write feedback on my colleague's report", "read DESIGN.md and tell me the main colour",
    "my desk drawers are cluttered", "credit cards are overwhelming, which should I pick", "my dinner menu is too bland", "my hero in the novel is too bland", "the construction site is too loud at night",
    "recommend a calmer app for sleep", "the app notification sound is too loud", "Our content calendar is overwhelming", "the site has too much going on in the backend", "critique my app's business model", "give me feedback on the app idea",
    "Fix the bug where the app moves to the next page after the form loads", "Our site moves customers to checkout after the cart loads", "the app shifts work to a background queue when load is high",
  ])("no craft skill is forced on: %s", (request) => {
    expect(craftSkillFor(request)).toBeUndefined();
  });

  it.each(["build a landing page for my declutter service", "Build a landing page for a quieter dishwasher", "build a website for my meditation app that helps when life feels overwhelming"])("a new page keeps its layout: %s", async (request) => {
    expect(craftSkillFor(request)).toBeUndefined();
    const use = (await start(request)).use;
    expect([...use.skills, ...use.more_skills].some((skill) => skill.id.startsWith("page."))).toBe(true);
  });

  it("reads 12,000 characters quickly", () => {
    for (const part of ["the page jumps while ", "pages page page ", "make design.md ", "a "]) {
      const text = part.repeat(Math.ceil(12000 / part.length));
      const from = performance.now();
      designKit(text); asksForDesignTools(text);
      expect(performance.now() - from).toBeLessThan(100);
    }
  });
});
