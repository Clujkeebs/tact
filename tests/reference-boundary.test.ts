import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import gallery from "../src/app/references/page";
import sitemap from "../src/lib/sitemap";

vi.mock("@/lib/reference-screens", () => ({referenceRecords:[]}));
vi.mock("@/lib/auth/server", () => ({ getSessionUser: async () => null }));
vi.mock("@/components/site-nav", () => ({ SiteNav: () => null }));
vi.mock("@/components/site-footer", () => ({ SiteFooter: () => null }));
vi.mock("@/components/reference-study", () => ({ ReferenceStudy: () => null }));
// Test routing at the milestone without putting synthetic entries in the registry.
vi.mock("@/lib/design-references", () => ({
  directCount: 1000,
  sites: Array.from({length:1000}, (_,i) => ({
    source:"https://sample-"+i+".invalid/", slug:"fixture-"+i, name:"Sample "+i, screen:"Test", industry:"Test",
    canonical:"sample-"+i+".invalid", aliases:[], checked:"2026-01-01", observed:{type:""}, proposal:{flow:[]},
  })),
}));

it("leaves unedited details out of the sitemap and still reaches the thousandth through deep shuffled pagination", async () => {
  expect(sitemap().filter(item => item.path.startsWith("/references/fixture-"))).toHaveLength(0);
  const urls = Array.from({length:1000}, (_,i) => "/references/fixture-" + i);
  const page = async (n:number,seed="") => renderToStaticMarkup(await gallery({
    searchParams:Promise.resolve({collection:"notes",page:String(n),seed}),
  }));
  const links = (html:string) => [...html.matchAll(/href="(\/references\/fixture-\d+)"/g)].map(m=>m[1]);
  const last = await page(43);
  expect(last).toContain("All studies (1000)");
  expect(last).toContain("Showing 16 of 1000 sites");
  expect(last).toContain("Page 42 of 42");
  expect(links(last)).toEqual(urls.slice(-16));
  const all:string[] = [];
  for (let i=1;i<=42;i++) {
    const html = await page(i,"828123");
    const cards = links(html);
    expect(cards).toHaveLength(i===42?16:24);
    expect(html).toContain("seed=828123");
    all.push(...cards);
  }
  expect(all).not.toEqual(urls);
  expect(new Set(all)).toEqual(new Set(urls));
});

it("gives crawlers one address for each page of the library", async () => {
  const html = renderToStaticMarkup(await gallery({searchParams:Promise.resolve({collection:"notes"})}));
  const next = [...html.matchAll(/href="([^"]+)"[^>]*>Next</g)].map(m=>m[1].replaceAll("&amp;","&"));
  expect(next).toEqual(["/references?collection=notes&page=2"]);
  expect(html).not.toMatch(/[?&](visit|seed)=/);
  const second = renderToStaticMarkup(await gallery({searchParams:Promise.resolve({collection:"notes",page:"2"})}));
  expect(second).toMatch(/href="\/references\?collection=notes"[^>]*>Previous</);
});
