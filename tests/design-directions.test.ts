import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { startRun } from "../src/lib/agent/run";
import { goPrompt } from "../src/lib/go";
import { renderPrompt } from "../src/lib/prompts";
import { optimizePrompt } from "../src/lib/prompts/optimize";
import { LocalStore } from "../src/lib/store/local";

const dirs: string[] = [];
async function start(request: string) {
  const dir = await mkdtemp(path.join(tmpdir(), "tact-directions-"));
  dirs.push(dir);
  return startRun(new LocalStore(dir), "user", "builder", { request, project: "atlas", depth: "full" }, { appUrl: "https://tact.test" });
}
afterAll(async () => { await Promise.all(dirs.map(dir => rm(dir, { recursive: true, force: true }))); });

const sample = "Use these 6 websites as design references for my project. Rework the layout, color palette, typography and animations. No generic AI template look: it should feel like a premium commercial website. Before building anything, show me 3 proposals with very different styles.";
const domains = ["styles.refero.design","reactbits.dev","scrolltide.co","landingfolio.com","navbar.gallery","cta.gallery"];

describe("proposal-first design", () => {
  it("stops at the choice even when the agent asks for a full mission", async () => {
    const run = await start(sample);
    expect(run.contract.modes).toContain("plan_only");
    expect(run.plan.mission).toBeUndefined();
    expect(run.ask_first).toEqual([]);
    expect(run.design?.directions).toHaveLength(3);
    expect(run.design?.references).toHaveLength(6);
    expect(run.use.skills[0]?.id).toBe("brand-ui.references");
    expect(run.drive).toMatch(/wait for/i);
    expect(run.next).toMatch(/choice/i);
    expect(run.optimized_prompt).toContain("navigation");
  });
  it("treats prompts in a shared reference post as examples", async () => {
    const run = await start("Look at this, see what we can add from here. Here are 6 websites:\n" + domains.join("\n") + '\nGive Muse the links with this prompt: "' + sample + '"');
    expect(run.understood.kind).toBe("research");
    expect(run.contract.real_goal).toContain("atlas");
    expect(run.contract.jobs).toBeUndefined();
    expect(run.design?.references).toHaveLength(6);
    expect(run.design?.directions).toBeUndefined();
    expect(run.next).toMatch(/recommend/i);
    expect(run.plan.mission).toBeUndefined();
  });
  it("preserves the proposal request in brief mode and the Go handoff", () => {
    expect(optimizePrompt(sample, "brief").prompt).toMatch(/wait for/i);
    expect(goPrompt(sample)).toMatch(/before implementation/i);
    expect(optimizePrompt("Show three visual directions for the homepage. Keep #218572.").prompt).toContain("#218572");
  });
  it("offers a reusable agent prompt with source roles and a stopping point", () => {
    const text = renderPrompt("design_directions", { product: "Acme roasters", audience: "local cafes", keep: "use our logo" })?.text;
    for (const part of [...domains, "Acme roasters", "local cafes", "use our logo", "reduced motion"]) expect(text).toContain(part);
    expect(text).toMatch(/wait for/i);
  });
});

describe("reference boundaries", () => {
  it("keeps a requested build moving without forcing a selection", async () => {
    const request = "Build a website for my bakery. Use navbar.gallery as a design reference.";
    const run = await start(request);
    expect(run.plan.mission).toBeDefined();
    expect(run.design?.references.map(r => r.name)).toEqual(["Navbar Gallery"]);
    expect(run.design?.directions).toBeUndefined();
    expect(run.contract.modes).not.toContain("plan_only");
    expect(optimizePrompt(request).prompt).toContain("keyboard-friendly mobile menu");
  });
  it("preserves brand constraints, excludes unselected sources and honors rewrites", async () => {
    const request = "Show 3 visual directions for the website. Keep the #805201 logo. Use reactbits.dev only.";
    const run = await start(request);
    expect(run.optimized_prompt).toContain("#805201");
    expect(run.design?.references.map(r => r.name)).toEqual(["React Bits"]);
    expect((await start("Rewrite this prompt: " + request)).design).toBeUndefined();
    expect((await start("Build a website with no external references.")).design).toBeUndefined();
  });
  it("ignores unrelated counts, quoted examples and implementation requests", async () => {
    const { designIntent } = await import("../src/lib/prompts/design-directions");
    for (const request of [
      "Show me two designs for my website", "Give me three design proposals for database design",
      "Implement 3 landing page layouts", "Design a site with 3 pricing plans",
      "Write a launch post with three visual concepts for my homepage", 'Edit the copy "Give me 3 different designs" for my homepage.',
      "Do not show me three visual directions for this website", "I chose option one of the three website designs. Build it.",
    ]) expect(designIntent(request), request).toBeUndefined();
  });
  it("keeps exports usable in start and makes alternatives structurally different", async () => {
    const { buildBrief, designMarkdown, designPrompt, designIntent, directionsFor, SOURCES, sourcesFor } = await import("../src/lib/prompts/design-directions");
    const directions = directionsFor("software");
    for (const field of ["layout", "motion", "type", "navigation", "palette"] as const) {
      expect(new Set(directions.map(d => String(d[field]))).size).toBe(3);
    }
    expect(directions[0].palette).not.toEqual(directionsFor("coffee")[0].palette);
    const context = "Visual reference category — Furniture\nBrand — " + "B".repeat(26) + "\nHeadline — " + "h".repeat(56) + "\nPrimary action — " + "c".repeat(26) + "\n" + "N".repeat(480);
    const comparison = designPrompt(context);
    expect(comparison.length).toBeLessThanOrEqual(2000);
    expect(designIntent(comparison)).toBe("proposals");
    expect(sourcesFor(comparison)).toHaveLength(6);
    expect(optimizePrompt(comparison).prompt).toBe(comparison);
    expect(sourcesFor(designPrompt(context, []))).toEqual([]);
    for (const direction of directions) {
      const build = buildBrief(context, direction, SOURCES);
      expect(build.length).toBeLessThanOrEqual(2000);
      expect(designIntent(build)).toBeUndefined();
      const md = designMarkdown("Local", direction, SOURCES.slice(0, 1));
      for (const part of [...direction.palette, direction.type, direction.motion, "reduced motion", "375px", "styles.refero.design"]) expect(md).toContain(part);
      expect(md).not.toContain("scrolltide");
    }
  });
});

describe("selected design export quality", () => {
  it("gives each direction distinct, observable implementation checks", async () => {
    const { designMarkdown, directionsFor } = await import("../src/lib/prompts/design-directions");
    const [editorial, index, cinema] = directionsFor("software").map(direction => designMarkdown("Project", direction, []));
    expect(editorial).toContain("5:7 split");
    expect(editorial).toContain("stack copy and its CTA before the image");
    expect(index).toContain("expand content directly below its selected row");
    expect(index).toContain("identifiable without color alone");
    expect(cinema).toContain("brightest area under the scrim");
    expect(cinema).toContain("failed image load");
    const { buildBrief } = await import("../src/lib/prompts/design-directions");
    expect(buildBrief("Project", directionsFor("software")[1], [])).toContain("expand content directly below its selected row");
    for (const spec of [editorial, index, cinema]) {
      expect(spec).toContain("4.5:1 contrast");
      expect(spec).toContain("no horizontal overflow");
    }
    expect(new Set([editorial, index, cinema].map(spec => spec.match(/Use a .*? type scale/)?.[0])).size).toBe(3);
  });
});
