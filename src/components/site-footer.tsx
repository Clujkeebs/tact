import Link from "next/link";
import { SEO_PAGES, seoPath } from "@/content/seo-pages";
import { ConsentSettingsButton } from "./analytics-consent";

export function SiteFooter() {
  return (
    <footer className="border-t border-line/30">
      <div className="container-page grid gap-10 py-14 sm:grid-cols-2 lg:grid-cols-5">
        <div>
          <p className="font-heading text-lg font-semibold tracking-tight">taste</p>
          <p className="mt-3 max-w-[24ch] text-sm leading-relaxed text-muted">
            Design and conversion intelligence for AI agents.
          </p>
          <p className="mt-4 font-mono text-[11px] uppercase tracking-[0.14em] text-muted">
            MCP · REST · JSON
          </p>
        </div>

        <div>
          <p className="eyebrow">Product</p>
          <ul className="mt-4 space-y-2.5 text-sm text-muted">
            <li>
              <Link href="/#tools" className="transition hover:text-ink">
                Tools
              </Link>
            </li>
            <li>
              <Link href="/pricing" className="transition hover:text-ink">
                Pricing
              </Link>
            </li>
            <li>
              <Link href="/blog" className="transition hover:text-ink">
                Blog
              </Link>
            </li>
            <li>
              <Link href="/docs" className="transition hover:text-ink">
                Documentation
              </Link>
            </li>
            <li>
              <Link href="/dashboard" className="transition hover:text-ink">
                Dashboard
              </Link>
            </li>
          </ul>
        </div>

        <div>
          <p className="eyebrow">Free tools</p>
          <ul className="mt-4 space-y-2.5 text-sm text-muted">
            {SEO_PAGES.map((page) => (
              <li key={page.slug}>
                <Link href={seoPath(page.slug)} className="transition hover:text-ink">
                  {page.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <p className="eyebrow">Developers</p>
          <ul className="mt-4 space-y-2.5 text-sm text-muted">
            <li>
              <Link href="/docs#mcp" className="transition hover:text-ink">
                MCP setup
              </Link>
            </li>
            <li>
              <Link href="/docs#authentication" className="transition hover:text-ink">
                Authentication
              </Link>
            </li>
            <li>
              <Link href="/docs#errors" className="transition hover:text-ink">
                Errors &amp; limits
              </Link>
            </li>
            <li>
              {/* A JSON endpoint, not a page: a plain anchor avoids an RSC navigation. */}
              {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
              <a href="/api/v1" className="transition hover:text-ink">
                API catalogue
              </a>
            </li>
          </ul>
        </div>

        <div>
          <p className="eyebrow">Built with Taste</p>
          <p className="mt-4 text-sm leading-relaxed text-muted">
            This site&apos;s pairing is{" "}
            <span className="text-ink">Space Grotesk / Inter</span> and its palette is{" "}
            <span className="text-ink">Signal Lime</span> — straight from{" "}
            <code className="font-mono text-[12px] text-ink">pick_fonts</code> and{" "}
            <code className="font-mono text-[12px] text-ink">pick_colors</code>.
          </p>
        </div>
      </div>
      <div className="container-page flex flex-col gap-3 border-t border-line/30 py-6 text-xs text-muted sm:flex-row sm:items-center sm:justify-between">
        <p>© {new Date().getFullYear()} Taste. All rights reserved.</p>
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono">
          <Link href="/privacy" className="transition hover:text-ink">
            privacy
          </Link>
          <ConsentSettingsButton />
          <span aria-hidden="true" className="text-line">
            /
          </span>
          <Link href="/status" className="transition hover:text-ink">
            status
          </Link>
          <span aria-hidden="true" className="text-line">
            /
          </span>
          <a href="https://modelcontextprotocol.io" className="transition hover:text-ink">
            mcp
          </a>
        </p>
      </div>
    </footer>
  );
}
