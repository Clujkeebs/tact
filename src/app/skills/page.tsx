import type { Metadata } from "next";
import Link from "next/link";
import { JsonLd } from "@/components/json-ld";
import { PageHero } from "@/components/page-hero";
import { SiteFooter } from "@/components/site-footer";
import { SiteNav } from "@/components/site-nav";
import { searchSkills, skillCategories, SKILLS, type Skill } from "@/lib/agent/skills";
import { breadcrumbSchema, breadcrumbs, metadataFor, PAGE_SEO } from "@/lib/seo";

export const metadata: Metadata = metadataFor(PAGE_SEO.skills);

const crumbs = breadcrumbs([{ name: "Skills", path: "/skills" }]);
const FIELD =
  "mt-1.5 w-full rounded-control border border-line/50 bg-background/60 px-3 py-2.5 text-sm text-ink outline-none focus:border-accent";
const PAGE_SIZE = 48;

type Params = { q?: string; category?: string; page?: string };

function href(params: Params, page: number): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries({ ...params, page: page > 1 ? String(page) : undefined })) {
    if (value) search.set(key, value);
  }
  const query = search.toString();
  return `/skills${query ? `?${query}` : ""}`;
}

function SkillCard({ skill }: { skill: Skill }) {
  return (
    <details className="group rounded-card border border-line/40 bg-surface/40 p-4 open:bg-surface/70">
      <summary className="cursor-pointer list-none">
        <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted">{skill.category}</p>
        <h2 className="mt-2 text-[15px] font-medium leading-snug text-ink">{skill.title}</h2>
        <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-muted">{skill.when}</p>
      </summary>
      <ol className="mt-4 list-decimal space-y-1.5 pl-5 text-sm leading-relaxed text-ink/90">
        {skill.steps.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
      <p className="mt-3 text-sm text-muted">
        <span className="text-ink">Check:</span> {skill.check}
      </p>
      <p className="mt-3 break-all font-mono text-[11px] text-muted">
        get_skill {`{ "id": "${skill.id}" }`}
        {skill.tools.length ? ` · uses ${skill.tools.join(", ")}` : ""}
      </p>
    </details>
  );
}

export default async function SkillsPage({ searchParams }: { searchParams: Promise<Params> }) {
  const params = await searchParams;
  const categories = skillCategories();
  const category = categories.some((entry) => entry.category === params.category) ? params.category : undefined;
  const query = (params.q ?? "").slice(0, 120);
  const matches = query
    ? searchSkills(query, { category, limit: SKILLS.length }).map((entry) => entry.skill)
    : SKILLS.filter((skill) => !category || skill.category === category);
  const pages = Math.max(1, Math.ceil(matches.length / PAGE_SIZE));
  const page = Math.min(Math.max(Number(params.page) || 1, 1), pages);
  const shown = matches.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  return (
    <>
      <SiteNav />
      <main id="main-content" tabIndex={-1}>
        <PageHero crumbs={crumbs} eyebrow="Skills library" title={`${SKILLS.length} skills your agent can call mid-task.`}>
          <p>
            Short playbooks with steps and a check the agent runs itself: design, copy, conversion, accessibility, speed,
            SEO, launch and every section of Tact&apos;s proven layouts. Agents find them with{" "}
            <code className="font-mono text-[13px] text-ink">find_skills</code>, and mission mode hands them the right ones
            at each step. Skills that agents report working rise in the ranking.
          </p>
        </PageHero>

        <div className="container-page py-10">
          <form method="get" role="search" className="grid gap-3 rounded-card border border-line/40 bg-surface/40 p-4 sm:grid-cols-[1.6fr_1fr_auto] sm:items-end">
            <label className="block">
              <span className="eyebrow">Search</span>
              <input name="q" defaultValue={query} placeholder="e.g. pricing page, contrast, launch" className={FIELD} />
            </label>
            <label className="block">
              <span className="eyebrow">Category</span>
              <select name="category" defaultValue={category ?? ""} className={FIELD}>
                <option value="">All</option>
                {categories.map((entry) => (
                  <option key={entry.category} value={entry.category}>
                    {entry.category} ({entry.count})
                  </option>
                ))}
              </select>
            </label>
            <button type="submit" className="btn-primary !min-h-0 !py-2.5">
              Search
            </button>
          </form>

          <p className="mt-6 font-mono text-[11px] uppercase tracking-wide text-muted" aria-live="polite">
            {matches.length} skills{pages > 1 ? ` · page ${page} of ${pages}` : ""}
          </p>

          {shown.length === 0 ? (
            <p className="mt-10 text-sm text-muted">
              No skill matches that. <Link href="/skills" className="text-ink link-underline">Show all</Link>
            </p>
          ) : (
            <div className="mt-4 grid items-start gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {shown.map((skill) => (
                <SkillCard key={skill.id} skill={skill} />
              ))}
            </div>
          )}

          {pages > 1 ? (
            <nav aria-label="Pagination" className="mt-10 flex items-center justify-between gap-4 text-sm">
              {page > 1 ? (
                <Link href={href({ q: query || undefined, category }, page - 1)} className="btn-ghost !min-h-0 !py-2" rel="prev">
                  ← Previous
                </Link>
              ) : (
                <span />
              )}
              <span className="font-mono text-[11px] text-muted">
                {page} / {pages}
              </span>
              {page < pages ? (
                <Link href={href({ q: query || undefined, category }, page + 1)} className="btn-ghost !min-h-0 !py-2" rel="next">
                  Next →
                </Link>
              ) : (
                <span />
              )}
            </nav>
          ) : null}

          <div className="mt-14 rounded-card border border-line/40 bg-surface/40 p-6">
            <h2 className="text-h3 text-ink">Give them to your agent</h2>
            <p className="mt-2 max-w-prose text-sm leading-relaxed text-muted">
              Connect Tact over MCP and every skill is one call away. Start a job with{" "}
              <code className="font-mono text-[13px] text-ink">start_mission</code> and Tact picks the skills for each step.
            </p>
            <div className="mt-4 flex flex-col gap-3 sm:flex-row">
              <Link href="/login?next=/dashboard" className="btn-primary">
                Start free — 50 calls <span aria-hidden="true">→</span>
              </Link>
              <Link href="/docs#mcp" className="btn-ghost">
                Connect over MCP
              </Link>
            </div>
          </div>
        </div>
      </main>
      <SiteFooter />
      <JsonLd data={breadcrumbSchema([{ name: "Skills", path: "/skills" }])} />
    </>
  );
}
