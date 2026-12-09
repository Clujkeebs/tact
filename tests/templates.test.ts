import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import index from "../src/data/templates.generated.json";
import { allTemplateRefs, auditGoal, buildTemplate, parseTemplateSlug, templateSlug } from "../src/lib/templates/catalog";
import { LIBRARY_SIZE, searchLibrary } from "../src/lib/templates/library";
import { renderPage } from "../src/lib/templates/render";
import { auditPage } from "../src/lib/tools/audit-page";
import { contrastRatio } from "../src/lib/wcag";

describe("template catalogue", () => {
  it("publishes more than 1,000 templates, all graded A or B", () => {
    expect(LIBRARY_SIZE).toBeGreaterThanOrEqual(1000);
    expect(index.templates.every((entry) => entry.grade === "A" || entry.grade === "B")).toBe(true);
    expect(new Set(index.templates.map((entry) => entry.slug)).size).toBe(index.templates.length);
  });

  it("round-trips slugs and rejects unknown ones", () => {
    expect(parseTemplateSlug(templateSlug("saas_landing", "coffee", "bold"))).toMatchObject({ kind: "saas_landing", pack: "coffee", style: "bold" });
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
    const doc = buildTemplate(parseTemplateSlug("saas-landing--devtools--signature")!);
    doc.content.headline = '<img src=x onerror=alert(1)>"';
    const html = renderPage(doc);
    expect(html).not.toContain("<img src=x");
    expect(html).toContain("&lt;img src=x onerror=alert(1)&gt;&quot;");
    expect(html).not.toMatch(/<script/i);
    expect(html).toContain("Add a real customer quote here");
  });

  it("filters and paginates the library", () => {
    const coffee = searchLibrary({ industry: "coffee" });
    expect(coffee.total).toBe(48);
    expect(searchLibrary({ kind: "pricing", style: "bold" }).total).toBe(24);
    expect(searchLibrary({ q: "northwind" }).total).toBe(48);
    expect(searchLibrary({ page: 999 }).page).toBe(searchLibrary({}).pages);
  });
});
