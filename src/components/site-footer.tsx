import Link from "next/link";
import { SEO_PAGES, seoPath } from "@/content/seo-pages";
import brand from "@/data/brand.generated.json";
import { PAGE_SEO } from "@/lib/seo";
import { X_URL } from "@/lib/support";
import { ConsentSettingsButton } from "./analytics-consent";
import { NAV_GROUPS } from "./site-nav";

type FooterLink = { href: string; label: string; raw?: boolean };
type FooterList = { title?: string; links: FooterLink[] };

/**
 * A header group as footer links: the same pages under the same names. A page
 * with speech input stays a plain anchor here too, so it loads as a document
 * with its own microphone policy.
 */
function fromNav(label: string): FooterLink[] {
  const group = NAV_GROUPS.find((entry) => entry.label === label);
  return (group?.items ?? []).map((item) => ({ href: item.href, label: item.label, raw: item.fullLoad }));
}

// The columns follow the header: Product, Library and Docs hold the header's
// own pages first, then the deeper links that belong with them.
const COLUMNS: { title: string; lists: FooterList[] }[] = [
  {
    title: "Product",
    lists: [
      {
        links: [
          ...fromNav("Product"),
          { href: "/studio", label: "Studio" },
          { href: "/pricing", label: "Pricing" },
          { href: "/dashboard", label: "Dashboard" },
        ],
      },
      // The guides that answer a question people search for. One link here puts
      // each of them a single step from every page, where a crawler finds it.
      {
        title: "Fix your agent",
        links: [
          { href: "/blog/agent-repeats-mistakes", label: "It repeats mistakes" },
          { href: "/blog/claude-code-ignores-claude-md", label: "It ignores CLAUDE.md" },
          { href: "/blog/claude-code-prompt-is-too-long", label: "Prompt is too long" },
          { href: "/blog/best-memory-for-claude-code", label: "Memory tools compared" },
          { href: "/blog/share-memory-between-claude-code-codex-cursor", label: "Share one memory" },
          { href: "/blog/codex-memory", label: "Codex memory" },
          { href: "/blog/share-claude-md-agents-md-cursor-rules", label: "One rules file for all" },
        ],
      },
    ],
  },
  {
    title: "Library",
    lists: [
      { links: fromNav("Library") },
      { title: "Free tools", links: [{ href: PAGE_SEO.claudeMdChecker.path, label: "CLAUDE.md checker" }, { href: PAGE_SEO.designSkills.path, label: "Design skills for agents" }, ...SEO_PAGES.map((page) => ({ href: seoPath(page.slug), label: page.label }))] },
    ],
  },
  {
    title: "Docs",
    lists: [
      { links: fromNav("Docs") },
      {
        title: "For developers",
        links: [
          { href: "/docs#mcp", label: "MCP setup" },
          { href: "/docs#authentication", label: "Authentication" },
          { href: "/docs#errors", label: "Errors and limits" },
          // JSON, text and feed endpoints, not pages: plain anchors avoid an RSC navigation.
          { href: "/api/v1", label: "API catalogue", raw: true },
          { href: "/openapi.json", label: "OpenAPI", raw: true },
          { href: "/llms.txt", label: "llms.txt", raw: true },
          { href: "/llms-full.txt", label: "llms-full.txt", raw: true },
          { href: "/changelog.xml", label: "Changelog RSS", raw: true },
        ],
      },
    ],
  },
  {
    title: "Company",
    lists: [
      {
        links: [
          { href: "/about", label: "About" },
          { href: "/compare", label: "Compare" },
          { href: "/benchmark", label: "Benchmark" },
          { href: "/docs#contribute", label: "Contribute" },
          { href: "/contact", label: "Contact" },
          { href: "/security", label: "Security" },
        ],
      },
      {
        title: "Elsewhere",
        links: [
          { href: X_URL, label: "Tact on X", raw: true },
          { href: "https://glama.ai/mcp/connectors/io.github.Clujkeebs/tact", label: "Tact on Glama", raw: true },
          { href: "https://modelcontextprotocol.io", label: "Model Context Protocol", raw: true },
        ],
      },
    ],
  },
];

const LINK = "inline-flex min-h-10 min-w-10 items-center transition-colors hover:text-ink";

function FooterAnchor({ link }: { link: FooterLink }) {
  return link.raw ? (
    <a href={link.href} className={LINK}>
      {link.label}
    </a>
  ) : (
    <Link href={link.href} className={LINK}>
      {link.label}
    </Link>
  );
}

export function SiteFooter() {
  return (
    <footer className="border-t border-line/40">
      {/* Two columns of links on a phone: one column made the footer four screens long. */}
      <div className="container-page grid grid-cols-2 gap-x-6 gap-y-10 py-14 lg:grid-cols-[1.3fr_repeat(4,minmax(0,1fr))] lg:gap-x-10">
        <div className="col-span-2 lg:col-span-1">
          <p className="font-heading text-2xl leading-none tracking-tight">tact</p>
          <p className="mt-4 max-w-[28ch] text-sm leading-relaxed text-muted">
            The manager for your AI agent. Your rules, skills and tools on every task.
          </p>
          <p className="mt-4 max-w-[30ch] text-xs leading-relaxed text-muted">
            Type and colour from one <code className="font-mono text-[11px] text-ink">design_page</code> brief:{" "}
            {brand.font.heading.family} / {brand.font.body.family} on {brand.palette.name}.{" "}
            <Link href="/about" className="link-underline">
              How this site was made
            </Link>
            .
          </p>
        </div>

        {COLUMNS.map((column) => (
          <nav key={column.title} aria-label={column.title}>
            <p className="text-sm font-medium text-ink">{column.title}</p>
            {column.lists.map((list) => (
              <div key={list.title ?? column.title}>
                {list.title ? <p className="mt-5 text-[13px] font-medium text-ink/75">{list.title}</p> : null}
                <ul className={`text-sm text-muted ${list.title ? "mt-1" : "mt-2"}`}>
                  {list.links.map((link) => (
                    <li key={link.href}>
                      <FooterAnchor link={link} />
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        ))}
      </div>
      {/* The rule sits inside the container so it lines up with the columns above. */}
      <div className="container-page">
        <div className="flex flex-col gap-2 border-t border-line/40 py-5 text-[13px] text-muted sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} Tact MCP by Cluj Keebs. All rights reserved.</p>
          <p className="flex flex-wrap items-center gap-x-5">
            <Link href="/terms" className={LINK}>
              Terms of service
            </Link>
            <Link href="/privacy" className={LINK}>
              Privacy policy
            </Link>
            <ConsentSettingsButton />
            <Link href="/status" className={LINK}>
              Status
            </Link>
          </p>
        </div>
      </div>
    </footer>
  );
}
