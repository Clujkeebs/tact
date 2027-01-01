import type { Metadata } from "next";
import Link from "next/link";
import { JsonLd } from "@/components/json-ld";
import { PageHero } from "@/components/page-hero";
import { SiteFooter } from "@/components/site-footer";
import { SiteNav } from "@/components/site-nav";
import brand from "@/data/brand.generated.json";
import type { WorkspaceToolName } from "@/lib/mcp/workspace-catalogue";
import { breadcrumbSchema, breadcrumbs, metadataFor, PAGE_SEO } from "@/lib/seo";
import { TOOL_LIST } from "@/lib/tools";

export const metadata: Metadata = metadataFor(PAGE_SEO.about);

const crumbs = breadcrumbs([{ name: "About", path: "/about" }]);

/** What goes wrong without a manager. Each line is something developers report about their agents. */
const PROBLEMS = [
  "The agent forgets your rules after a few compactions.",
  "The skills you installed never get used.",
  "Lessons get written down and never read again.",
  "Dozens of servers are loaded and nobody knows which ones earn their place.",
];

/** Typed against the catalogue, so a renamed tool fails the build instead of going stale here. */
const tools = (...names: WorkspaceToolName[]): string[] => names;

const MANAGES: { what: string; does: string; tools: string[] }[] = [
  {
    what: "Skills",
    does: "start names the skill that fits the task, yours first, with its steps and its check. A way of working you liked is saved and comes back next time.",
    tools: tools("find_skills", "get_skill", "save_skill"),
  },
  {
    what: "Servers, plugins and connectors",
    does: "Your agent lists what it has installed once. From then on each task is routed to the one that fits, and you are told which overlap, which are missing and which never get used.",
    tools: tools("setup", "find_mcp_servers"),
  },
  {
    what: "Rules and memory",
    does: "Your rules, permissions, preferences and the lessons from past runs come back on every task that they apply to. They are private to your account.",
    tools: tools("remember", "recall", "forget", "export_rules"),
  },
  {
    what: "Design",
    does: "When the job is a page, Tact returns the spec (type, colour, layout, copy direction) and grades what was built. The agent writes the page.",
    tools: TOOL_LIST.map((tool) => tool.name),
  },
  {
    what: "Plans and checks",
    does: "Every task gets a plan whose steps each have a check, and a definition of done. Long jobs keep their place across a compaction.",
    tools: tools("start", "next_step", "finish", "review_plan", "save_checkpoint", "load_checkpoint"),
  },
];

const PRINCIPLES = [
  {
    title: "Done means checked",
    body: "In a mission, a page step counts as done only when the audit grades it B or better, and a coding step only with the command that was run and what it printed.",
  },
  {
    title: "The same answer every time",
    body: "Start, finish and setup make no model call, so the same input returns the same answer. Among the design tools only optimize_copy can use a model, and it falls back to written formulas.",
  },
  {
    title: "Nothing invented",
    body: "Tact never writes testimonials, customer counts or ratings. Copy and creatives use only the words and proof you supply.",
  },
  {
    title: "What it learns stays yours",
    body: "Memories, the run log, your setup and saved skills belong to one account and are deleted with it. The only thing shared is a count of which built-in skills worked, with no text.",
  },
];

