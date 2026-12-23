import { beforeEach, describe, expect, it } from "vitest";
import sitemap from "../src/lib/sitemap";
import { ANSWERS, getAnswer } from "../src/content/answers";
import { getPost } from "../src/content/blog";
import { COMPARISONS, getComparison } from "../src/content/comparisons";
import { fillOrigin, guidePath, guideText, ORIGIN_TOKEN, type GuidePage } from "../src/content/guides";
import { SEO_PAGES, seoPath } from "../src/content/seo-pages";
import { PLANS, PLAN_ORDER } from "../src/lib/plans";
import { PAGE_SEO } from "../src/lib/seo";
import { TOOL_NAMES } from "../src/lib/tools";
import { WORKSPACE_TOOL_NAMES } from "../src/lib/mcp/workspace-catalogue";

const ALL: GuidePage[] = [...ANSWERS, ...COMPARISONS];

/** Sections of /docs that content may deep-link to. */
const DOCS_ANCHORS = new Set([
  "authentication",
  "mcp",
  "prompts",
  "oauth",
  "memory",
  "ci-gate",
  "responses",
  "discovery",
  "errors",
  "limits",
  ...TOOL_NAMES,
]);

const STATIC_ROUTES = new Set(
  Object.values(PAGE_SEO)
    .filter((page) => !("noindex" in page && page.noindex))
    .map((page) => page.path),
);

function routeExists(href: string): boolean {
  const [path, anchor] = href.split("#");
  if (path === "/docs") return anchor === undefined || DOCS_ANCHORS.has(anchor);
  if (STATIC_ROUTES.has(path)) return true;
  if (path.startsWith("/blog/")) return Boolean(getPost(path.slice("/blog/".length)));
  if (path.startsWith("/answers/")) return Boolean(getAnswer(path.slice("/answers/".length)));
  if (path.startsWith("/compare/")) return Boolean(getComparison(path.slice("/compare/".length)));
  return SEO_PAGES.some((page) => seoPath(page.slug) === path);
}

function sentenceCount(text: string): number {
  return text.split(/(?<=[.?!])\s+(?=[A-Z])/).length;
}

