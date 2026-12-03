import type { Metadata } from "next";
import { SiteFooter } from "@/components/site-footer";
import { SiteNav } from "@/components/site-nav";
import { StatusPanel } from "@/components/status-panel";

export const metadata: Metadata = {
  title: "Deployment status",
  description:
    "Live configuration and availability for this Taste deployment: database, auth, billing, Claude, MCP and the exact remaining setup steps.",
  robots: { index: false, follow: false },
};

export default function StatusPage() {
  return (
    <>
      <SiteNav />
      <main>
        <section className="relative overflow-hidden border-b border-line/30">
          <div className="grid-bg absolute inset-0 opacity-20" aria-hidden="true" />
          <div className="container-page relative py-12 lg:py-16">
            <p className="eyebrow">Status</p>
            <h1 className="mt-3 max-w-3xl font-heading text-4xl font-semibold tracking-tight sm:text-5xl">
              What this deployment has, and what it still needs.
            </h1>
            <p className="mt-4 max-w-2xl text-lg leading-relaxed text-muted">
              This page reads the same health contract as{" "}
              <code className="font-mono text-[13px] text-ink">/api/health</code>. It never displays a secret; it shows
              which services are configured and the exact production steps still missing.
            </p>
          </div>
        </section>

        <div className="container-page py-12">
          <StatusPanel />
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