export default function AboutPage() {
  return (
    <>
      <SiteNav />
      <main id="main-content" tabIndex={-1}>
        <PageHero crumbs={crumbs} title="Tact is the manager for your AI agent.">
          <p>
            A coding agent can do the work. What it lacks is someone keeping track of how you want things done, what
            it has installed and what went wrong last time. Tact is one MCP server that keeps track, and hands it all
            back at the start of every task.
          </p>
        </PageHero>

        <div className="container-page grid gap-12 py-12 lg:grid-cols-[minmax(0,1fr)_300px]">
          <div className="space-y-14">
            <section aria-labelledby="why">
              <h2 id="why" className="font-heading text-2xl tracking-tight">
                Why it exists
              </h2>
              <p className="mt-3 max-w-3xl text-sm leading-relaxed text-muted">
                Four things go wrong when an agent works without one.
              </p>
              <ul className="mt-5 max-w-3xl border-b border-line/30">
                {PROBLEMS.map((problem) => (
                  <li key={problem} className="border-t border-line/30 py-3 text-[15px] leading-relaxed text-ink">
                    {problem}
                  </li>
                ))}
              </ul>
              <p className="mt-5 max-w-3xl text-sm leading-relaxed text-muted">
                Tact answers them with the same loop on every task. The agent calls{" "}
                <code className="font-mono text-[12px] text-ink">start</code> with your request as you wrote it and
                gets the run back: your rules, the skills and tools to use, a plan with checks. It does the work.
                Then it calls <code className="font-mono text-[12px] text-ink">finish</code>, and Tact keeps what
                was learned for the next run. We measured it on 20 coding tasks, and{" "}
                <Link href="/benchmark" className="text-ink link-underline">the benchmark</Link> shows where it lost as well.
              </p>
            </section>

            <section aria-labelledby="manages">
              <h2 id="manages" className="font-heading text-2xl tracking-tight">
                What it manages
              </h2>
              <dl className="mt-5 border-b border-line/30">
                {MANAGES.map((row) => (
                  <div
                    key={row.what}
                    className="grid gap-x-8 gap-y-2 border-t border-line/30 py-5 sm:grid-cols-[minmax(0,13rem)_minmax(0,1fr)]"
                  >
                    <dt className="font-heading text-lg leading-snug tracking-tight">{row.what}</dt>
                    <dd className="min-w-0">
                      <p className="text-sm leading-relaxed text-muted">{row.does}</p>
                      <p className="mt-2 break-words font-mono text-[11.5px] leading-relaxed text-ink/80">
                        {row.tools.join(", ")}
                      </p>
                    </dd>
                  </div>
                ))}
              </dl>
            </section>

            <p className="max-w-3xl border-l-2 border-accent pl-5 font-heading text-2xl leading-snug tracking-tight sm:text-[1.7rem]">
              Tact does not write your code, draw your logo or design your page. Your agent does. Tact makes it do
              the job your way, every time.
            </p>

            <section aria-labelledby="principles">
              <h2 id="principles" className="font-heading text-2xl tracking-tight">
                Principles
              </h2>
              <dl className="mt-5 border-b border-line/30">
                {PRINCIPLES.map((item) => (
                  <div
                    key={item.title}
                    className="grid gap-x-8 gap-y-2 border-t border-line/30 py-5 sm:grid-cols-[minmax(0,13rem)_minmax(0,1fr)]"
                  >
                    <dt className="font-heading text-lg leading-snug tracking-tight">{item.title}</dt>
                    <dd className="text-sm leading-relaxed text-muted">{item.body}</dd>
                  </div>
                ))}
              </dl>
            </section>

            <section aria-labelledby="dogfood">
              <h2 id="dogfood" className="font-heading text-2xl tracking-tight">
                This site uses its own tools
              </h2>
              <p className="mt-3 max-w-3xl text-sm leading-relaxed text-muted">
                This site&apos;s palette, type scale, container, radii and section order come from one{" "}
                <code className="font-mono text-[12px] text-ink">design_page</code> brief:{" "}
                <span className="text-ink">
                  {brand.font.heading.family} / {brand.font.body.family}
                </span>{" "}
                on <span className="text-ink">{brand.palette.name}</span>, {brand.design.sections.length} spec sections.
                The composition and copy are written by hand. The tokens are not.
              </p>
            </section>
          </div>

          <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
            <div className="card p-5">
              <p className="eyebrow">Start</p>
              <ul className="link-list mt-1 text-sm">
                <li>
                  <Link href="/go#connect" className="text-ink link-underline">
                    Start free
                  </Link>
                </li>
                <li>
                  <Link href="/skills" className="text-ink link-underline">
                    Browse the skills
                  </Link>
                </li>
                <li>
                  <Link href="/pricing" className="text-ink link-underline">
                    See pricing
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