describe("answer and comparison content", () => {
  beforeEach(() => {
    process.env.NEXT_PUBLIC_APP_URL = "https://tact.test";
  });

  it("has at least twelve answers and five comparisons", () => {
    expect(ANSWERS.length).toBeGreaterThanOrEqual(12);
    expect(COMPARISONS.length).toBeGreaterThanOrEqual(5);
    for (const page of ANSWERS) expect(page.kind).toBe("answer");
    for (const page of COMPARISONS) expect(page.kind).toBe("compare");
  });

  it("has unique slugs, questions, titles and descriptions", () => {
    for (const field of ["slug", "question", "title", "description", "answer"] as const) {
      const values = ALL.map((page) => page[field]);
      expect(new Set(values).size, field).toBe(values.length);
    }
    for (const page of ALL) {
      expect(page.slug, page.slug).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
      expect(guidePath(page)).toBe(`${page.kind === "answer" ? "/answers" : "/compare"}/${page.slug}`);
    }
  });

  it("keeps titles and descriptions inside search result lengths", () => {
    for (const page of ALL) {
      expect(page.title.length, `${page.slug} title`).toBeGreaterThanOrEqual(30);
      expect(page.title.length, `${page.slug} title`).toBeLessThanOrEqual(62);
      expect(page.description.length, `${page.slug} description`).toBeGreaterThanOrEqual(110);
      expect(page.description.length, `${page.slug} description`).toBeLessThanOrEqual(175);
    }
  });

  it("answers the question in the first two sentences", () => {
    for (const page of ALL) {
      expect(page.question.endsWith("?"), page.slug).toBe(true);
      expect(sentenceCount(page.answer), `${page.slug} answer sentences`).toBeLessThanOrEqual(3);
      expect(page.answer.length, `${page.slug} answer`).toBeGreaterThanOrEqual(150);
      expect(page.answer.length, `${page.slug} answer`).toBeLessThanOrEqual(480);
    }
  });

  it("expands every page with sections, a table and a FAQ", () => {
    for (const page of ALL) {
      expect(page.sections.length, page.slug).toBeGreaterThanOrEqual(2);
      expect(
        page.sections.some((section) => (section.steps?.length ?? 0) >= 3 || (section.bullets?.length ?? 0) >= 3),
        `${page.slug} needs steps or a list`,
      ).toBe(true);
      expect(page.table.columns.length, page.slug).toBeGreaterThanOrEqual(2);
      expect(page.table.rows.length, page.slug).toBeGreaterThanOrEqual(4);
      for (const row of page.table.rows) expect(row.length, `${page.slug} table row`).toBe(page.table.columns.length);
      expect(page.faqs.length, page.slug).toBeGreaterThanOrEqual(3);
      expect(new Set(page.faqs.map((faq) => faq.q)).size, page.slug).toBe(page.faqs.length);
      for (const faq of page.faqs) {
        expect(faq.q.endsWith("?"), `${page.slug}: ${faq.q}`).toBe(true);
        expect(faq.a.length, `${page.slug}: ${faq.q}`).toBeGreaterThan(40);
      }
      const headings = page.sections.map((section) => section.heading);
      expect(new Set(headings).size, page.slug).toBe(headings.length);
    }
  });

  it("says once how Tact helps, and keeps the general advice product-neutral on answer pages", () => {
    for (const page of ALL) {
      expect(page.tact, page.slug).toContain("Tact");
      expect(page.tact.length, page.slug).toBeGreaterThan(120);
    }
    for (const page of ANSWERS) {
      const general = page.sections.flatMap((section) => [
        section.heading,
        ...section.paragraphs,
        ...(section.steps ?? []),
        ...(section.bullets ?? []),
      ]);
      for (const text of [page.answer, ...general, ...page.table.rows.flat()]) {
        expect(text, `${page.slug} mentions the product outside its Tact section`).not.toMatch(/\bTact\b/);
      }
    }
  });

  it("only names tools that exist", () => {
    const known = new Set<string>([...TOOL_NAMES, ...WORKSPACE_TOOL_NAMES]);
    for (const page of ALL) {
      const mentioned = guideText(page).join(" ").match(/\b[a-z]+(?:_[a-z]+)+\b/g) ?? [];
      for (const name of mentioned) {
        if (name === "base_color") continue; // a pick_colors input, not a tool
        expect(known.has(name), `${page.slug} names unknown tool ${name}`).toBe(true);
      }
    }
  });

  it("uses plain punctuation and makes no rating, award or testimonial claims", () => {
    for (const page of ALL) {
      for (const text of guideText(page)) {
        expect(text, page.slug).not.toMatch(/[—–]/);
        expect(text, page.slug).not.toMatch(/\b\d+(\.\d+)?\s?(stars?|out of 5)\b/i);
        expect(text, page.slug).not.toMatch(/award-winning|trusted by|best-in-class|world-class|revolutionary|#1/i);
      }
    }
  });

  it("quotes no price that the plans do not charge", () => {
    const prices = new Set(PLAN_ORDER.map((id) => `$${PLANS[id].priceMonthly}`));
    for (const page of ALL) {
      for (const amount of guideText(page).join(" ").match(/\$\d+(\.\d+)?/g) ?? []) {
        expect(prices.has(amount), `${page.slug} quotes ${amount}`).toBe(true);
      }
    }
  });

  it("resolves every related page and internal link", () => {
    for (const page of ALL) {
      const lookup = page.kind === "answer" ? getAnswer : getComparison;
      expect(page.related.length, page.slug).toBeGreaterThanOrEqual(2);
      expect(page.related, page.slug).not.toContain(page.slug);
      for (const slug of page.related) expect(lookup(slug), `${page.slug} → ${slug}`).toBeDefined();
      expect(page.links.length, page.slug).toBeGreaterThanOrEqual(2);
      for (const link of page.links) expect(routeExists(link.href), `${page.slug} → ${link.href}`).toBe(true);
    }
  });

  it("links answers and comparisons to each other", () => {
    const fromAnswers = ANSWERS.flatMap((page) => page.links).filter((link) => link.href.startsWith("/compare/"));
    const fromComparisons = COMPARISONS.flatMap((page) => page.links).filter((link) => link.href.startsWith("/answers/"));
    expect(fromAnswers.length).toBeGreaterThanOrEqual(3);
    expect(fromComparisons.length).toBeGreaterThanOrEqual(3);
  });

  it("fills the deployment origin into setup commands", () => {
    const raw = JSON.stringify(ALL);
    expect(raw).toContain(ORIGIN_TOKEN);
    expect(raw).not.toMatch(/tactmcp\.com|localhost/);
    const filled = JSON.stringify(fillOrigin(ALL, "https://tact.test/"));
    expect(filled).not.toContain(ORIGIN_TOKEN);
    expect(filled).toContain("https://tact.test/mcp");
  });

  it("has valid dates", () => {
    for (const page of ALL) {
      expect(Number.isNaN(Date.parse(`${page.date}T00:00:00Z`)), page.slug).toBe(false);
      if (page.updated) expect(page.updated >= page.date, page.slug).toBe(true);
    }
  });

  it("puts every page and both hubs in the sitemap exactly once", () => {
    const urls = sitemap().map((entry) => entry.url);
    for (const hub of ["/answers", "/compare"]) {
      expect(urls.filter((url) => url === `https://tact.test${hub}`)).toHaveLength(1);
    }
    for (const page of ALL) {
      expect(urls.filter((url) => url === `https://tact.test${guidePath(page)}`), page.slug).toHaveLength(1);
    }
  });
});
