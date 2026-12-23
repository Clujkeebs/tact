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
    expect(picks("a new website from scratch")).toContain("Hallmark");
    expect(designKit("make my homepage pretty")?.rule).toMatch(/only after the user says yes/);
  });

  it("stays out of design that is not about a screen", () => {
    for (const text of ["review the database design", "design the API schema", "system design interview prep", "write a birthday message", "fix the login bug", "help with my experiment design"]) {
      expect(isDesignWork(text), text).toBe(false);
      expect(designKit(text), text).toBeUndefined();
    }
  });

  it("start names them only when the user asks what to add", async () => {
    expect((await start("Which design skills should I install so my agent makes better UI?")).use.design_kit?.picks).toHaveLength(4);
    for (const request of ["Redesign my landing page so it looks premium", "Fix the button animation on the homepage", "What tools do I need to hang a shelf?"]) {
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
  it.each([
    ["the page jumps around while images load", "craft.trace-layout-shift"],
    ["make the settings screen less cluttered", "craft.distill-busy-screen"],
    ["my homepage is too loud, make it calmer", "craft.quieter-page"],
    ["the hero section is too bland", "craft.bolder-section"],
    ["critique my homepage", "craft.critique-with-evidence"],
    ["make a DESIGN.md from my codebase", "craft.design-md-from-code"],
  ])("start leads with the skill for the problem: %s", async (request, id) => {
    const use = (await start(request)).use;
    expect(use.skills[0]?.id).toBe(id);
    expect([...use.skills, ...use.more_skills].map((skill) => skill.id)).not.toContain("page.saas-hero-proof-cta");
  });
  it.each(["my dog jumps around when I load the car", "move the logo when it loads into the archive folder", "declutter my garage", "critique my essay", "the music is too loud", "build a landing page for my bakery", "write feedback on my colleague's report", "read DESIGN.md and tell me the main colour"])("start sends none of them for: %s", async (request) => {
    expect(craftSkillFor(request)).toBeUndefined();
  });
});
