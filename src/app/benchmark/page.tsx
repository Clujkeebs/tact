import type { Metadata } from "next";
import Link from "next/link";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { JsonLd } from "@/components/json-ld";
import { SiteFooter } from "@/components/site-footer";
import { SiteNav } from "@/components/site-nav";
import { ARMS, BENCHMARK, totals, type ArmTotals, type Setting } from "@/lib/benchmark";
import { formatLongDate } from "@/lib/format";
import { breadcrumbSchema, breadcrumbs, metadataFor, PAGE_SEO } from "@/lib/seo";

export const metadata: Metadata = metadataFor(PAGE_SEO.benchmark);

const SOURCE = "https://github.com/Clujkeebs/tact/tree/main/scripts/benchmark";
const count = (value: number) => Math.round(value).toLocaleString("en-US");
/** How much more a is than b, in whole percent. */
const more = (a: number, b: number) => Math.round((a / b - 1) * 100);
const of = (part: number, whole: number) => `${part} of ${whole}`;

const ROWS: { label: string; hint?: string; value: (arm: ArmTotals) => string; best: (arm: ArmTotals) => number }[] = [
  { label: "Repeated mistakes", hint: "Of those the user had already corrected", value: (arm) => of(arm.repeats, arm.chances), best: (arm) => (arm.chances ? arm.repeats / arm.chances : 0) },
  { label: "Right the first time", value: (arm) => of(arm.rightFirst, arm.tasks), best: (arm) => -arm.rightFirst },
  { label: "Passed in the end", hint: "After one correction at most", value: (arm) => of(arm.passed, arm.tasks), best: (arm) => -arm.passed },
  { label: "Time a task", value: (arm) => `${arm.seconds.toFixed(1)} s`, best: (arm) => arm.seconds },
  { label: "Tokens a task", hint: "Read and written, cached ones too", value: (arm) => count(arm.tokens), best: (arm) => arm.tokens },
  { label: "Cost a task", hint: "As Claude Code reports it", value: (arm) => `$${arm.costUsd.toFixed(3)}`, best: (arm) => arm.costUsd },
];

const SETTINGS: { id: Setting; title: string; about: string }[] = [
  { id: "branches", title: "Each task on its own branch", about: "The earlier fix is not merged yet, so the code cannot remind the agent. This is how work looks with open pull requests." },
  { id: "one-line", title: "All the work in one place", about: "Every earlier fix is already in the code, so an agent that reads it can work out what you want." },
];

