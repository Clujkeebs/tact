import type { CheerioAPI } from "cheerio";
import { z } from "zod";

export const CanonicalUrl = z.string().max(2048).refine(value => {
  try {
    const url = new URL(value);
    return /^https?:\/\//i.test(value) && !url.username && !url.password && !value.includes("#") && !/[\s<>"\\]/.test(value);
  } catch { return false; }
}, "Use an absolute HTTP(S) URL without credentials or a fragment.");

export const DiscoveryPlan = z.object({
  robots: z.enum(["index,follow", "noindex"]),
  canonical_url: z.string().nullable(),
  schema_type: z.string().nullable(),
  seo: z.string(), aeo: z.string(), geo: z.string(),
});

export function discoveryPlan(type: string, canonical?: string): z.infer<typeof DiscoveryPlan> {
  if (["dashboard", "checkout", "thank_you"].includes(type)) {
    return {
      robots: "noindex", canonical_url: null, schema_type: null,
      seo: "Keep this transactional page out of the sitemap. Enforce access controls separately.",
      aeo: "Put public help on a separate help page.", geo: "Keep personal and order data out of public markup.",
    };
  }
  const types: Record<string, string> = { blog_post: "BlogPosting", docs: "TechArticle", changelog: "CollectionPage", about: "AboutPage" };
  const questions: Record<string, string> = {
    pricing: "What does each tier cost and what limits apply?",
    changelog: "What changed, when, and what should an existing user do?",
    docs: "How do I complete the task and verify it worked?",
    blog_post: "What is the main answer and when does it apply?",
    waitlist: "What am I joining and what happens after I sign up?",
  };
  return {
    robots: "index,follow", canonical_url: canonical ?? null, schema_type: types[type] ?? "WebPage",
    seo: "Set a unique title, description and absolute canonical URL. Use that URL in social tags, internal links and the sitemap.",
    aeo: `Answer this in the first visible paragraph. ${questions[type] ?? "Who is this for and what can they do here?"}`,
    geo: "Link original evidence beside claims. Show the author and date when known. Keep JSON-LD consistent with visible text and link related guides and release notes.",
  };
}

export const DiscoveryAudit = z.object({
  seo: z.object({ canonical: z.string().nullable(), noindex: z.boolean(), nosnippet: z.boolean() }),
  aeo: z.object({ question_answers: z.number(), lead_paragraph: z.boolean() }),
  geo: z.object({ linked_references: z.number(), byline: z.boolean(), dated: z.boolean(), schema_types: z.array(z.string()), malformed_jsonld: z.number() }),
  actions: z.array(z.string()),
});

/** Observable HTML signals only. Crawl access, indexing and citation require external verification. */
export function auditDiscovery($: CheerioAPI): z.infer<typeof DiscoveryAudit> {
  const links = $('head link[rel~="canonical" i]');
  const canonical = CanonicalUrl.safeParse(links.first().attr("href"));
  const robots = $('head meta[name="robots" i],head meta[name="googlebot" i]').map((_, el) => $(el).attr("content") ?? "").get().join(",").toLowerCase();
  const noindex = /\b(noindex|none)\b/.test(robots);
  const nosnippet = /\bnosnippet\b|\bmax-snippet:\s*0\b/.test(robots);
  let malformed = 0;
  const types = new Set<string>();
  $('script[type="application/ld+json" i]').each((_, el) => {
    try {
      const root = JSON.parse($(el).text());
      const nodes = Array.isArray(root) ? root : [root, ...(Array.isArray(root?.["@graph"]) ? root["@graph"] : [])];
      for (const node of nodes) {
        for (const name of [node?.["@type"]].flat()) if (typeof name === "string" && name.length <= 80 && types.size < 12) types.add(name);
      }
    } catch { malformed++; }
  });
  // React can send a busy placeholder followed by the complete main in a
  // streamed segment. Prefer visible content, then that specific replacement.
  const mains = $("main").not('[aria-busy="true"]');
  const visible = mains.filter((_, el) => !$(el).closest('[hidden],[aria-hidden="true"],template').length);
  const streamed = mains.filter((_, el) => {
    const parent = $(el).closest('[hidden],[aria-hidden="true"],template');
    return parent.is('div[hidden][id^="S:"]') && !parent.parents('[hidden],[aria-hidden="true"],template').length;
  });
  const content = visible.length ? visible : $('main[aria-busy="true"]').length && streamed.length ? streamed : $("body");
  const main = content.first().clone();
  main.find('script,style,template,noscript,nav,footer,[hidden],[aria-hidden="true"]').remove();
  const questions = main.find("h1,h2,h3,summary").filter((_, el) => /\?\s*$/.test($(el).text()) && !!$(el).next("p,ul,ol").text().trim()).length;
  const lead = !!main.find("h1").first().next("p").text().trim();
  const references = new Set(main.find("p a[href],blockquote[cite],cite a[href],li a[href]").map((_, el) => $(el).attr("href") || $(el).attr("cite") || "").get().filter(url => /^https?:\/\//i.test(url)));
  const actions: string[] = [];
  if (noindex) actions.push("Confirm the noindex directive is intentional before sharing this page for search.");
  if (nosnippet) actions.push("Check the snippet restriction if you want search engines to show excerpts.");
  if (!noindex && (!canonical.success || links.length !== 1)) actions.push("Provide exactly one absolute canonical link in the head.");
  if (malformed) actions.push("Repair invalid JSON in the JSON-LD blocks.");
  if (!noindex && !questions && !lead) actions.push("Put a direct answer in a paragraph after a heading.");
  if (!noindex && !references.size) actions.push("Where the page makes factual claims, link the original evidence beside them.");
  return {
    seo: { canonical: canonical.success ? canonical.data : null, noindex, nosnippet },
    aeo: { question_answers: questions, lead_paragraph: lead },
    geo: { linked_references: references.size, byline: !!main.find('[rel~="author"],[itemprop="author"]').text().trim(), dated: !!main.find("time[datetime]").length, schema_types: [...types], malformed_jsonld: malformed },
    actions,
  };
}
