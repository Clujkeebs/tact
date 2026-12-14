import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CopyButton } from "@/components/copy-button";
import { JsonLd } from "@/components/json-ld";
import { SiteFooter } from "@/components/site-footer";
import { SiteNav } from "@/components/site-nav";
import { TemplateCard } from "@/components/template-card";
import { TemplateViewer } from "@/components/template-viewer";
import { StudioNewButton } from "@/components/studio-new";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { buildTemplate } from "@/lib/templates/catalog";
import { DIRECTIONS } from "@/lib/templates/directions";
import { getLibraryEntry, otherDirections, relatedEntries } from "@/lib/templates/library";
import { breadcrumbSchema, breadcrumbs, metadataFor, PAGE_SEO } from "@/lib/seo";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const entry = getLibraryEntry((await params).slug);
  // An unknown slug must be a real 404: falling back to the listing metadata
  // answered 200 with index/follow plus a noindex from the body.
  if (!entry) notFound();
  return metadataFor(PAGE_SEO.templates, {
    path: `/templates/${entry.slug}`,
    title: `${entry.kindLabel} template for ${entry.industry.toLowerCase()}, ${entry.styleLabel.toLowerCase()}`,
    description: `A ${entry.kindLabel.toLowerCase()} template for ${entry.industry.toLowerCase()}, graded ${entry.grade} (${entry.score}/100) by audit_page. Remix it in Tact Studio or with your agent.`,
  });
}

const ROLE_KEYS = ["background", "surface", "text", "textMuted", "accent", "secondary"] as const;

export default async function TemplatePage({ params }: Props) {
  const entry = getLibraryEntry((await params).slug);
  if (!entry) notFound();
  const doc = buildTemplate(entry);
  const others = otherDirections(entry);
  const crumbs = breadcrumbs([
    { name: "Templates", path: "/templates" },
    { name: entry.title.replaceAll(" · ", ", "), path: `/templates/${entry.slug}` },
  ]);
  const agentPrompt = `Use the Tact template "${entry.slug}" as the starting point for this page. Call create_project with template "${entry.slug}", then update_project to put in our brand, copy and colours, and export_project to get the HTML. Keep the section order unless I ask otherwise, and do not invent testimonials or numbers.`;

  return (
    <>
      <SiteNav />
      <main id="main-content" tabIndex={-1} className="container-page py-10">
        <Breadcrumbs items={crumbs} />
        <div className="mt-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="eyebrow">
              {entry.kindLabel} for {entry.industry.toLowerCase()}
            </p>
            <h1 className="mt-2 font-heading text-3xl tracking-tight sm:text-4xl">
              {entry.brand}, {entry.styleLabel.toLowerCase()} direction
            </h1>
          </div>
          <div className="flex flex-wrap gap-2">
            <StudioNewButton template={entry.slug} label="Remix in Studio" returnTo={`/templates/${entry.slug}`} />
            <a href={`/templates/${entry.slug}/html`} download={`${entry.slug}.html`} className="btn-ghost !min-h-0 !py-2.5">
              Download HTML
            </a>
          </div>
        </div>

        <div className="mt-6 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
          <TemplateViewer src={`/templates/${entry.slug}/html`} title={`Preview of ${entry.title}`} />
          <aside className="space-y-4">
            <div className="card p-5">
              <p className="eyebrow">Quality gate</p>
              <p className="mt-2 font-heading text-3xl tracking-tight">
                {entry.grade} <span className="text-base text-muted">{entry.score}/100</span>
              </p>
              <p className="mt-1 text-xs leading-relaxed text-muted">Scored by audit_page against the {entry.kindLabel.toLowerCase()} goal. Only A and B ship.</p>
            </div>
            <div className="card p-5">
              <p className="eyebrow">Tokens</p>
              <p className="mt-2 text-sm text-ink">{doc.style.paletteName}</p>
              <div className="mt-2 flex overflow-hidden rounded-control border border-line/40" aria-hidden="true">
                {ROLE_KEYS.map((role) => (
                  <span key={role} className="h-8 flex-1" style={{ background: doc.style.roles[role] }} title={`${role} ${doc.style.roles[role]}`} />
                ))}
              </div>
              <p className="mt-3 text-sm text-ink">
                {doc.style.fonts.heading} / {doc.style.fonts.body}
              </p>
              <p className="meta mt-1 first-letter:uppercase">
                {doc.style.scheme} scheme, {entry.styleLabel.toLowerCase()} direction
              </p>
            </div>
            <div className="card p-5">
              <p className="eyebrow">Sections</p>
              <ol className="mt-2 space-y-1 font-mono text-[11px] text-muted">
                {doc.sections.map((section, index) => (
                  <li key={section}>
                    {String(index + 1).padStart(2, "0")} {section.replace(/_/g, " ")}
                  </li>
                ))}
              </ol>
            </div>
            <div className="card p-5">
              <p className="eyebrow">With your agent</p>
              <p className="mt-2 text-xs leading-relaxed text-muted">Paste this into Claude Code or any MCP client connected to Tact.</p>
              <div className="mt-3">
                <CopyButton value={agentPrompt} label="Copy prompt" />
              </div>
            </div>
          </aside>
        </div>

        <section className="mt-14" aria-labelledby="directions">
          <h2 id="directions" className="font-heading text-2xl tracking-tight">
            The same page in {others.length} other {others.length === 1 ? "direction" : "directions"}
          </h2>
          <p className="mt-2 max-w-2xl text-sm text-muted">
            Same industry, same words. {DIRECTIONS[entry.style].label} is {DIRECTIONS[entry.style].blurb.charAt(0).toLowerCase()}
            {DIRECTIONS[entry.style].blurb.slice(1)} The others rebuild the page from the hero down.
          </p>
          <div className="mt-5 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {others.map((item) => (
              <TemplateCard key={item.slug} entry={item} />
            ))}
          </div>
        </section>

        <section className="mt-14" aria-labelledby="related">
          <h2 id="related" className="font-heading text-2xl tracking-tight">
            Related templates
          </h2>
          <div className="mt-5 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {relatedEntries(entry).map((item) => (
              <TemplateCard key={item.slug} entry={item} />
            ))}
          </div>
        </section>
      </main>
      <SiteFooter />
      <JsonLd data={breadcrumbSchema([{ name: "Templates", path: "/templates" }, { name: entry.title, path: `/templates/${entry.slug}` }])} />
    </>
  );
}
