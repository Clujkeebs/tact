import Link from "next/link";
import { SEO_PAGES, seoPath } from "@/content/seo-pages";
import brand from "@/data/brand.generated.json";
import { ConsentSettingsButton } from "./analytics-consent";

type FooterLink = { href: string; label: string; raw?: boolean };

const COLUMNS: { title: string; links: FooterLink[] }[] = [
  {
    title: "Product",
    links: [
      { href: "/#tools", label: "Tools" },
      { href: "/templates", label: "Templates" },
      { href: "/skills", label: "Skills" },
      { href: "/studio", label: "Studio" },
      { href: "/#demo", label: "Live demo" },
      { href: "/pricing", label: "Pricing" },
      { href: "/prompts", label: "Prompts" },
      { href: "/changelog", label: "Changelog" },
      { href: "/dashboard", label: "Dashboard" },
    ],
  },
  {
    title: "Free tools",
    links: SEO_PAGES.map((page) => ({ href: seoPath(page.slug), label: page.label })),
  },
  {
    title: "Developers",
    links: [
      { href: "/docs", label: "Documentation" },
      { href: "/docs#mcp", label: "MCP setup" },
      { href: "/docs#authentication", label: "Authentication" },
      { href: "/docs#errors", label: "Errors & limits" },
      // JSON and text endpoints, not pages: plain anchors avoid an RSC navigation.
      { href: "/api/v1", label: "API catalogue", raw: true },
      { href: "/openapi.json", label: "OpenAPI", raw: true },
      { href: "/llms.txt", label: "llms.txt", raw: true },
      { href: "/llms-full.txt", label: "llms-full.txt", raw: true },
      { href: "/status", label: "Status" },
    ],
  },
  {
    title: "Company",
    links: [
      { href: "/about", label: "About" },
      { href: "/blog", label: "Blog" },
      { href: "/answers", label: "Answers" },
      { href: "/compare", label: "Compare" },
      { href: "/contact", label: "Contact" },
      { href: "https://x.com/samuel_hustles", label: "X @samuel_hustles", raw: true },
      { href: "/security", label: "Security" },
      { href: "/privacy", label: "Privacy policy" },
      { href: "/terms", label: "Terms of service" },
      { href: "/changelog.xml", label: "RSS", raw: true },
    ],
  },
];

export function SiteFooter() {
  return (
    <footer className="border-t border-line/40">
      <div className="container-page grid gap-10 py-14 sm:grid-cols-2 lg:grid-cols-[1.3fr_repeat(4,minmax(0,1fr))]">
        <div>
          <p className="font-heading text-2xl leading-none tracking-tight">tact</p>
          <p className="mt-4 max-w-[26ch] text-sm leading-relaxed text-muted">
            Design judgement for AI agents. Structured decisions, measured contrast, one key.
          </p>
          <p className="mt-4 max-w-[30ch] text-xs leading-relaxed text-muted">
            Tokens from one <code className="font-mono text-[11px] text-ink">design_page</code> brief:{" "}
            {brand.font.heading.family} / {brand.font.body.family} on {brand.palette.name}.{" "}
            <Link href="/about" className="link-underline">
              Designed by itself
            </Link>
            .
          </p>
          <p className="mt-4 font-mono text-[10px] uppercase tracking-[0.16em] text-muted">MCP · REST · JSON</p>
        </div>

        {COLUMNS.map((column) => (
          <nav key={column.title} aria-label={column.title}>
            <p className="eyebrow">{column.title}</p>
            <ul className="mt-4 space-y-2.5 text-sm text-muted">
              {column.links.map((link) => (
                <li key={link.href}>
                  {link.raw ? (
                    <a href={link.href} className="inline-block py-1.5 transition hover:text-ink">
                      {link.label}
                    </a>
                  ) : (
                    <Link href={link.href} className="inline-block py-1.5 transition hover:text-ink">
                      {link.label}
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
      <div className="container-page flex flex-col gap-3 border-t border-line/40 py-6 text-xs text-muted sm:flex-row sm:items-center sm:justify-between">
        <p>© {new Date().getFullYear()} Tact MCP by Cluj Keebs. All rights reserved.</p>
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono">
          <Link href="/terms" className="inline-block py-1.5 transition hover:text-ink">
            terms
          </Link>
          <span aria-hidden="true" className="text-line">
            /
          </span>
          <Link href="/privacy" className="inline-block py-1.5 transition hover:text-ink">
            privacy
          </Link>
          <ConsentSettingsButton />
          <span aria-hidden="true" className="text-line">
            /
          </span>
          <Link href="/status" className="inline-block py-1.5 transition hover:text-ink">
            status
          </Link>
          <span aria-hidden="true" className="text-line">
            /
          </span>
          <a href="https://modelcontextprotocol.io" className="inline-block py-1.5 transition hover:text-ink">
            mcp
          </a>
        </p>
      </div>
    </footer>
  );
}
