import { OpenOptimizer } from "@/components/prompt-handoff";
import { PromptPreview } from "@/components/prompt-preview";
import type { Metadata } from "next";
import Link from "next/link";
import { InstallChoice, InstallLink } from "@/components/install-choice";
import demo from "@/data/demo-runs.generated.json";
import { CopyButton } from "@/components/copy-button";
import { InstallTabs } from "@/components/install-tabs";
import { JsonLd } from "@/components/json-ld";
import { getSessionUser } from "@/lib/auth/server";
import { PricingCards } from "@/components/pricing-cards";
import { countWord, ordinalWord, RunCompare } from "@/components/run-compare";
import { RunSheet } from "@/components/run-sheet";
import { SiteFooter } from "@/components/site-footer";
import { SiteNav } from "@/components/site-nav";
import { FIRST_PROMPT } from "@/lib/activation";
import { TRAP_SEEN } from "@/lib/agent/memory";
import { stripeReadiness } from "@/lib/env";
import type { WorkspaceToolName } from "@/lib/mcp/workspace-catalogue";
import { PLANS } from "@/lib/plans";
import {
  faqSchema,
  metadataFor,
  organizationSchema,
  PAGE_SEO,
  softwareApplicationSchema,
  websiteSchema,
} from "@/lib/seo";
import { AUDIT_RULE_COUNT } from "@/lib/tools/audit-page";
import { TOOL_LIST, type ToolName } from "@/lib/tools";
import { activationSnippetsFor } from "@/lib/tools/examples";

export const metadata: Metadata = metadataFor(PAGE_SEO.home);

/**
 * The home page shows one thing: a bare request becoming a managed run, and
 * the run getting better. Nine sections, in this order: the run sheet, the
 * loop, what Tact manages, the same request ten runs apart, why not a rules
 * file, page work, install, pricing, questions.
 *
 * Nothing here is typed by hand that the code can say: prices and quotas come
 * from PLANS, tool names from the registry and the workspace catalogue, and
 * both sets of runs from `npm run demo:runs`.
 */

/** One line per design tool. Keyed by the registry, so a tool cannot be in the API and missing from this page. */
const TOOL_META = {
  pick_fonts: {
    blurb: "Ranked Google Fonts pairings with a type scale, CSS variables and a Tailwind config.",
  },
  pick_colors: {
    blurb: "Palettes with a role for every colour, contrast measured against WCAG, and tokens to paste.",
  },
  optimize_copy: {
    blurb: "Headlines, calls to action and value props written to a named copy formula, each with its reasoning.",
  },
  choose_images: {
    blurb: "Art direction for the niche, with stock photo search queries and alt text.",
  },
  audit_page: {
    blurb: `${AUDIT_RULE_COUNT} checks on your markup, graded A to F across hierarchy, calls to action, trust, clarity, mobile and speed.`,
  },
  verify_fix: {
    blurb: "Audits the page before and after a change with the same checks, and reports what improved and what regressed.",
  },
  get_layout_patterns: {
    blurb: "The section order for a page type, with copy notes and Tailwind markup.",
  },
  design_page: {
    blurb: "One brief in, a page spec out: grid, layout, type scale, palette, spacing tokens and section classes.",
  },
  design_logo: {
    blurb: "A logo brief for your agent, a review of the mark it draws, and the lockups, app icon and favicon built around that mark.",
  },
  make_creatives: {
    blurb: "Social and ad images at each placement's exact size, with safe zones and copy length checks.",
  },
  map_code: {
    blurb: "A map of your codebase, built on your machine, that your agent reads instead of rereading every file: who uses what, and what a change can break.",
  },
  design_cli: {
    blurb: "A spec for a command-line tool or terminal app, a runnable starter file, tab completion for bash, zsh and fish, a README Usage section, and a grade for what it prints.",
  },
} satisfies Record<ToolName, { blurb: string }>;

// The list follows the registry: a new tool cannot be in the API and missing
// here, and removing one cannot leave a stale line.
const DESIGN_TOOLS = TOOL_LIST.map((tool) => ({ name: tool.name, ...TOOL_META[tool.name] }));

/** Any tool Tact lists. A name typed here that the server does not register fails the type check. */
type AnyTool = WorkspaceToolName | ToolName;

