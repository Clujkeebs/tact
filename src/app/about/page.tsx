import type { Metadata } from "next";
import Link from "next/link";
import { JsonLd } from "@/components/json-ld";
import { PageHero } from "@/components/page-hero";
import { SiteFooter } from "@/components/site-footer";
import { SiteNav } from "@/components/site-nav";
import brand from "@/data/brand.generated.json";
import { breadcrumbSchema, breadcrumbs, metadataFor, PAGE_SEO } from "@/lib/seo";
import { TOOL_LIST } from "@/lib/tools";

export const metadata: Metadata = metadataFor(PAGE_SEO.about);

const crumbs = breadcrumbs([{ name: "About", path: "/about" }]);

const PRINCIPLES = [
  {
    title: "Decisions, not suggestions",
    body: "Every tool returns something an agent can apply as-is: tokens, markup, SVG files, a ranked fix list. No mood boards, no “consider using…”.",
  },
  {
    title: "Deterministic and measured",
    body: "The same brief gets the same answer, so results can be cached and reviewed. Contrast is computed against WCAG 2.2, not eyeballed.",
  },
  {
    title: "Nothing invented",
    body: "Tact never writes testimonials, customer counts or ratings. Copy and creatives use only the words and proof you supply.",
  },
  {
    title: "Agents need a stop rule",
    body: "Audits come with a reprompt that says what to fix next and when to stop, so a loop ends in a report instead of the same edit again.",
  },
];

export default function AboutPage() {
  return (
    <>
      <SiteNav />
      <main id="main-content" tabIndex={-1}>
        <PageHero crumbs={crumbs} eyebrow="About" title="Design judgement for the agents that build software now.">
          <p>
            Coding agents can ship a working page in minutes. What they lack is taste: type that fits, colour that
            passes contrast, copy that converts, a logo, and the discipline to check their own work. Tact is that
            judgement as an API — {TOOL_LIST.length} tools over MCP and REST with one key.
          </p>
        </PageHero>

        <div className="container-page grid gap-12 py-12 lg:grid-cols-[minmax(0,1fr)_300px]">
          <div className="space-y-12">
            <section aria-labelledby="principles">
              <h2 id="principles" className="font-heading text-2xl tracking-tight">
                Principles
              </h2>
              <div className="mt-6 grid gap-4 sm:grid-cols-2">
                {PRINCIPLES.map((item) => (
                  <div key={item.title} className="card p-5">
                    <h3 className="font-heading text-lg tracking-tight">{item.title}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-muted">{item.body}</p>
                  </div>
                ))}
              </div>
            </section>

            <section aria-labelledby="dogfood">
              <h2 id="dogfood" className="font-heading text-2xl tracking-tight">
                Designed by itself
              </h2>
              <p className="mt-3 max-w-3xl text-sm leading-relaxed text-muted">
                This site&apos;s palette, type scale, container, radii and section order come from one{" "}
                <code className="font-mono text-[12px] text-ink">design_page</code> brief:{" "}
                <span className="text-ink">
                  {brand.font.heading.family} / {brand.font.body.family}
                </span>{" "}
                on <span className="text-ink">{brand.palette.name}</span>, {brand.design.sections.length} spec sections.
                The composition and copy are written by hand; the tokens are not.
              </p>
            </section>

            <section aria-labelledby="tools">
              <h2 id="tools" className="font-heading text-2xl tracking-tight">
                What it does
              </h2>
              <ul className="mt-4 grid gap-2 sm:grid-cols-2">
                {TOOL_LIST.map((tool) => (
                  <li key={tool.name} className="rounded-control border border-line/30 px-3 py-2.5 text-sm">
                    <span className="font-mono text-[12px] text-ink">{tool.name}</span>
                    <span className="block text-muted">{tool.title}</span>
                  </li>
                ))}
              </ul>
            </section>
          </div>

          <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
            <div className="card p-5">
              <p className="eyebrow">Start</p>
              <ul className="mt-3 space-y-2 text-sm">
                <li>
                  <Link href="/#demo" className="text-ink link-underline">
                    Try the live demo
                  </Link>
                </li>
                <li>
                  <Link href="/prompts" className="text-ink link-underline">
                    Browse agent prompts
                  </Link>
                </li>
                <li>
                  <Link href="/docs" className="text-ink link-underline">
                    Read the docs
                  </Link>
                </li>
                <li>
                  <Link href="/contact" className="text-ink link-underline">
                    Contact us
                  </Link>
                </li>
              </ul>
            </div>
          </aside>
        </div>
      </main>
      <SiteFooter />
      <JsonLd data={breadcrumbSchema([{ name: "About", path: "/about" }])} />
    </>
  );
}
