import type { ReactNode } from "react";
import Link from "next/link";
import { SiteNav } from "./site-nav";

/**
 * Shared shell for the 404 and 500 pages. Keeps both states visually identical
 * to the rest of the site: same nav, grid background, mono labels and serif code.
 */
export function StatusScreen({
  code,
  eyebrow,
  title,
  description,
  detail,
  actions,
}: {
  code: string;
  eyebrow: string;
  title: string;
  description: string;
  detail?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <>
      <SiteNav />
      <main id="main-content" tabIndex={-1} className="relative flex min-h-[calc(100vh-4rem)] items-center overflow-hidden">
        <div className="grid-bg absolute inset-0 opacity-25" aria-hidden="true" />
        <div
          className="absolute -top-32 left-1/2 h-80 w-[42rem] -translate-x-1/2 rounded-full bg-accent/[0.06] blur-3xl"
          aria-hidden="true"
        />
        <div className="container-page relative py-16 lg:py-24">
          <p className="eyebrow">{eyebrow}</p>
          <p className="mt-3 font-heading text-[clamp(4.5rem,14vw,9rem)] leading-[0.85] tracking-tight text-accent">
            {code}
          </p>
          <h1 className="mt-6 max-w-2xl font-heading text-3xl tracking-tight sm:text-4xl">{title}</h1>
          <p className="mt-4 max-w-xl text-base leading-relaxed text-muted">{description}</p>
          {detail ? <div className="mt-4">{detail}</div> : null}
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">{actions}</div>

          <div className="mt-12 flex flex-wrap items-center gap-x-6 gap-y-3 border-t border-line/30 pt-6 font-mono text-[11px] uppercase tracking-wide text-muted">
            <Link href="/" className="transition hover:text-ink">
              Home
            </Link>
            <Link href="/docs" className="transition hover:text-ink">
              Docs
            </Link>
            <Link href="/blog" className="transition hover:text-ink">
              Blog
            </Link>
            <Link href="/pricing" className="transition hover:text-ink">
              Pricing
            </Link>
            <a href="/api/health" className="transition hover:text-ink">
              Status
            </a>
          </div>
        </div>
      </main>
    </>
  );
}
