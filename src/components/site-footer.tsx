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
      { href: "/skills", label: "Skills" },
      { href: "/prompts", label: "Prompts", raw: true },
      { href: "/references", label: "References" },
      { href: "/studio", label: "Studio" },
      { href: "/demos", label: "Tool demos" },
      { href: "/agents", label: "For agents" },
      { href: "/pricing", label: "Pricing" },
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
      { href: "/docs#contribute", label: "Contribute" },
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
            <ul className="mt-2 text-sm text-muted">
              {column.links.map((link) => (
                <li key={link.href}>
                  {link.raw ? (
                    <a href={link.href} className="inline-flex min-h-10 min-w-10 items-center transition hover:text-ink">
                      {link.label}
                    </a>
                  ) : (
                    <Link href={link.href} className="inline-flex min-h-10 min-w-10 items-center transition hover:text-ink">
                      {link.label}
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
      {/* The rule sits inside the container so it lines up with the columns above. */}
      <div className="container-page">
        <div className="flex flex-col gap-2 border-t border-line/40 py-5 text-[13px] text-muted sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} Tact MCP by Cluj Keebs. All rights reserved.</p>
          <p className="flex flex-wrap items-center gap-x-5">
            <Link href="/terms" className="inline-flex min-h-10 min-w-10 items-center transition hover:text-ink">
              Terms
            </Link>
            <Link href="/privacy" className="inline-flex min-h-10 min-w-10 items-center transition hover:text-ink">
              Privacy
            </Link>
            <ConsentSettingsButton />
            <Link href="/status" className="inline-flex min-h-10 min-w-10 items-center transition hover:text-ink">
              Status
            </Link>
            <a href="https://glama.ai/mcp/connectors/io.github.Clujkeebs/tact" className="inline-flex min-h-10 items-center transition hover:text-ink">
              Tact on Glama
            </a>
            <a href="https://modelcontextprotocol.io" className="inline-flex min-h-10 items-center transition hover:text-ink">
              Model Context Protocol
            </a>
          </p>
        </div>
      </div>
    </footer>
  );
}
