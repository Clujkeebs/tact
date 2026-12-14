import type { ReactNode } from "react";
import { Breadcrumbs } from "./breadcrumbs";
import type { Crumb } from "@/lib/seo";

/** The shared header band for content pages (about, contact, security…). */
export function PageHero({
  crumbs,
  eyebrow,
  title,
  children,
}: {
  crumbs: Crumb[];
  /** A short label above the title. Leave it out when the breadcrumb already says it. */
  eyebrow?: string;
  title: string;
  children?: ReactNode;
}) {
  return (
    <section className="relative overflow-hidden border-b border-line/30">
      <div className="grid-bg absolute inset-0 opacity-20" aria-hidden="true" />
      <div className="container-page relative py-12 lg:py-16">
        <Breadcrumbs items={crumbs} />
        <div className="mt-8 max-w-3xl">
          {eyebrow ? <p className="eyebrow mb-3">{eyebrow}</p> : null}
          <h1 className="text-balance font-heading text-4xl tracking-tight sm:text-5xl">{title}</h1>
          {children ? <div className="mt-4 text-lg leading-relaxed text-muted">{children}</div> : null}
        </div>
      </div>
    </section>
  );
}