/**
 * What Tact manages, always in this order. Each row: what goes wrong when
 * nobody manages it, what Tact does about it, and the tools that do it.
 */
const MANAGES: { what: string; without: string; withTact: string; tools: AnyTool[] }[] = [
  {
    what: "Skills",
    without: "You install skills and the agent never opens them.",
    withTact: "Every run names the installed skill that fits the task, next to the ones from Tact's own library.",
    tools: ["setup", "save_skill", "find_skills", "get_skill"],
  },
  {
    what: "Servers, plugins and connectors",
    without: "Dozens are loaded and nobody knows which ones earn their place.",
    withTact: "Every run names the ones the task needs and says what is missing. Tact counts how often each one is used and how often that run passed its check.",
    tools: ["setup", "find_mcp_servers"],
  },
  {
    what: "Rules and memory",
    without: "The rules drop out of context after a few compactions. Lessons get written down and never read again.",
    withTact: `Your rules come back at the start of every task. A problem met ${TRAP_SEEN === 2 ? "twice" : `${countWord(TRAP_SEEN)} times`} comes back as a trap, with its fix.`,
    tools: ["remember", "recall", "forget", "export_rules"],
  },
  {
    what: "Design",
    without: "Fonts, colours and layout are guessed, and nobody grades the result.",
    withTact: `When the job is a page, Tact supplies the type, colour and layout, then grades the markup with ${AUDIT_RULE_COUNT} checks.`,
    tools: ["design_page", "audit_page", "verify_fix"],
  },
  {
    what: "Plans and checks",
    without: "The agent says done when it stops, not when the work is checked.",
    withTact: "Every step has a check, and a run counts as checked only with evidence.",
    tools: ["start", "finish", "review_plan", "start_mission", "next_step"],
  },
];

