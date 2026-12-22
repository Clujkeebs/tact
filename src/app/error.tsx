"use client";

import Link from "next/link";
import { CopyButton } from "@/components/copy-button";
import { HomeLink, NAV_GROUPS, SiteNav } from "@/components/site-nav";

const DOCS = NAV_GROUPS.flatMap((group) => group.items).find((item) => item.href === "/docs");

// What to do when a second try fails too, most useful first.
const NEXT_STEPS = [
  { href: "/status", label: "Status", blurb: "See whether the site and the API are up" },
  { href: "/docs", label: DOCS?.label ?? "Documentation", blurb: DOCS?.blurb ?? "The loop, every tool and every error" },
  { href: "/contact", label: "Contact", blurb: "Tell us which page failed and what you were doing" },
];

/**
 * Segment-level 500. Next renders this when a server component in the route
 * throws. The error message itself is not shown (it can leak internals); the
 * digest is the handle support needs.
 */
export default function ErrorPage({
  error,
  retry,
  reset,
}: {
  error: unknown;
  /** Fetches the route again and renders it. Next passes it from 16.3 on. */
  retry?: () => void;
  reset?: () => void;
}) {
  const digest =
    typeof error === "object" && error !== null && "digest" in error && typeof error.digest === "string"
      ? error.digest
      : undefined;
  const tryAgain = retry ?? reset;

  return (
    <>
      <SiteNav />
      <main id="main-content" tabIndex={-1} className="relative overflow-hidden">
        <div className="grid-bg absolute inset-0 opacity-25" aria-hidden="true" />
        <div className="container-page relative grid gap-x-16 gap-y-12 py-16 lg:grid-cols-[minmax(0,1fr)_minmax(0,27rem)] lg:py-24">
          <div>
            <p className="flex items-center gap-3 text-sm text-muted">
              <span className="chip border-accent/50 text-accent">500</span>
              Something broke on our side
            </p>
            <h1 className="type-h1 mt-5">That one is on us.</h1>
            <p className="type-lead mt-5 max-w-[46ch]">
              This page failed while it was loading. Nothing you did caused it, and your account and API keys are safe.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <button type="button" onClick={() => tryAgain?.()} className="btn-primary">
                Try again
              </button>
              <HomeLink className="btn-ghost">Back home</HomeLink>
            </div>
          </div>

          <nav aria-labelledby="error-next" className="lg:pt-2">
            <h2 id="error-next" className="type-h4">
              If it fails again
            </h2>
            <ul className="rule-list mt-4">
              {NEXT_STEPS.map((step) => (
                <li key={step.href} className="relative grid grid-cols-[8rem_minmax(0,1fr)] items-baseline gap-x-4 transition-colors hover:bg-surface/60">
                  <Link href={step.href} aria-describedby={`step-${step.label}`} className="stretch-link text-sm font-medium text-ink">
                    {step.label}
                  </Link>
                  <span id={`step-${step.label}`} className="text-sm leading-snug text-muted">
                    {step.blurb}
                  </span>
                </li>
              ))}
            </ul>
            {digest ? (
              <div className="mt-5 flex flex-wrap items-center gap-3">
                <p className="break-all font-mono text-xs text-muted">Digest {digest}</p>
                <CopyButton value={digest} label="Copy digest" />
              </div>
            ) : null}
          </nav>
        </div>
      </main>
    </>
  );
}