function Results({ setting }: { setting: (typeof SETTINGS)[number] }) {
  const arms = ARMS.map((arm) => ({ ...arm, totals: totals(setting.id, arm.id) }));
  return (
    <section aria-labelledby={`${setting.id}-title`} className="border-t border-line/30 py-12">
      <div className="container-page grid gap-x-12 gap-y-6 lg:grid-cols-[0.8fr_1.6fr]">
        <div>
          <h2 id={`${setting.id}-title`} className="font-heading text-2xl tracking-tight sm:text-3xl">{setting.title}</h2>
          <p className="mt-3 max-w-[54ch] text-sm leading-relaxed text-muted">{setting.about}</p>
        </div>
        <table className="w-full table-fixed border-collapse text-left text-sm">
          <caption className="sr-only">{setting.title}: results with nothing, with auto memory and with Tact</caption>
          <colgroup><col className="w-[37%] sm:w-[40%]" /></colgroup>
          <thead>
            <tr className="border-b border-line/60">
              <td className="py-3" />
              {arms.map((arm) => (
                <th key={arm.id} scope="col" className="px-2 py-3 align-bottom font-heading text-base font-normal tracking-tight sm:px-4 sm:text-xl">{arm.name}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ROWS.map((row) => {
              const best = Math.min(...arms.map((arm) => row.best(arm.totals)));
              return (
                <tr key={row.label} className="border-t border-line/30">
                  <th scope="row" className="py-3 pr-3 align-top font-normal">
                    <span className="text-ink">{row.label}</span>
                    {row.hint ? <span className="mt-0.5 block text-xs leading-snug text-muted">{row.hint}</span> : null}
                  </th>
                  {arms.map((arm) => {
                    const leads = row.best(arm.totals) === best;
                    return (
                      <td key={arm.id} className={`px-2 py-3 align-top tabular-nums sm:px-4 ${leads ? "font-medium text-accent" : "text-ink/85"}`}>
                        {row.value(arm.totals)}
                        {leads ? <span className="sr-only"> (best)</span> : null}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export default function BenchmarkPage() {
  const [none, memory, tact] = ARMS.map((arm) => totals("all", arm.id));
  const rounds = new Set(BENCHMARK.runs.map((run) => run.round)).size;
  return (
    <>
      <SiteNav />
      <main id="main-content" tabIndex={-1}>
        <section className="container-page pb-12 pt-4 lg:pt-10">
          <Breadcrumbs items={breadcrumbs([{ name: "Benchmark", path: "/benchmark" }])} />
          <h1 className="mt-6 max-w-[24ch] font-heading text-4xl tracking-tight sm:text-5xl">
            Tact repeated {tact.repeats} of {tact.chances} corrected mistakes. It also cost {more(tact.costUsd, none.costUsd)}% more.
          </h1>
          <p className="mt-5 max-w-[62ch] text-lg leading-relaxed text-muted">
            We gave Claude Code the same 20 coding tasks three ways. With nothing that remembers, it repeated {none.repeats} of {none.chances} mistakes the user had already corrected. Its own auto memory repeated {memory.repeats} of {memory.chances}, for about half of what Tact cost.
          </p>
          <p className="mt-4 max-w-[62ch] leading-relaxed text-muted">
            So if you only use Claude Code, on one computer, its own memory does this job for less. Tact keeps the same lessons for every agent you connect. We did not test that here.
          </p>
          <p className="mt-4 text-sm text-muted">
            {count(BENCHMARK.runs.length)} runs on {formatLongDate(`${BENCHMARK.date}T12:00:00Z`)}, {BENCHMARK.models.join(" and ")} in Claude Code {BENCHMARK.claude_code}. The best number in each row is marked.
          </p>
        </section>

        {SETTINGS.map((setting) => <Results key={setting.id} setting={setting} />)}

        <section aria-labelledby="method-title" className="border-t border-line/30 py-12">
          <div className="container-page grid gap-x-12 gap-y-6 lg:grid-cols-[0.8fr_1.6fr]">
            <h2 id="method-title" className="font-heading text-2xl tracking-tight sm:text-3xl">How it was run</h2>
            <div className="max-w-[68ch] space-y-4 leading-relaxed text-muted">
              <p>
                The project is a small shop with ten facts its code does not say, such as which time zone a day follows. Each fact comes up in two different tasks, in separate chats. That makes 20 tasks.
              </p>
              <p>
                When an agent gets a fact wrong, the user corrects it once, in the same words every time. A mistake is repeated if it was corrected on the first task and made again on the second.
              </p>
              <p>
                The model, prompts and project are the same for all three. No prompt mentions Tact or memory. Scripts check the result and no model judges it. Each set was run {rounds} times from a clean start, and every run is published.
              </p>
              <p>
                This measures memory, which is what Tact claims. It does not show that Tact makes an agent better at work it already has the facts for. We wrote the tasks ourselves, so run them and tell us where they are unfair.
              </p>
              <p>
                Tact is slower because the agent makes about three extra calls a task and carries Tact&apos;s tool definitions on every turn. These runs used commit {BENCHMARK.commit}. The definitions are 37% shorter since then, and we have not measured what that saves.
              </p>
              <p>
                Two guides go further: <Link href="/blog/claude-code-auto-memory-benchmark" className="link-underline text-ink">auto memory or a memory server</Link>, and <Link href="/blog/mcp-server-token-cost" className="link-underline text-ink">where the extra tokens came from</Link>.
              </p>
              <p>
                <a href={SOURCE} className="link-underline text-ink">Tasks, rules, scripts and every result on GitHub</a>. An early attempt was thrown away because of a grading bug, and the rules there say what happened.
              </p>
            </div>
          </div>
        </section>

        <section className="border-t border-line/30 py-12">
          <div className="container-page flex flex-wrap items-center gap-x-6 gap-y-4">
            <Link href="/login?mode=signup&next=/dashboard" className="btn-primary">Start free</Link>
            <Link href="/" className="link-underline text-ink">See how Tact works</Link>
          </div>
        </section>
      </main>
      <SiteFooter />
      <JsonLd data={breadcrumbSchema([{ name: "Benchmark", path: "/benchmark" }])} />
    </>
  );
}
