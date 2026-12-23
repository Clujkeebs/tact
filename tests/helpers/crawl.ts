import { linksIn, type CrawledPage } from "./site-graph";

const locs = (xml: string) => [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);

/**
 * Fetches the sitemap index, every page in it and every page those link to. `reference` pages are sampled, because
 * there are about a thousand of them with one template.
 */
export async function crawl(origin: string, sampled = 12): Promise<{ sitemap: string[]; pages: CrawledPage[] }> {
  const get = async (url: string) => { const response = await fetch(url, { redirect: "follow" }); return { status: response.status, html: await response.text() }; };
  const index = locs((await get(`${origin}/sitemap.xml`)).html);
  const sitemap = (await Promise.all(index.map((url) => get(`${origin}${new URL(url).pathname}`)))).flatMap((file) => locs(file.html)).map((url) => new URL(url).pathname);
  const pages = new Map<string, CrawledPage>();
  const visit = async (paths: string[]) => { for (const path of paths) if (!pages.has(path)) pages.set(path, { path, ...(await get(origin + path)) }); };
  await visit([...new Set(sitemap)]);
  const next = [...new Set([...pages.values()].flatMap((page) => linksIn(page.html, origin)))].filter((path) => !/^\/api\//.test(path));
  const single = next.filter((path) => /^\/references\/[^/]+$/.test(path) && !pages.has(path));
  await visit([...next.filter((path) => !single.includes(path)), ...single.slice(0, sampled)]);
  return { sitemap, pages: [...pages.values()] };
}
