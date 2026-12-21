import { expect, it } from "vitest";
import { sites, reviewSites } from "../src/lib/design-references";
import sitemap from "../src/app/sitemap";
import { GET as retired } from "../src/app/api/v1/templates/route";

it("counts canonical sites once, excludes copies, unreviewed rights and asset payloads", () => {
  const first = sites[0];
  expect(sites.length).toBeGreaterThanOrEqual(8);
  expect(new Set(sites.map(site=>site.industry)).size).toBeGreaterThanOrEqual(6);
  expect(() => reviewSites([first, {...sites[1], source:"https://apple.com/another-launch"}])).toThrow();
  expect(() => reviewSites([first, {...sites[1], canonical:"news.apple.com", source:"https://news.apple.com/"}])).toThrow();
  expect(() => reviewSites([{ ...first, source: "http://example.test/" }])).toThrow();
  expect(() => reviewSites([{ ...first, rights: "unknown" }])).toThrow();
  expect(() => reviewSites([{ ...first, screenshot: "example.png" }])).toThrow();
  expect(() => reviewSites([first, {...sites[1], adapt:first.adapt}])).toThrow();
});

it("indexes reviewed sources only and retires generated API listings", async () => {
  const urls = sitemap().map(page => new URL(page.url).pathname);
  expect(urls.filter(path=>path.startsWith("/templates"))).toHaveLength(0);
  expect(urls.filter(path=>path.startsWith("/references/"))).toHaveLength(sites.length);
  for (const s of sites) expect(urls).toContain("/references/" + s.slug);
  expect(retired().status).toBe(410);
  expect(await retired().json()).not.toHaveProperty("templates");
});
