import { describe, expect, it } from "vitest";
import { sites } from "../src/lib/design-references";
import { BUTTONS, HEADING_SIZES, HEADINGS_BY_SIZE, median } from "../src/lib/reference-findings";
import { EDITED, heldBack, MIN_OWN_WORDS, ownWords, referenceIndexable, referenceUpdated } from "../src/lib/reference-index";
import { PAGE_SEO } from "../src/lib/seo";
import sitemap, { sitemapIndexXml, sitemapXml } from "../src/lib/sitemap";
import { generateMetadata } from "../src/app/references/[slug]/page";

const direct = sites.find((site) => "observed" in site && !heldBack(site).includes("no-evidence"))!;
const adapted = sites.find((site) => "reported" in site)!;

describe("which reference pages may be indexed", () => {
  it("never lets an adapted guide in, even when it is long and edited", () => {
    const long = { ...adapted, proposal: { ...adapted.proposal, adapt: "word ".repeat(400) } } as typeof adapted;
    expect(heldBack(long, new Map([[long.slug, "2026-12-23"]]))).toContain("adapted-guide");
  });

  it("needs evidence, a dated edit and enough words of its own, all at once", () => {
    const edited = new Map([[direct.slug, "2026-12-23"]]);
    const long = { ...direct, proposal: { ...direct.proposal, adapt: "word ".repeat(MIN_OWN_WORDS) } } as typeof direct;
    expect(heldBack(direct, edited)).toEqual(["too-short"]);
    expect(heldBack(long)).toEqual(["not-edited"]);
    expect(referenceIndexable(long, edited)).toBe(true);
    expect(referenceUpdated(long, edited)).toBe("2026-12-23");
    expect(ownWords(direct)).toBeLessThan(MIN_OWN_WORDS);
  });

  it("names only real pages in the edited list and never opens many at once", () => {
    for (const slug of EDITED.keys()) expect(sites.some((site) => site.slug === slug), slug).toBe(true);
    expect(EDITED.size).toBeLessThanOrEqual(20);
  });

  it("gives a held back page noindex, follow and leaves it out of the sitemap", async () => {
    const listed = new Set(sitemap().map((entry) => entry.path));
    for (const site of [direct, adapted]) {
      const meta = await generateMetadata({ params: Promise.resolve({ slug: site.slug }) });
      expect(meta.robots).toEqual({ index: false, follow: true });
      expect(listed.has(`/references/${site.slug}`)).toBe(false);
    }
  });
});

describe("sitemap files", () => {
  it("lists four files in an index, each valid and dated from content", () => {
    const index = sitemapIndexXml();
    expect(index.match(/<sitemap>/g)).toHaveLength(4);
    const today = new Date().toISOString().slice(0, 10);
    for (const entry of sitemap()) expect(entry.lastModified, entry.path).toMatch(/^2026-|^20\d\d-/);
    expect(sitemap().every((entry) => entry.lastModified <= (today > "2026-12-23" ? today : "2026-12-23"))).toBe(true);
    expect(new Set(sitemap().map((entry) => entry.lastModified)).size).toBeGreaterThan(5);
    for (const xml of [index, sitemapXml("pages"), sitemapXml("blog")]) expect(xml).not.toMatch(/priority|changefreq/);
  });
});

describe("numbers on the topic pages", () => {
  it("matches the counts in the titles and descriptions", () => {
    expect(PAGE_SEO.referenceButtons.title).toContain(`${BUTTONS.sites} real sites`);
    expect(PAGE_SEO.referenceButtons.description).toContain(`${BUTTONS.actions} main buttons`);
    expect(PAGE_SEO.referenceHeadings.title).toContain(`${HEADING_SIZES.sites} real sites`);
    expect(PAGE_SEO.referenceHeadings.description).toContain(`from ${HEADING_SIZES.desktop.median}px to ${HEADING_SIZES.phone.median}px`);
    // The page says a heading of 72px or more usually halves, and a small one stays as it is.
    expect(HEADINGS_BY_SIZE.at(-1)!.kept).toBeCloseTo(0.5, 1);
    expect(HEADINGS_BY_SIZE[0].kept).toBe(1);
    expect(median([3, 1, 2])).toBe(2);
    expect(median([1, 2, 3, 4])).toBe(2.5);
  });
});
