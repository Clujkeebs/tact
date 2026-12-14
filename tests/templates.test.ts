import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import index from "../src/data/templates.generated.json";
import { allTemplateRefs, auditGoal, buildTemplate, parseTemplateSlug, templateSlug } from "../src/lib/templates/catalog";
import { LIBRARY_SIZE, searchLibrary } from "../src/lib/templates/library";
import { logoFile, renderPage } from "../src/lib/templates/render";
import { DIRECTION_IDS } from "../src/lib/templates/types";
import { auditPage } from "../src/lib/tools/audit-page";
import { contrastRatio } from "../src/lib/wcag";

describe("template catalogue", () => {
  it("publishes more than 2,000 templates, all graded A or B", () => {
    expect(LIBRARY_SIZE).toBeGreaterThanOrEqual(2000);
    expect(index.templates.every((entry) => entry.grade === "A" || entry.grade === "B")).toBe(true);
    expect(new Set(index.templates.map((entry) => entry.slug)).size).toBe(index.templates.length);
  });

  it("round-trips slugs and rejects unknown ones", () => {
    expect(parseTemplateSlug(templateSlug("saas_landing", "coffee", "poster"))).toMatchObject({ kind: "saas_landing", pack: "coffee", style: "poster" });
    // Links published before art directions existed still resolve.
    expect(parseTemplateSlug("saas-landing--coffee--bold")).toMatchObject({ slug: "saas-landing--coffee--kinetic", style: "kinetic" });
    expect(parseTemplateSlug("saas-landing--nope--bold")).toBeNull();
    expect(parseTemplateSlug("<script>")).toBeNull();
  });

  it("re-runs the quality gate: the committed index matches a fresh audit", async () => {
    const fresh: { slug: string; grade: string; score: number }[] = [];
    for (const ref of allTemplateRefs()) {
      const result = await auditPage({ html: renderPage(buildTemplate(ref)), goal: auditGoal(ref.kind) });
      if (result.grade === "A" || result.grade === "B") fresh.push({ slug: ref.slug, grade: result.grade, score: Math.round(result.scores.overall) });
    }
    expect(fresh).toEqual(index.templates);
    expect(readFileSync(join(process.cwd(), "src/data/templates.generated.json"), "utf8")).toContain(`"published":${fresh.length}`);
  }, 120_000);

  it("keeps readable text in every template's palette", () => {
    for (const ref of allTemplateRefs()) {
      const roles = buildTemplate(ref).style.roles;
      expect(contrastRatio(roles.text, roles.background), ref.slug).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(roles.accentText, roles.accent), ref.slug).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("escapes document text and invents no proof", () => {
    const doc = buildTemplate(parseTemplateSlug("saas-landing--devtools--product")!);
    doc.content.headline = '<img src=x onerror=alert(1)>"';
    const html = renderPage(doc);
    expect(html).not.toContain("<img src=x");
    expect(html).toContain("&lt;img src=x onerror=alert(1)&gt;&quot;");
    expect(html).not.toMatch(/<script/i);
    expect(html).toContain("Add a real customer quote here");
  });

  it("gives each art direction its own composition, graphics and motion", () => {
    const pages = DIRECTION_IDS.map((style) => renderPage(buildTemplate({ slug: "", kind: "saas_landing", pack: "coffee", style })));
    const heroClass = pages.map((html) => /<section class="([a-z]+-hero)"/.exec(html)?.[1]);
    expect(new Set(heroClass).size).toBe(DIRECTION_IDS.length);
    for (const html of pages) {
      expect(html).toMatch(/@keyframes/);
      expect(html).toContain("prefers-reduced-motion");
      expect(html).not.toMatch(/<script/i);
      expect(html.match(/<h1/g)).toHaveLength(1);
    }
  });

  it("does not put two takes on one brand next to each other when browsing", () => {
    const first = searchLibrary({}).entries;
    for (let i = 1; i < first.length; i += 1) expect(first[i].pack, first[i].slug).not.toBe(first[i - 1].pack);
    expect(new Set(first.map((entry) => entry.style)).size).toBe(DIRECTION_IDS.length);
  });

  it("filters and paginates the library", () => {
    const coffee = searchLibrary({ industry: "coffee" });
    expect(coffee.total).toBe(128);
    expect(searchLibrary({ kind: "pricing", style: "poster" }).total).toBe(24);
    expect(searchLibrary({ q: "roasters" }).total).toBeGreaterThan(0);
    expect(searchLibrary({ page: 999 }).page).toBe(searchLibrary({}).pages);
  });

  it("gives every template its own name, logo and arrangement", () => {
    const refs = allTemplateRefs();
    const docs = refs.map((ref) => buildTemplate(ref));
    expect(new Set(docs.map((doc) => doc.brand.name)).size).toBe(refs.length);
    expect(new Set(docs.map((doc) => logoFile({ ...doc, style: docs[0].style }))).size).toBe(refs.length);
    // No pack's house brand leaks into a page that has its own name.
    const coffee = buildTemplate(parseTemplateSlug("saas-landing--coffee--cinematic")!);
    expect(JSON.stringify(coffee.content)).not.toContain("Ember Roasters");
    expect(renderPage(coffee)).toMatch(/<body class="ln\d lh\d /);
    // Landing pages of one kind and direction do not share one section order.
    const orders = new Set(docs.filter((doc) => doc.kind === "saas_landing" && doc.style.direction === "product").map((doc) => doc.sections.join()));
    expect(orders.size).toBeGreaterThan(3);
    // Rebuilding gives the same identity.
    expect(buildTemplate(refs[100])).toEqual(docs[100]);
    // A page without a seed still gets a mark, drawn from its name, and the standard arrangement.
    const plain = { ...coffee, brand: { name: "Cluj Keebs", tagline: "Keyboards" } };
    expect(renderPage(plain)).toContain('<svg class="logo');
    expect(renderPage(plain)).toContain("<body>");
  });
});
