import { MotionGuide } from "./motion";
import type { Metadata } from "next";
import Link from "next/link";
import { JsonLd } from "@/components/json-ld";
import { PageHero } from "@/components/page-hero";
import { SiteFooter } from "@/components/site-footer";
import { SiteNav } from "@/components/site-nav";
import { searchSkills, skillCategories, SKILLS, type Skill } from "@/lib/agent/skills";
import { PLANS, PLAN_ORDER } from "@/lib/plans";
import { breadcrumbSchema, breadcrumbs, metadataFor, PAGE_SEO } from "@/lib/seo";

export const metadata: Metadata = metadataFor(PAGE_SEO.skills);

const crumbs = breadcrumbs([{ name: "Skills", path: "/skills" }]);
/** The categories that are coding work, in the order a task meets them. Only those the library has are shown. */
const CODING_CATEGORIES = ["debug", "code", "test", "review", "git", "ops", "docs", "agent"];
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

/** Coding work first, in the order a task meets it; page work keeps the library's own order after it. */
function codingFirst(a: Skill, b: Skill): number {
  const rank = (skill: Skill) => {
    const index = CODING_CATEGORIES.indexOf(skill.category);
    return index === -1 ? CODING_CATEGORIES.length : index;
  };
  return rank(a) - rank(b);
}

/** A category as a label: initialisms keep their capitals. */
function categoryLabel(category: string): string {
  if (category === "seo") return "SEO";
  if (category === "i18n") return "i18n";
  if (category === "app-ui") return "App UI";
  return category.charAt(0).toUpperCase() + category.slice(1);
}

function SkillCard({ skill }: { skill: Skill }) {
  return (
    <details className="group rounded-card border border-line/40 bg-surface/40 p-4 open:bg-surface/70">
      <summary className="cursor-pointer list-none">
        <p className="meta">{categoryLabel(skill.category)}</p>
        <h2 className="mt-2 text-[15px] font-medium leading-snug text-ink">{skill.title}</h2>
        <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-muted">{skill.when}</p>
      </summary>
      {skill.id === "motion.text" && (
        <Link href="/skills?category=motion#motion-guide" className="link-underline text-sm">Compare motion libraries</Link>
      )}
      <ol className="mt-4 list-decimal space-y-1.5 pl-5 text-sm leading-relaxed text-ink/90">
        {skill.steps.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
      <p className="mt-3 text-sm text-muted">
        <span className="text-ink">Check:</span> {skill.check}
      </p>
      <p className="mt-3 break-all font-mono text-[11px] leading-relaxed text-muted">
        get_skill {`{ "id": "${skill.id}" }`}
        {skill.tools.length ? <span className="block">uses {skill.tools.join(", ")}</span> : null}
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
    : SKILLS.filter((skill) => !category || skill.category === category).sort(codingFirst);
  const pages = Math.max(1, Math.ceil(matches.length / PAGE_SIZE));
  const page = Math.min(Math.max(Number(params.page) || 1, 1), pages);
  const shown = matches.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const coding = CODING_CATEGORIES.filter((name) => categories.some((entry) => entry.category === name));

  return (
    <>
      <SiteNav />
      <main id="main-content" tabIndex={-1}>
        <PageHero crumbs={crumbs} title={`${SKILLS.length} skills your agent follows, plus the ones you save.`}>
          <p>
            A skill is a short playbook: when to use it, the steps, and a check the agent runs itself. The library
            covers coding work (
            {coding.map((name, index) => (
              <span key={name}>
                {index > 0 ? ", " : ""}
                <Link href={href({ category: name }, 1)} className="text-ink link-underline">
                  {name}
                </Link>
              </span>
            ))}
            ) as well as page work: design, copy, conversion, accessibility, performance, SEO, launch and every section
            of Tact&apos;s page layouts.
          </p>
          <p className="mt-3">
            <code className="font-mono text-[0.85em] text-ink">start</code> hands your agent the skills that fit the
            task, and <code className="font-mono text-[0.85em] text-ink">find_skills</code> searches the rest. When you
            like how a job was done, <code className="font-mono text-[0.85em] text-ink">save_skill</code> keeps it as
            your own, and it comes back the next time the same kind of job comes up.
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
                    {categoryLabel(entry.category)} ({entry.count})
                  </option>
                ))}
              </select>
            </label>
            <button type="submit" className="btn-primary !min-h-0 !py-2.5">
              Search
            </button>
          </form>
          {category === "motion" && page === 1 && !query ? <MotionGuide /> : null}

          <p className="mt-6 text-sm text-muted" aria-live="polite">
            {matches.length} {matches.length === 1 ? "skill" : "skills"}
            {pages > 1 ? `, page ${page} of ${pages}` : ""}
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
                <Link href={href({ q: query || undefined, category }, page - 1)} className="btn-ghost !min-h-10 !py-2" rel="prev">
                  Previous
                </Link>
              ) : (
                <span />
              )}
              <span className="meta">
                Page {page} of {pages}
              </span>
              {page < pages ? (
                <Link href={href({ q: query || undefined, category }, page + 1)} className="btn-ghost !min-h-10 !py-2" rel="next">
                  Next
                </Link>
              ) : (
                <span />
              )}
            </nav>
          ) : null}

          <div className="mt-14 grid gap-x-12 gap-y-10 border-t border-line/30 pt-10 md:grid-cols-2">
            <div>
              <h2 className="text-h3 text-ink">Give them to your agent</h2>
              <p className="mt-2 max-w-prose text-sm leading-relaxed text-muted">
                Connect Tact over MCP. Your agent calls{" "}
                <code className="font-mono text-[13px] text-ink">start</code> on a task and gets the skills that fit,
                the ones you saved included. Skills that agents report working rise in the ranking.
              </p>
              <div className="mt-5 flex flex-col gap-3 sm:flex-row">
                <Link href="/login?next=/dashboard" className="btn-primary">
                  Start free
                </Link>
                <Link href="/docs#mcp" className="btn-ghost">
                  Connect over MCP
                </Link>
              </div>
            </div>
            <div>
              <h2 className="text-h3 text-ink">Save your own</h2>
              <p className="mt-2 max-w-prose text-sm leading-relaxed text-muted">
                When you like how a job was done, or you correct how your agent does it, tell it to save that as a
                skill. <code className="font-mono text-[13px] text-ink">save_skill</code> stores when to use it, the
                steps and the check, for every project or for one. After a run with evidence that went well,{" "}
                <code className="font-mono text-[13px] text-ink">finish</code> offers a draft to save. Saved skills are
                private to your account.
              </p>
              <p className="mt-3 text-sm leading-relaxed text-muted">
                How many are kept depends on the plan:{" "}
                {PLAN_ORDER.map((plan) => `${PLANS[plan].name} ${PLANS[plan].agent.savedSkills.toLocaleString("en-US")}`).join(", ")}.
                Saving one never uses a call.
              </p>
            </div>
          </div>
        </div>
      </main>
      <SiteFooter />
      <JsonLd data={breadcrumbSchema([{ name: "Skills", path: "/skills" }])} />
    </>
  );
}
