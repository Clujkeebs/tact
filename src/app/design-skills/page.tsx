import type { Metadata } from "next";
import Link from "next/link";
import { CopyButton } from "@/components/copy-button";
import { Part } from "@/components/finding-page";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { JsonLd } from "@/components/json-ld";
import { SiteFooter } from "@/components/site-footer";
import { SiteNav } from "@/components/site-nav";
import { DESIGN_JOBS, DESIGN_KIT, DESIGN_KIT_CHECKED, toolUrl, type DesignTool } from "@/lib/agent/design-kit";
import { SKILLS } from "@/lib/agent/skills";
import { formatLongDate } from "@/lib/format";
import { absoluteUrl, breadcrumbSchema, breadcrumbs, metadataFor, PAGE_SEO } from "@/lib/seo";

const SEO = PAGE_SEO.designSkills;
const TRAIL = [{ name: "Design skills", path: SEO.path }];
const CRAFT = SKILLS.filter((skill) => skill.id.startsWith("craft."));
const LINK = "link-underline";

export const metadata: Metadata = metadataFor(SEO);

/** A step that starts with a command can be copied. The rest are read. */
const isCommand = (step: string) => /^npx /.test(step);

function Tool({ tool }: { tool: DesignTool }) {
  return (
    <li className="grid gap-x-10 gap-y-3 border-t border-line/40 py-6 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <div>
        <h3 className="text-lg font-medium"><a className={LINK} href={toolUrl(tool)} rel="noopener">{tool.name}</a></h3>
        <p className="mt-1 break-words text-sm text-muted">{tool.repo}</p>
        <p className="mt-1 text-sm text-muted">{tool.license}</p>
      </div>
      <div className="min-w-0 space-y-2">
        <p>{tool.does}.</p>
        <p className="text-sm"><span className="font-medium">Best for:</span> {tool.best}.</p>
        {isCommand(tool.install) ? (
          <div className="flex items-start justify-between gap-3 rounded-control border border-line/60 bg-surface px-3 py-2">
            <code className="min-w-0 break-words py-1 font-mono text-[13px]">{tool.install}</code>
            <CopyButton value={tool.install} context={` the ${tool.name} command`} />
          </div>
        ) : <p className="break-words text-sm"><span className="font-medium">To add it:</span> {tool.install}.</p>}
        {tool.note ? <p className="text-sm text-muted">{tool.note}</p> : null}
      </div>
    </li>
  );
}

export default function DesignSkillsPage() {
  return (
    <>
      <SiteNav />
      <main id="main-content" tabIndex={-1} className="container-page pb-16 pt-4 lg:pt-10">
        <Breadcrumbs items={breadcrumbs(TRAIL)} />
        <h1 className="mt-6 max-w-[22ch] font-heading text-4xl tracking-tight sm:text-5xl">{DESIGN_KIT.length} design skills and tools for your AI agent</h1>
        <p className="mt-5 max-w-[62ch] text-lg leading-relaxed">Sorted by the job they do. Pick one from each group. Installing all of them gives your agent rules that disagree.</p>
        <p className="mt-4 text-sm text-muted">Licenses and commands read from each project on <time dateTime={DESIGN_KIT_CHECKED}>{formatLongDate(DESIGN_KIT_CHECKED)}</time>. We have not tested how much each one improves a design.</p>

        <div className="mt-12 max-w-4xl space-y-14">
          {DESIGN_JOBS.map((job) => (
            <Part key={job.id} title={job.name}>
              <p className="text-muted">{job.why}.</p>
              <ul>{DESIGN_KIT.filter((tool) => tool.job === job.id).map((tool) => <Tool key={tool.repo} tool={tool} />)}</ul>
            </Part>
          ))}

          <Part title="Or let Tact pick">
            <p>Connect Tact and ask your agent which design skills to add. It names one for each job, chosen by the work in front of it, and asks before it installs anything.</p>
            <p>Tact also has {CRAFT.length} design skills of its own that need no install. We wrote them after reading these projects, and each one links to the project it learned from. <Link className={LINK} href="/skills?q=animation">See the ones about animation</Link>, or browse the <Link className={LINK} href="/skills">whole library</Link>.</p>
            <p><Link href="/login?mode=signup&next=/dashboard" className="btn-primary">Start free</Link></p>
          </Part>

          <Part title="Where the list comes from">
            <p>Salman (<a className={LINK} href="https://x.com/saluiux/status/2135442750724317395" rel="noopener">@saluiux on X</a>) grouped these {DESIGN_KIT.length} projects by job. We read each one and added the licenses, the commands and the warnings. Tact has no deal with any of them.</p>
          </Part>
        </div>
      </main>
      <SiteFooter />
      <JsonLd data={{
        "@context": "https://schema.org", "@type": "ItemList", name: SEO.title, url: absoluteUrl(SEO.path), numberOfItems: DESIGN_KIT.length,
        itemListElement: DESIGN_KIT.map((tool, index) => ({ "@type": "ListItem", position: index + 1, name: tool.name, url: toolUrl(tool) })),
      }} />
      <JsonLd data={breadcrumbSchema(TRAIL)} />
    </>
  );
}
