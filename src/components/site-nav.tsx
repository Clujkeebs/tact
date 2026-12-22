import type { ComponentProps } from "react";
import { InstallLink } from "@/components/install-choice";
import { MobileMenu, NavBar, type NavGroup, type NavItem } from "./nav-menu";

/**
 * The site map that the header, the phone menu, the footer and the not-found
 * and error screens all read, so a page is filed in one place and called one
 * name everywhere. Each entry is a destination, its name and one line on what
 * it is. No number is typed here: a count or a price belongs to the page that
 * computes it.
 */
export const NAV_GROUPS: readonly NavGroup[] = [
  {
    label: "Product",
    items: [
      { href: "/go", label: "Go", blurb: "Say a goal and your agent runs it to the end", fullLoad: true },
      { href: "/prompts", label: "Prompts", blurb: "Tighten a prompt or check an answer for what it missed", fullLoad: true },
      { href: "/redesign", label: "Redesign", blurb: "Compare three layouts for your page and export a DESIGN.md", fullLoad: true },
      { href: "/#tools", label: "Tools", blurb: "What Tact manages and the tools that do it", fullLoad: true },
      { href: "/demos", label: "Demos", blurb: "Try a tool call without an account" },
    ],
  },
  {
    label: "Library",
    items: [
      { href: "/skills", label: "Skills", blurb: "Playbooks your agent can call, each with its own check" },
      { href: "/references", label: "References", blurb: "Design notes from real websites and app screens" },
    ],
  },
  {
    label: "Docs",
    items: [
      { href: "/docs", label: "Documentation", blurb: "The loop, every tool and every error" },
      { href: "/agents", label: "For agents", blurb: "Connect an MCP client and make a first call" },
      { href: "/answers", label: "Answers", blurb: "Short answers on MCP, coding agents and design" },
      { href: "/blog", label: "Blog", blurb: "Guides to prompts, agent review and search" },
      { href: "/changelog", label: "Changelog", blurb: "What changed in Tact, newest first" },
    ],
  },
];

/** Top-level entries that are a page of their own rather than a group. */
export const NAV_LINKS: readonly NavItem[] = [
  { href: "/pricing", label: "Pricing", blurb: "What the free plan covers and what the paid plans add" },
];

/**
 * A link to the home page. The home page takes speech input, and a client-side
 * transition would keep the microphone policy of the page the visitor came
 * from, so this is a plain anchor: the home page loads as a document.
 */
export function HomeLink(props: Omit<ComponentProps<"a">, "href">) {
  // eslint-disable-next-line @next/next/no-html-link-for-pages
  return <a href="/" {...props} />;
}

export function SiteNav({ variant = "default", signedIn = false }: { signedIn?: boolean; variant?: "default" | "minimal" }) {
  return (
    // The header owns the top layer, and the phone menu opens as a sheet that
    // hangs from its bottom edge.
    <header className="sticky top-0 z-50 border-b border-line/40 bg-background/85 backdrop-blur-md">
      <nav className="container-page flex h-[var(--nav-h)] items-center justify-between gap-4" aria-label="Main">
        <div className="flex min-w-0 items-center gap-8">
          <HomeLink className="flex min-h-11 items-center gap-3" aria-label="Tact home">
            <span className="grid h-6 w-6 grid-cols-2 gap-[3px]" aria-hidden="true">
              <span className="rounded-[2px] bg-accent" />
              <span className="rounded-[2px] bg-accent/30" />
              <span className="rounded-[2px] bg-accent/30" />
              <span className="rounded-[2px] bg-accent" />
            </span>
            <span className="font-heading text-2xl leading-none tracking-tight">tact</span>
          </HomeLink>
          {variant === "default" && <NavBar groups={NAV_GROUPS} links={NAV_LINKS} className="hidden lg:flex" />}
        </div>

        {variant === "default" ? (
          <div className="flex items-center gap-2 sm:gap-3">
            {signedIn ? (
              <InstallLink href="/dashboard" className="btn-primary !min-h-10 !px-4 !py-2 text-[13px]">Account</InstallLink>
            ) : (
              <>
                <InstallLink href="/login" className="hidden min-h-10 items-center rounded-control px-2 text-sm text-muted transition-colors hover:text-ink sm:inline-flex">
                  Sign in
                </InstallLink>
                <InstallLink href="/login?mode=signup" className="btn-primary !min-h-10 !px-4 !py-2 text-[13px]">
                  Start free
                </InstallLink>
              </>
            )}
            <MobileMenu groups={NAV_GROUPS} links={NAV_LINKS} signedIn={signedIn} />
          </div>
        ) : (
          <HomeLink className="inline-flex min-h-10 items-center text-sm text-muted transition-colors hover:text-ink">
            Back to site
          </HomeLink>
        )}
      </nav>
    </header>
  );
}
