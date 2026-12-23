import { describe, expect, it } from "vitest";
import { linksIn, siteProblems, type CrawledPage } from "./helpers/site-graph";

const origin = "https://site.test";
const page = (path: string, links: string[], change: (html: string) => string = (html) => html): CrawledPage => ({
  path, status: 200,
  html: change(`<html><head><title>Title of ${path}</title><meta name="description" content="About ${path}"/><link rel="canonical" href="${origin}${path}"/></head><body><main><h1>${path}</h1>${links.map((href) => `<a href="${href}">to</a>`).join("")}</main><footer><a href="/terms">Terms</a></footer></body></html>`),
});
const good = () => [page("/", ["/a", "/b?x=1#y"]), page("/a", ["/"]), page("/b", ["/a"]), page("/terms", ["/"])];
const run = (pages: CrawledPage[], sitemap = ["/", "/a", "/b", "/terms"]) => siteProblems({ origin, sitemap, pages, footerOnly: ["/terms"] });
const swap = (pages: CrawledPage[], next: CrawledPage) => pages.map((entry) => (entry.path === next.path ? next : entry));

describe("site graph check", () => {
  it("passes a site with nothing wrong", () => expect(run(good())).toEqual([]));

  it.each([
    ["an orphan", swap(good(), page("/", ["/a"])), "/b", /orphan/],
    ["a page only the footer links to", swap(good(), page("/", ["/b"])).map((entry) => (entry.path === "/b" ? page("/b", []) : entry)), "/a", /orphan/],
    ["a duplicate title", swap(good(), page("/b", ["/a"], (html) => html.replace("Title of /b", "Title of /a"))), "/b", /same title as \/a/],
    ["a duplicate description", swap(good(), page("/b", ["/a"], (html) => html.replace("About /b", "About /a"))), "/b", /same description as \/a/],
    ["a missing canonical", swap(good(), page("/a", ["/"], (html) => html.replace(/<link[^>]*>/, ""))), "/a", /no canonical/],
    ["a canonical to another page", swap(good(), page("/a", ["/"], (html) => html.replace(`${origin}/a"`, `${origin}/b"`))), "/a", /canonical points at/],
    ["a noindexed page in the sitemap", swap(good(), page("/a", ["/"], (html) => html.replace("</head>", '<meta name="robots" content="noindex, follow"/></head>'))), "/a", /noindex/],
    ["an image without alt text", swap(good(), page("/a", ["/"], (html) => html.replace("</main>", '<img src="/x.png"/></main>'))), "/a", /alt text/],
    ["two h1 headings", swap(good(), page("/a", ["/"], (html) => html.replace("</main>", "<h1>two</h1></main>"))), "/a", /2 h1/],
    ["a listed page that is gone", good().filter((entry) => entry.path !== "/terms"), "/terms", /answers nothing/],
    ["a broken link", [...swap(good(), page("/a", ["/", "/gone"])), { path: "/gone", status: 404, html: "" }], "/a", /broken link to \/gone/],
  ] as const)("finds %s", (_, pages, path, problem) => {
    expect(run([...pages])).toEqual(expect.arrayContaining([{ path, problem: expect.stringMatching(problem) }]));
  });

  it("reads links the way a crawler does", () => {
    expect(linksIn('<main><a href="/a?q=1">a</a><a href="https://other.test/x">x</a><a href="#top">t</a><a href="mailto:a@b.c">m</a></main>', origin)).toEqual(["/a"]);
  });
});