const FAQ = [
  {
    q: "Which agents does it work with?",
    a: "Claude Code, Grok Build (the app that was Cursor until 30 November 2026), Codex and any MCP client. Tact is one remote MCP server, so any client that can add a server by its URL can use it.",
  },
  {
    q: "What does Tact see?",
    a: "Only what your agent sends it. In the loop that is the request text, the names and descriptions of the tools you have installed, what happened on the task, and the rules and lessons it is asked to keep. Tact cannot read your files or your repository. It sees a page only when the agent sends that page's address or HTML to a design tool.",
  },
  {
    q: "What counts as a call?",
    a: `A run is one call: the start. Each call to a design tool is one call too. Everything else is free, including finish, setup, your memory and your saved skills. The free plan has ${PLANS.free.callsPerMonth} calls a month.`,
  },
  {
    q: "What happens at the limit?",
    a: "The start call still returns your rules, your permissions and the known traps, so the agent keeps to them. The plan, the skills and the routing to your tools wait for the next month or an upgrade.",
  },
  {
    q: "How is it different from a rules file or a memory plugin?",
    a: "A rules file is read once, at the start of a session. A memory plugin stores notes and waits to be asked. Tact is called at the start of every task and returns what applies to that task: your rules, the trap from last time, the installed skill and server that fit, and a plan with checks. When the task ends, finish writes the lessons back, so nobody has to remember to.",
  },
  {
    q: "Can I take my rules with me?",
    a: "Yes. export_rules writes what Tact has learned about how you work as CLAUDE.md, AGENTS.md or the rules file your client reads. The text is yours to edit and keep.",
  },
  {
    q: "Is my content used for training?",
    a: "No. What your agent sends is used to answer that call and to keep your own rules, lessons and run log. It is not used to train models.",
  },
];

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const signedIn = Boolean(await getSessionUser());
  const billingEnabled = stripeReadiness().ready;
  const finished = demo.later.record.runs;
  const daysApart = demo.later.setup.age_days;
  const price = (plan: keyof typeof PLANS) => `$${PLANS[plan].priceMonthly}`;

  return (
    <InstallChoice>
      <SiteNav signedIn={signedIn} />
      <main id="main-content" tabIndex={-1}>
        <section className="relative isolate overflow-hidden border-b border-line/40">
          <div className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_78%_42%,#452a174d,transparent_58%)]" aria-hidden="true" />
          <div className="container-page grid items-center gap-10 py-12 md:py-16 lg:grid-cols-[1fr_1.06fr] lg:gap-16 lg:py-20">
            <div>
              <p className="flex items-center gap-3 text-sm text-accent">
                <span className="h-px w-8 bg-accent/70" aria-hidden="true" />Tact MCP for AI agents
              </p>
              <h1 className="mt-6 font-heading text-[clamp(3rem,5.55vw,5.25rem)] leading-[1.01] tracking-[-0.04em]">
                Turn rough prompts into <em className="text-accent">checked work.</em>
              </h1>
              <p className="mt-6 max-w-[44ch] text-lg leading-relaxed text-muted">
                Your AI does the work. Tact brings your rules, past decisions and a way to check the result when your connected agent calls it.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <a className="btn-primary" href="#try-tact">Try Tact</a>
                <Link className="btn-ghost" href="/agents">For agents</Link>
                {!signedIn && <InstallLink className="btn-ghost" href="/login?mode=signup">Create free account</InstallLink>}
                <OpenOptimizer />
                <a href={activationSnippetsFor(null).claudeConnectorUrl} target="_blank" rel="noopener noreferrer" className="btn-ghost">
                  Add to Claude app
                </a>
              </div>
              <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted">
                <CopyButton value={activationSnippetsFor(null).claudeCodeTerminal} label="Copy Claude Code install" className="!border-transparent !bg-transparent !px-0 underline underline-offset-4" />
                <span>{PLANS.free.callsPerMonth} calls a month free. Pro from {price("pro")}/month.</span>
              </div>
            </div>
            <PromptPreview />
          </div>
        </section>
        <section id="try-tact" tabIndex={-1} aria-labelledby="run-title" className="border-b border-line/40 bg-surface/50">
          <div className="container-page py-14 sm:py-20">
            <h2 id="run-title" className="text-h2 text-ink">What your agent sees</h2>
            <p className="mb-10 mt-3 max-w-[60ch] text-body text-muted">No login needed. Pick a sample task to inspect the plan and checks from an example MCP run. These are saved examples. They do not call an AI or change your account.</p>
            <RunSheet id="run-sheet" runs={demo.runs} />
            <div className="mt-8 flex flex-wrap items-center gap-4">
              <InstallLink className="btn-primary" href="/login?mode=signup">Connect your own agent</InstallLink>
              <Link className="link-underline" href="/docs">See setup for Claude, Codex and other clients</Link>
            </div>
          </div>
        </section>

        {/* 2. The loop: a sequence of three, so it is numbered. */}
        <section id="loop" className="scroll-mt-24 border-b border-line/40 py-20 sm:py-28">
          <div className="container-page">
            <h2 className="text-h2 text-ink">Start, work, finish. Every task.</h2>
            <p className="mt-4 max-w-[58ch] text-body leading-relaxed text-muted">
              Your agent calls Tact when a task begins and again when it ends. In between it does the work itself,
              with its own tools.
            </p>

            <ol className="mt-12 grid gap-x-10 lg:grid-cols-3 lg:grid-rows-[auto_auto_auto]">
              <li className="loop-step">
                <h3 className="loop-name">
                  <span className="loop-number" aria-hidden="true">
                    1
                  </span>
                  Start
                </h3>
                <p>
                  <span className="loop-side">The agent sends</span>
                  Your request, exactly as you typed it.
                </p>
                <p>
                  <span className="loop-side">Tact returns</span>
                  Your rules and the known traps, the installed skill and servers that fit, a plan where every step
                  has a check, and what done means.
                </p>
              </li>
              <li className="loop-step">
                <h3 className="loop-name">
                  <span className="loop-number" aria-hidden="true">
                    2
                  </span>
                  Work
                </h3>
                <p>
                  <span className="loop-side">The agent sends</span>
                  Nothing on a small task. On a bigger job, each step as it is finished, through{" "}
                  <code className="font-mono text-[0.875em] text-ink">next_step</code>.
                </p>
                <p>
                  <span className="loop-side">Tact returns</span>
                  The next step and the check that proves it.
                </p>
              </li>
              <li className="loop-step">
                <h3 className="loop-name">
                  <span className="loop-number" aria-hidden="true">
                    3
                  </span>
                  Finish
                </h3>
                <p>
                  <span className="loop-side">The agent sends</span>
                  The outcome, the proof, what went wrong and how it was fixed, and anything you corrected.
                </p>
                <p>
                  <span className="loop-side">Tact returns</span>
                  What it kept: the lesson, your correction as a standing preference, and a count for each of your
                  tools the run used.
                </p>
              </li>
            </ol>

            <p className="mt-10 border-t border-line/40 pt-5 text-body text-ink">
              Once per client: <code className="font-mono text-[0.875em]">setup</code>. Tell Tact what you have
              installed.
            </p>
          </div>
        </section>

        {/* 3. What it manages: five rows, read across. */}
        <section id="tools" className="scroll-mt-24 border-b border-line/40 bg-surface py-20 sm:py-28">
          <div className="container-page">
            <h2 className="text-h2 text-ink">What Tact manages</h2>

            <table className="mt-10 w-full border-collapse text-left">
              <caption className="sr-only">
                What goes wrong without a manager, what Tact does about it, and the tools that do it
              </caption>
              <thead className="max-lg:sr-only">
                <tr className="border-b border-line/60 text-small text-muted">
                  {/* p-0 first: a browser gives every cell 1px of padding, which would
                      set the table a pixel in from the heading above it. */}
                  <th scope="col" className="p-0 py-3 pr-8 font-normal">
                    It manages
                  </th>
                  <th scope="col" className="p-0 py-3 pr-8 font-normal">
                    Without a manager
                  </th>
                  <th scope="col" className="p-0 py-3 pr-8 font-normal">
                    With Tact
                  </th>
                  <th scope="col" className="p-0 py-3 font-normal">
                    Tools
                  </th>
                </tr>
              </thead>
              <tbody>
                {MANAGES.map((row) => (
                  <tr key={row.what} className="block border-b border-line/40 py-7 lg:table-row lg:py-0">
                    <th
                      scope="row"
                      className="block p-0 font-heading text-h3 font-normal text-ink lg:table-cell lg:w-[21%] lg:py-7 lg:pr-8 lg:align-top"
                    >
                      {row.what}
                    </th>
                    <td className="mt-3 block p-0 text-muted lg:mt-0 lg:table-cell lg:w-[27%] lg:py-7 lg:pr-8 lg:align-top">
                      <span className="mb-0.5 block text-caption text-muted/80 lg:hidden" aria-hidden="true">
                        Without a manager
                      </span>
                      {row.without}
                    </td>
                    <td className="mt-3 block p-0 text-ink lg:mt-0 lg:table-cell lg:w-[31%] lg:py-7 lg:pr-8 lg:align-top">
                      <span className="mb-0.5 block text-caption text-muted/80 lg:hidden" aria-hidden="true">
                        With Tact
                      </span>
                      {row.withTact}
                    </td>
                    <td className="mt-3 block p-0 lg:mt-0 lg:table-cell lg:py-7 lg:align-top">
                      <ul className="flex flex-wrap gap-x-4 gap-y-1 font-mono text-[12.5px] leading-6 text-muted lg:block">
                        {row.tools.map((tool) => (
                          <li key={tool}>
                            <code>{tool}</code>
                          </li>
                        ))}
                      </ul>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <p className="mt-14 max-w-[30ch] font-heading text-[clamp(1.625rem,1.1rem+1.7vw,2.25rem)] leading-[1.2] tracking-[-0.01em] text-ink">
              Tact does not write your code, draw your logo or design your page. Your agent does. Tact makes it do
              the job your way, every time.
            </p>
          </div>
        </section>

        {/* 4. It gets better: the same request, ten finished runs apart. */}
        <section id="learns" className="scroll-mt-24 border-b border-line/40 py-20 sm:py-28">
          <div className="container-page">
            <h2 className="max-w-[22ch] text-h2 text-ink">
              The {ordinalWord(finished + 1)} run knows what the first {countWord(finished)} taught it.
            </h2>
            <p className="mt-4 max-w-[60ch] text-body leading-relaxed text-muted">
              One account sends the same request twice, {daysApart} days apart. In between, {countWord(finished)} runs
              finish. The same problem comes up more than once, the user corrects the agent, and each run reports
              which of the installed tools it used. The marked lines are what{" "}
              <code className="font-mono text-[0.875em] text-ink">start</code> returned the second time and not the
              first.
            </p>

            <div className="mt-12">
              <RunCompare first={demo.first} later={demo.later} />
            </div>
            <p className="mt-5 text-small text-muted">
              Real output of the start call for a sample account, before and after {countWord(finished)} finished
              runs.
            </p>
          </div>
        </section>

        {/* 5. Why not a rules file. */}
        <section className="border-b border-line/40 bg-surface py-20 sm:py-28">
          <div className="container-page grid gap-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16">
            <h2 className="text-h2 text-ink">Why not a rules file?</h2>
            <div className="max-w-[60ch] space-y-6 text-body leading-relaxed text-muted">
              <p>
                <span className="text-ink">A rules file is read once.</span> A few compactions later it has drifted out
                of context and the agent is back to its defaults. Tact returns the rules that apply at the start of
                every task, so they are never far behind the work.
              </p>
              <p>
                <span className="text-ink">A rules file does not know what is installed.</span> It cannot say that the
                debugging skill you added fits this bug, or that the task needs a payments server you do not have.
                Tact reads your setup and routes each task to it.
              </p>
              <p>
                <span className="text-ink">A rules file does not learn.</span> Someone has to notice the mistake, write
                it down and hope it gets read. Tact records what went wrong when a run finishes and returns it at the
                start of the runs that follow.
              </p>
              <p className="border-t border-line/40 pt-6 text-ink">
                You can still have the file. <code className="font-mono text-[0.875em]">export_rules</code> writes it
                for you, from what Tact has learned.
              </p>
            </div>
          </div>
        </section>

        {/* 6. Pages: the design tools, a live call, and the library. */}
        <section id="pages" className="scroll-mt-24 border-b border-line/40 py-20 sm:py-28">
          <div className="container-page">
            <div className="grid gap-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16">
              <div>
                <h2 className="text-h2 text-ink">When the job is a page, Tact brings the design sense.</h2>
                <p className="mt-5 max-w-[44ch] text-body leading-relaxed text-muted">
                  Tact checks page markup. Your agent builds the page, tests the customer path and reviews the rendered result.
                  A higher score can still mean a worse fit for your audience. Compare the revision with the original and explain what improved and what got harder.
                </p>
              </div>

              <dl className="border-b border-line/40">
                {DESIGN_TOOLS.map((tool) => (
                  <div key={tool.name} className="grid gap-x-6 gap-y-1 border-t border-line/40 py-3 sm:grid-cols-[11.5rem_minmax(0,1fr)]">
                    <dt className="font-mono text-[13px] leading-6 text-ink">{tool.name}</dt>
                    <dd className="text-small text-muted">{tool.blurb}</dd>
                  </div>
                ))}
              </dl>
            </div>

            <div id="demo" className="mt-20 scroll-mt-24">
              <h3 className="text-h3 text-ink">Try a tool without signing in</h3>
              <p className="mb-8 mt-2 max-w-[60ch] text-small text-muted">
                Inspect a page’s HTML or build logo starters from a name. These demos use fixed checks and templates. Your agent can interpret the findings and revise the design.
              </p>
              <Link className="btn-primary" href="/demos">Open tool demos</Link>
            </div>
          </div>

        </section>

        {/* 7. Install: connect, paste the first prompt, give it a task. */}
        <section id="install" className="scroll-mt-24 border-b border-line/40 bg-surface py-20 sm:py-28">
          <div className="container-page grid gap-12 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-start lg:gap-16">
            <div>
              <h2 className="text-h2 text-ink">Two minutes to the first run.</h2>
              <ol className="mt-8 max-w-[44ch] text-body leading-relaxed text-muted">
                <li className="grid grid-cols-[2rem_minmax(0,1fr)] border-t border-line/40 py-4">
                  <span className="font-heading text-ink" aria-hidden="true">
                    1
                  </span>
                  <span>
                    <span className="text-ink">Connect Tact to your client.</span> The tabs have the exact lines for
                    each one.
                  </span>
                </li>
                <li className="grid grid-cols-[2rem_minmax(0,1fr)] border-t border-line/40 py-4">
                  <span className="font-heading text-ink" aria-hidden="true">
                    2
                  </span>
                  <span>
                    <span className="text-ink">Paste the first prompt</span> into your agent, with the task you want
                    done.
                  </span>
                </li>
                <li className="grid grid-cols-[2rem_minmax(0,1fr)] border-y border-line/40 py-4">
                  <span className="font-heading text-ink" aria-hidden="true">
                    3
                  </span>
                  <span>
                    <span className="text-ink">Watch the run.</span> It opens with a plan and its checks, and closes
                    with what it learned.
                  </span>
                </li>
              </ol>
            </div>

            <div className="min-w-0 space-y-8">
              <InstallTabs snippets={activationSnippetsFor(null)} />

              <figure>
                <figcaption className="flex flex-wrap items-center justify-between gap-3">
                  <span className="text-small text-muted">The first prompt. Paste it into your agent.</span>
                  <CopyButton value={FIRST_PROMPT} label="Copy prompt" />
                </figcaption>
                <blockquote className="mt-3 border-l-2 border-accent pl-5 font-heading text-[1.3125rem] italic leading-[1.4] text-ink">
                  {FIRST_PROMPT}
                </blockquote>
              </figure>
            </div>
          </div>
        </section>

        {/* 8. Pricing. */}
        <section id="pricing" className="scroll-mt-24 border-b border-line/40 py-20 sm:py-28">
          <div className="container-page">
            <h2 className="text-h2 text-ink">A run is one call.</h2>
            <p className="mt-4 max-w-[60ch] text-body leading-relaxed text-muted">
              So is each call to a design tool. The rest of the loop is free:{" "}
              <code className="font-mono text-[0.875em] text-ink">finish</code>,{" "}
              <code className="font-mono text-[0.875em] text-ink">setup</code>, your memory and your saved skills.
            </p>
            <div className="mt-12">
              <PricingCards billingEnabled={billingEnabled} />
            </div>
          </div>
        </section>

        {/* 9. Questions, then the last call to action. */}
        <section id="faq" className="scroll-mt-24 border-b border-line/40 bg-surface py-20 sm:py-28">
          <div className="container-page grid gap-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16">
            <div>
              <h2 className="text-h2 text-ink">Questions</h2>
              <p className="mt-5 max-w-[40ch] text-small text-muted">
                The{" "}
                <Link href="/docs" className="text-ink link-underline">
                  docs
                </Link>{" "}
                have every tool with its request and response. There are more{" "}
                <Link href="/answers" className="text-ink link-underline">
                  answers
                </Link>{" "}
                and{" "}
                <Link href="/compare" className="text-ink link-underline">
                  comparisons
                </Link>
                .
              </p>
            </div>
            <div className="divide-y divide-line/40 border-y border-line/40">
              {FAQ.map((item) => (
                <details key={item.q} className="group">
                  {/* The padding is on the summary, so the whole row opens the answer. */}
                  <summary className="flex cursor-pointer list-none items-start justify-between gap-4 py-5 text-body font-medium text-ink">
                    {item.q}
                    <span className="mt-0.5 font-mono text-muted transition group-open:rotate-45" aria-hidden="true">
                      +
                    </span>
                  </summary>
                  <p className="-mt-2 max-w-[62ch] pb-5 text-body leading-relaxed text-muted">{item.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section className="bg-elevated">
          <div className="container-page py-20 sm:py-28">
            <h2 className="text-h1 text-ink">Give your agent a manager.</h2>
            <p className="mt-5 max-w-[52ch] text-body leading-relaxed text-muted">
              Tact is the manager for your AI agent. Connect it once and the next task starts with your rules, the
              right tools and a plan with checks.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <InstallLink href="/login?next=/dashboard" className="btn-primary">
                Start free
              </InstallLink>
              <Link href="/docs" className="btn-ghost">
                Read the docs
              </Link>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
      {/* Structured data. The FAQPage is built from the FAQ rendered above. */}
      <JsonLd data={organizationSchema()} />
      <JsonLd data={websiteSchema()} />
      <JsonLd data={softwareApplicationSchema()} />
      <JsonLd data={faqSchema(FAQ)} />
    </InstallChoice>
  );
}
