import { z } from "zod";
import { AUDIT_GRADES, AuditSeverity, toPageUrl } from "./schemas";

/**
 * The contract of audit_seo. The rules live in audit-seo.ts; everything an
 * agent can send or will get back is here, so the docs, the MCP definition and
 * the tests read one source.
 */

/** What a page is for decides which checks apply: a home page is not marked down for having no byline. */
export const SEO_PAGE_TYPES = ["home", "landing", "article", "product", "docs", "local", "other"] as const;
export const SEO_AREAS = ["seo", "aeo", "geo", "technical"] as const;
export const CRAWLER_ACCESS = ["allowed", "blocked", "unspecified"] as const;

/** Pasted files are capped where the fetcher stops reading, so both paths audit the same amount. */
export const SEO_FILE_MAX_CHARS = 200_000;

/** A page URL field: the scheme may be left out. Read it through toPageUrl before fetching. */
const pageUrl = (description: string) =>
  z
    .string()
    .trim()
    .max(2048)
    .refine((value) => toPageUrl(value) !== null, { message: "Invalid URL: give a public address such as example.com or https://example.com" })
    .optional()
    .describe(description);

const pastedFile = (description: string) => z.string().max(SEO_FILE_MAX_CHARS).optional().describe(description);

export const AuditSeoShape = {
  url: pageUrl(
    "Public page to fetch and audit, such as example.com/pricing. Tact also fetches robots.txt, the sitemap and llms.txt from the same site. Give `url` or `html`, never both.",
  ),
  html: z
    .string()
    .min(50)
    .max(1_000_000)
    .optional()
    .describe(
      "Raw HTML of the page, as the server sends it before any script runs. Use this for a page that is not public yet. Give `html` or `url`, never both.",
    ),
  page_type: z
    .enum(SEO_PAGE_TYPES)
    .optional()
    .describe(
      "home, landing, article, product, docs, local or other. Leave it out and Tact detects it from the markup. It decides which checks apply.",
    ),
  query: z
    .string()
    .trim()
    .max(120)
    .optional()
    .describe(
      "The search or question this page should answer, in the words a person would type, such as \"how to add a sitemap to robots.txt\". Turns on the checks that compare the title, h1 and body with it.",
    ),
  brand: z
    .string()
    .trim()
    .max(60)
    .optional()
    .describe("The brand or site name as it should appear in the title, such as \"Acme\". Turns on the brand checks."),
  robots_txt: pastedFile(
    "Contents of the site's robots.txt. Pass it with `html` to check crawler access; with `url` it replaces the fetched file. An empty string means the file exists and is empty.",
  ),
  sitemap_xml: pastedFile(
    "Contents of the sitemap that should list this page. Pass it with `html`; with `url` it replaces the fetched file. At most 200,000 characters: for a longer one send a <urlset> with the entries around this page.",
  ),
  llms_txt: pastedFile("Contents of the site's llms.txt, if it has one. Pass it with `html`; with `url` it replaces the fetched file."),
};

export const AuditSeoInput = z.object(AuditSeoShape).refine((value) => Boolean(value.url) !== Boolean(value.html), {
  message: "Provide exactly one of `url` or `html`.",
  path: ["url"],
});
export type AuditSeoInput = z.input<typeof AuditSeoInput>;

const Score = z.number().int().min(0).max(100);
const Level = z.number().int().min(1).max(5);

export const AuditSeoFinding = z.object({
  id: z.string(),
  area: z.enum(SEO_AREAS),
  severity: AuditSeverity,
  title: z.string(),
  /** What was found, quoting the page. */
  evidence: z.string().max(240),
  /** The exact change to make. */
  fix: z.string(),
  impact: Level,
  effort: Level,
});

