/** Reads a set of rendered pages the way a crawler does, and says what would stop one being found or indexed. */
export interface CrawledPage { path: string; status: number; html: string }
export interface SiteProblem { path: string; problem: string }

const attr = (tag: string, name: string) => tag.match(new RegExp(`\\s${name}="([^"]*)"`, "i"))?.[1];
const tags = (html: string, name: string) => html.match(new RegExp(`<${name}\\b[^>]*>`, "gi")) ?? [];
const text = (html: string) => html.replace(/<[^>]*>/g, " ").replace(/&amp;/g, "&").replace(/&#x27;/g, "'").replace(/\s+/g, " ").trim();

/** Same-site paths a page links to, without query or hash. `scope` "main" leaves out the header and footer. */
export function linksIn(html: string, origin: string, scope: "page" | "main" = "page"): string[] {
  const part = scope === "main" ? (html.match(/<main\b[\s\S]*<\/main>/i)?.[0] ?? "") : html;
  const paths = tags(part.replace(/<script\b[\s\S]*?<\/script>/gi, ""), "a").flatMap((tag) => {
    const href = attr(tag, "href")?.replace(/&amp;/g, "&");
    if (!href || /^(?:#|mailto:|tel:|javascript:)/i.test(href)) return [];
    const url = new URL(href, origin);
    return url.origin === origin ? [url.pathname] : [];
  });
  return [...new Set(paths)];
}

const HOME_LEVEL = new Set(["/"]);

/**
 * `sitemap` holds the listed paths, `pages` every page that was fetched. A listed page needs a link from another
 * page's own content. The footer alone does not count, except for the pages in `footerOnly`.
 */
export function siteProblems(input: { origin: string; sitemap: string[]; pages: CrawledPage[]; footerOnly?: string[] }): SiteProblem[] {
  const { origin, sitemap, pages } = input;
  const footerOnly = new Set(input.footerOnly ?? []);
  const problems: SiteProblem[] = [];
  const add = (path: string, problem: string) => problems.push({ path, problem });
  const byPath = new Map(pages.map((page) => [page.path, page]));
  const linkedInBody = new Set(pages.flatMap((page) => linksIn(page.html, origin, "main").filter((path) => path !== page.path)));
  const linkedAnywhere = new Set(pages.flatMap((page) => linksIn(page.html, origin).filter((path) => path !== page.path)));
  const titles = new Map<string, string>();
  const descriptions = new Map<string, string>();

  for (const path of new Set(sitemap.filter((entry, index) => sitemap.indexOf(entry) !== index))) add(path, "listed twice in the sitemap");
  for (const path of new Set(sitemap)) {
    const page = byPath.get(path);
    if (!page || page.status !== 200) { add(path, `in the sitemap but answers ${page?.status ?? "nothing"}`); continue; }
    const { html } = page;
    const metas = tags(html, "meta");
    const meta = (name: string) => metas.filter((tag) => attr(tag, "name") === name).map((tag) => attr(tag, "content") ?? "");

    if (meta("robots").some((value) => /noindex/i.test(value))) add(path, "noindex and in the sitemap");
    const canonicals = tags(html, "link").filter((tag) => attr(tag, "rel") === "canonical").map((tag) => attr(tag, "href") ?? "");
    if (canonicals.length !== 1) add(path, canonicals.length ? "more than one canonical" : "no canonical");
    else if (new URL(canonicals[0], origin).href !== new URL(path, origin).href) add(path, `canonical points at ${canonicals[0]}`);

    const title = text(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "");
    if (!title) add(path, "no title");
    else if (titles.has(title)) add(path, `same title as ${titles.get(title)}`);
    else titles.set(title, path);
    const description = meta("description")[0] ?? "";
    if (!description) add(path, "no description");
    else if (descriptions.has(description)) add(path, `same description as ${descriptions.get(description)}`);
    else descriptions.set(description, path);

    const h1 = tags(html, "h1").length;
    if (h1 !== 1) add(path, `${h1} h1 headings`);
    for (const image of tags(html, "img")) if (attr(image, "alt") === undefined) add(path, `image without alt text: ${attr(image, "src")?.slice(0, 80)}`);
    for (const block of html.match(/<script[^>]*application\/ld\+json[^>]*>[\s\S]*?<\/script>/gi) ?? []) {
      try { JSON.parse(block.replace(/^<script[^>]*>|<\/script>$/gi, "")); } catch { add(path, "structured data is not valid JSON"); }
    }
    if (!HOME_LEVEL.has(path) && !(footerOnly.has(path) ? linkedAnywhere : linkedInBody).has(path)) add(path, "orphan: no other page links to it");
  }
  for (const page of pages) {
    if (page.status !== 200) continue;
    for (const target of linksIn(page.html, origin)) {
      const found = byPath.get(target);
      if (found && found.status >= 400) add(page.path, `broken link to ${target} (${found.status})`);
    }
  }
  return problems;
}
