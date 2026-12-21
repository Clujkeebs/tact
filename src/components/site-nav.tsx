import Link from "next/link";
import { InstallLink } from "@/components/install-choice";
import { MobileMenu, NavLinks } from "./nav-menu";

export function SiteNav({ variant = "default", signedIn = false }: { signedIn?: boolean; variant?: "default" | "minimal" }) {
  return (
    // The header owns the top layer: an open mobile menu must stay clickable
    // above the fixed consent card on short viewports.
    <header className="sticky top-0 z-50 border-b border-line/40 bg-background/85 backdrop-blur-md">
      <nav className="container-page flex h-20 items-center justify-between gap-6" aria-label="Main">
        <Link href="/" className="flex min-h-11 items-center gap-3" aria-label="Tact home">
          <span className="grid h-6 w-6 grid-cols-2 gap-[3px]" aria-hidden="true">
            <span className="rounded-[2px] bg-accent" />
            <span className="rounded-[2px] bg-accent/30" />
            <span className="rounded-[2px] bg-accent/30" />
            <span className="rounded-[2px] bg-accent" />
          </span>
          <span className="font-heading text-2xl leading-none tracking-tight">tact</span>
        </Link>

        {variant === "default" ? (
          <>
            <NavLinks className="hidden items-center gap-5 text-sm text-muted lg:flex" />
            <div className="flex items-center gap-3">
              {signedIn ? (
                <InstallLink href="/dashboard" className="btn-primary !min-h-10 !px-4 !py-2 text-[13px]">Account</InstallLink>
              ) : <>
              <InstallLink href="/login" className="hidden min-h-10 items-center text-sm text-muted transition hover:text-ink sm:inline-flex">
                Sign in
              </InstallLink>
              <InstallLink href="/login" className="btn-primary !min-h-10 !px-4 !py-2 text-[13px]">
                Start free
              </InstallLink>
              </>}
              <MobileMenu signedIn={signedIn} />
            </div>
          </>
        ) : (
          <Link href="/" className="inline-flex min-h-10 items-center text-sm text-muted transition hover:text-ink">
            Back to site
          </Link>
        )}
      </nav>
    </header>
  );
}