export const AuditSeoOutput = z.object({
  /** The address that was fetched, after redirects. Null when HTML was passed in. */
  url: z.string().nullable(),
  page_type: z.enum(SEO_PAGE_TYPES),
  query: z.string().nullable(),
  scores: z.object({ seo: Score, aeo: Score, geo: Score, technical: Score, overall: Score }),
  grade: z.enum(AUDIT_GRADES),
  summary: z.string(),
  findings: z.array(AuditSeoFinding),
  /** Ids of the checks that ran and passed. */
  passed: z.array(z.string()),
  fix_first: z.array(z.object({ id: z.string(), title: z.string(), fix: z.string(), check: z.string() })).max(5),
  /** Null means the file was not looked at: HTML was passed in without it. ai_crawlers is empty when robots.txt could not be read. */
  files: z.object({
    robots: z
      .object({
        found: z.boolean(),
        issues: z.array(z.string()),
        ai_crawlers: z.array(z.object({ bot: z.string(), access: z.enum(CRAWLER_ACCESS) })),
      })
      .nullable(),
    sitemap: z
      .object({
        found: z.boolean(),
        urls: z.number().int().min(0).nullable(),
        lists_page: z.boolean().nullable(),
        issues: z.array(z.string()),
      })
      .nullable(),
    llms_txt: z.object({ found: z.boolean(), issues: z.array(z.string()) }).nullable(),
  }),
  facts: z.object({
    title: z.string().nullable(),
    title_chars: z.number().int().min(0),
    meta_description_chars: z.number().int().min(0),
    canonical: z.string().nullable(),
    h1: z.string().nullable(),
    word_count: z.number().int().min(0),
    headings: z.number().int().min(0),
    internal_links: z.number().int().min(0),
    external_links: z.number().int().min(0),
    images: z.number().int().min(0),
    images_missing_alt: z.number().int().min(0),
    schema_types: z.array(z.string()),
    lang: z.string().nullable(),
    answer_block: z.boolean(),
    question_headings: z.number().int().min(0),
    has_author: z.boolean(),
    has_date: z.boolean(),
  }),
  checks_run: z.number().int().min(0),
  stop_rule: z.string(),
  next: z.string(),
});
export type AuditSeoOutput = z.infer<typeof AuditSeoOutput>;

export const AUDIT_SEO_TITLE = "Audit a page for search, answer engines and AI citations";

export const AUDIT_SEO_DESCRIPTION =
  "Use this when a page should be found and quoted: before publishing it, after changing its copy or head tags, or when asked about SEO, answer engines or AI citations. Pass a public `url`, or `html` with optional pasted robots.txt, sitemap and llms.txt. It returns scores from 0 to 100 for seo, aeo, geo and technical, a grade, findings that quote the page and name the exact change, a `fix_first` list with a check for each fix, and what it read in robots.txt, the sitemap and llms.txt. Apply `fix_first` in order, then call audit_seo again. Stop at grade A or B with no critical or high finding, or after three rounds without a higher score. It grades the markup it can read. It does not predict rankings or traffic.";

/** Runs offline: HTML and a pasted robots.txt, so no fetch is made. */
export const AUDIT_SEO_EXAMPLE: AuditSeoInput = {
  html: [
    '<!doctype html><html lang="en"><head><meta charset="utf-8">',
    "<title>How to add a sitemap to robots.txt | Acme Docs</title>",
    '<meta name="description" content="Add one Sitemap line to robots.txt so crawlers can find every page. The steps, an example file and how to check the result.">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    '<link rel="canonical" href="https://acme.example/docs/sitemap-in-robots"></head>',
    "<body><main><h1>How to add a sitemap to robots.txt</h1>",
    "<p>Add a line that starts with Sitemap: followed by the full address of your sitemap file to robots.txt. Crawlers read that line on their next visit and use it to find the pages you list, so no page depends on being linked from another one.</p>",
    "<h2>Steps</h2><ol><li>Open robots.txt at the root of your site.</li><li>Add the Sitemap line with the full https address.</li><li>Save the file and load it in a browser.</li></ol>",
    '<p><a href="/docs">All guides</a></p></main></body></html>',
  ].join(""),
  page_type: "docs",
  query: "how to add a sitemap to robots.txt",
  brand: "Acme",
  robots_txt: "User-agent: *\nAllow: /\n\nSitemap: https://acme.example/sitemap.xml\n",
};
