import Link from "next/link";

export function SiteNav({ variant = "default" }: { variant?: "default" | "minimal" }) {
  return (
    <header className="sticky top-0 z-40 border-b border-line/30 bg-background/80 backdrop-blur-md">
      <nav className="container-page flex h-16 items-center justify-between gap-6" aria-label="Main">
        <Link href="/" className="flex items-center gap-2.5" aria-label="Taste home">
          <span className="grid h-6 w-6 grid-cols-2 gap-[3px]" aria-hidden="true">
            <span className="rounded-[2px] bg-accent" />
            <span className="rounded-[2px] bg-accent/40" />
            <span className="rounded-[2px] bg-accent/40" />
            <span className="rounded-[2px] bg-accent" />
          </span>
          <span className="font-heading text-lg font-semibold tracking-tight">taste</span>
        </Link>

        {variant === "default" ? (
          <>
            <div className="hidden items-center gap-7 text-sm text-muted md:flex">
              <Link href="/docs" className="transition hover:text-ink">
                Docs
              </Link>
              <Link href="/blog" className="transition hover:text-ink">
                Blog
              </Link>
              <Link href="/#tools" className="transition hover:text-ink">
                Tools
              </Link>
              <Link href="/pricing" className="transition hover:text-ink">
                Pricing
              </Link>
              <Link href="/docs#mcp" className="transition hover:text-ink">
                MCP
              </Link>
            </div>
            <div className="flex items-center gap-3">
              <Link href="/login" className="hidden text-sm text-muted transition hover:text-ink sm:block">
                Sign in
              </Link>
              <Link href="/login" className="btn-primary !px-4 !py-2 text-[13px]">
                Get an API key
              </Link>
            </div>
          </>
        ) : (
          <Link href="/" className="text-sm text-muted transition hover:text-ink">
            Back to site
          </Link>
        )}
      </nav>
    </header>
  );
}
