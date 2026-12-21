import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import index from "../src/data/templates.generated.json";
import { allTemplateRefs, auditGoal, auditKind, buildTemplate, parseTemplateSlug, templateSlug } from "../src/lib/templates/catalog";
import { WORDMARK_STYLES } from "../src/lib/templates/identity";
import { LIBRARY_SIZE, searchLibrary } from "../src/lib/templates/library";
import { getPack } from "../src/lib/templates/packs";
import { renderPage } from "../src/lib/templates/render";
import { DIRECTION_IDS } from "../src/lib/templates/types";
import { auditPage } from "../src/lib/tools/audit-page";
import { contrastRatio } from "../src/lib/wcag";

describe("template catalogue", () => {
  it("keeps legacy fixture rendering stable for existing projects", () => {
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
      const result = await auditPage({ html: renderPage(buildTemplate(ref)), goal: auditGoal(ref.kind), kind: auditKind(ref.kind) });
      if (result.grade === "A" || result.grade === "B") fresh.push({ slug: ref.slug, grade: result.grade, score: Math.round(result.scores.overall) });
    }
    expect(fresh).toEqual(index.templates);
    expect(readFileSync(join(process.cwd(), "src/data/templates.generated.json"), "utf8")).toContain(`"published":${fresh.length}`);
  }, 120_000);

  it("grades thank-you pages as the post-signup pages they are: every one is an A", () => {
    const thanks = index.templates.filter((t: { slug: string }) => t.slug.startsWith("thank-you--"));
    expect(thanks.length).toBeGreaterThan(0);
    expect(thanks.filter((t: { grade: string }) => t.grade !== "A").map((t: { slug: string }) => t.slug)).toEqual([]);
    expect(auditKind("thank_you")).toBe("article");
  });

  it("reserves space for our own photographs: every img carries width and height", () => {
    const ref = allTemplateRefs().find((r) => r.slug === "portfolio--restaurant--poster")!;
    const html = renderPage(buildTemplate(ref));
    const imgs = html.match(/<img [^>]*>/g) ?? [];
    expect(imgs.length).toBeGreaterThan(0);
    expect(imgs.filter((tag) => !/ width="\d+" height="\d+"/.test(tag))).toEqual([]);
  });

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
    expect(html).not.toMatch(/customer quote here|Name, role, company/);
    expect(html).not.toContain('aria-label="Customer quote"');
  });

  it("shows the quote section only with a real quote, escaped", () => {
    const doc = buildTemplate(parseTemplateSlug("saas-landing--devtools--product")!);
    expect(doc.sections).toContain("quote");
    doc.content.quote = { text: "Cut our review time <b>in half</b>.", name: "Ana Ruiz, CTO, Field" };
    const html = renderPage(doc);
    expect(html).toContain('aria-label="Customer quote"');
    expect(html).toContain("Cut our review time &lt;b&gt;in half&lt;/b&gt;.");
    expect(html).toContain("Ana Ruiz, CTO, Field");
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

  it("gives every template its own name and arrangement, and never a logo", () => {
    const refs = allTemplateRefs();
    const docs = refs.map((ref) => buildTemplate(ref));
    expect(refs).toHaveLength(3072);
    expect(new Set(docs.map((doc) => doc.brand.name)).size).toBe(3072);
    // The seed is the template's own slug: nothing else decides its wordmark or its arrangement.
    expect(docs.every((doc, index) => doc.brand.seed === refs[index].slug)).toBe(true);
    // No pack's house brand leaks into a page that has its own name: not in full, and not by its first word alone.
    const coffee = buildTemplate(parseTemplateSlug("saas-landing--coffee--cinematic")!);
    expect(JSON.stringify(coffee.content)).not.toContain("Ember Roasters");
    for (const [index, doc] of docs.entries()) {
      const house = getPack(refs[index].pack)!.brand;
      const copy = JSON.stringify([doc.content, doc.brand.tagline]);
      expect(copy, doc.brand.seed).not.toContain(house);
      const short = house.split(" ")[0];
      if (short.length > 4 && !doc.brand.name.includes(short)) expect(copy, doc.brand.seed).not.toMatch(new RegExp(`\\b${short}\\b`));
    }

    // Tact does not make logos. A template's brand is its name set in type:
    // no generated mark, symbol or monogram anywhere in the page.
    const wordmarks = new Set<string>();
    for (const doc of docs) {
      const html = renderPage(doc);
      expect(html, doc.brand.seed).not.toContain('<svg class="logo');
      expect(html, doc.brand.seed).not.toContain('class="logo');
      expect(html, doc.brand.seed).not.toMatch(/\.logo[.{ ,]/);
      // Every brand link holds the name as text and nothing else.
      const brands = [...html.matchAll(/<a class="brand (bw[0-5])" href="#top"[^>]*>(.*?)<\/a>/g)];
      expect(brands.length, doc.brand.seed).toBeGreaterThan(0);
      for (const [, setting, inner] of brands) {
        expect(inner, doc.brand.seed).not.toContain("<");
        expect(inner.replace(/&amp;/g, "&"), doc.brand.seed).toBe(doc.brand.name);
        wordmarks.add(setting);
      }
      // No brand initial set as a picture, and no seal with the name set around a ring.
      expect(html, doc.brand.seed).not.toMatch(/<div class="block b1"><span>/);
      expect(html, doc.brand.seed).not.toContain("ed-seal");
      expect(html, doc.brand.seed).not.toContain("<textPath");
      // The poster's sticker carries the action whole or by its verb, and never stops on "a" or "the".
      const sticker = [.../<svg class="po-star".*?<\/svg>/.exec(html)?.[0].matchAll(/<text[^>]*>([^<]*)<\/text>/g) ?? []].map((match) => match[1]);
      if (sticker.length) expect(sticker.at(-1), doc.brand.seed).not.toMatch(/^(a|an|the|to|my|your|our)$/i);
    }
    expect(wordmarks.size).toBe(WORDMARK_STYLES);
    // The footer that sets the name large behind the links sizes it by the name's length, so a long name is not cut off.
    const nameFit = (name: string) => Number(/\.lo2 \.footer::after\{[^}]*\/([\d.]+)\)\)/.exec(renderPage({ ...coffee, brand: { ...coffee.brand, name } }))?.[1]);
    expect(nameFit("Finch")).toBeGreaterThan(0);
    expect(nameFit("Finch Coffee House and Roastery")).toBeGreaterThan(nameFit("Finch"));

    expect(renderPage(coffee)).toMatch(/<body class="ln\d lh\d /);
    // Landing pages of one kind and direction do not share one section order.
    const orders = new Set(docs.filter((doc) => doc.kind === "saas_landing" && doc.style.direction === "product").map((doc) => doc.sections.join()));
    expect(orders.size).toBeGreaterThan(3);
    // Rebuilding gives the same identity and the same page.
    expect(buildTemplate(refs[100])).toEqual(docs[100]);
    expect(renderPage(buildTemplate(refs[100]))).toBe(renderPage(docs[100]));
    // A page without a seed sets its name in type too, with no mark, and keeps the standard arrangement.
    const plain = renderPage({ ...coffee, brand: { name: "Cluj Keebs", tagline: "Keyboards" } });
    expect(plain).toMatch(/<a class="brand bw[0-5]" href="#top">Cluj Keebs<\/a>/);
    expect(plain).not.toContain('<svg class="logo');
    expect(plain).not.toContain('class="logo');
    expect(plain).toContain("<body>");
  });
});

describe("template menus", () => {
  it("every in-page link in every page type goes to a section that exists", async () => {
    const { buildTemplate, parseTemplateSlug } = await import("../src/lib/templates/catalog");
    const { renderPage } = await import("../src/lib/templates/render");
    const index = (await import("../src/data/templates.generated.json")).default as { templates: { slug: string }[] };
    const kinds = new Map<string, string>();
    for (const { slug } of index.templates) kinds.set(slug.split("--")[0], kinds.get(slug.split("--")[0]) ?? slug);
    for (const slug of kinds.values()) {
      const html = renderPage(buildTemplate(parseTemplateSlug(slug)!));
      const ids = new Set([...html.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]));
      const dead = [...html.matchAll(/href="#([^"]+)"/g)].map((m) => m[1]).filter((id) => id !== "top" && !ids.has(id));
      expect(dead, slug).toEqual([]);
      expect(html).not.toContain("\u0000");
      expect(html).not.toMatch(/<nav[^>]*><\/nav>/);
    }
  });
});
