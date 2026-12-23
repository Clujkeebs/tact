import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { AuditRegrade } from "@/components/audit-regrade";
import { CopyButton } from "@/components/copy-button";
import { PagesDemo } from "@/components/design-strip";
import { InstallChoice, InstallLink } from "@/components/install-choice";
import { InstallTabs } from "@/components/install-tabs";
import { JsonLd } from "@/components/json-ld";
import { LessonLoop } from "@/components/lesson-loop";
import { MissionDemo } from "@/components/mission-demo";
import { OpenOptimizer } from "@/components/prompt-handoff";
import { PromptPreview } from "@/components/prompt-preview";
import { countWord } from "@/components/run-sheet-parts";
import { RunVersus } from "@/components/run-versus";
import { SiteFooter } from "@/components/site-footer";
import { SiteNav } from "@/components/site-nav";
import { FONT_PAIRS } from "@/data/font-pairs";
import { PALETTES } from "@/data/palettes";
import mission from "@/data/demo-mission.generated.json";
import demo from "@/data/demo-runs.generated.json";
import { FIRST_PROMPT, LEAN_TOOLS } from "@/lib/activation";
import { ARMS, totals } from "@/lib/benchmark";
import { SKILLS } from "@/lib/agent/skills";
import { getSessionUser } from "@/lib/auth/server";
import { sites } from "@/lib/design-references";
import { formatUsd } from "@/lib/format";
import { installClients, installDashboard } from "@/lib/install-client";
import { WORKSPACE_TOOL_NAMES, type WorkspaceToolName } from "@/lib/mcp/workspace-catalogue";
import { PLANS, trialSentence } from "@/lib/plans";
import {
  faqSchema,
  metadataFor,
  organizationSchema,
  PAGE_SEO,
  softwareApplicationSchema,
  websiteSchema,
} from "@/lib/seo";
import { TOOL_NAMES, type ToolName } from "@/lib/tools";
import { AUDIT_RULE_COUNT } from "@/lib/tools/audit-page";
import { activationSnippetsFor } from "@/lib/tools/examples";

export const metadata: Metadata = metadataFor(PAGE_SEO.home);

/**
 * The home page makes one promise: a mistake your agent made once is in front
 * of it before it can make it again. The hero shows that happening, the loop
 * says how, and two demos back it up. Then how to connect, the price, the doubts,
 * and under "Also included" everything else the same connection brings.
 *
 * Nothing here is typed by hand that the code can say: tools come from the two
 * catalogues, clients from the install list, prices and quotas from PLANS, and
 * every saved demo from its generated file.
 */

/** Any tool Tact lists. A name typed here that the server does not register fails the type check. */
type AnyTool = WorkspaceToolName | ToolName;

const count = (value: number) => value.toLocaleString("en-US");

/** What a visitor wants to get done, the promise of the page first. */
const GOALS = {
  rules: "Stop repeating myself",
  finish: "Get everything I asked for, finished",
  resume: "Pick up where the last chat stopped",
  skill: "Do the job a proven way",
  design: "Ship pages and a brand that look designed",
  found: "Get found, and publish posts worth reading",
  make: "Write, draw, play and shop with fewer bad guesses",
  studio: "Watch a page being built",
} as const;
type Goal = keyof typeof GOALS;

/** Where each tool belongs. One that is not named here is still listed: see goalOf. */
const FILED: Partial<Record<AnyTool, Goal>> = {
  recall: "rules",
  remember: "rules",
  import_context: "rules",
  train: "rules",
  forget: "rules",
  export_rules: "rules",
  save_checkpoint: "resume",
  load_checkpoint: "resume",
  context_budget: "resume",
  map_code: "resume",
  digest_text: "resume",
  find_skills: "skill",
  get_skill: "skill",
  save_skill: "skill",
  setup: "skill",
  find_mcp_servers: "skill",
  check_sources: "skill",
  tact_guide: "skill",
  audit_seo: "found",
  make_seo_files: "found",
  plan_post: "found",
  grade_post: "found",
  marketing_plan: "found",
  review_diff: "finish",
  double_check: "finish",
  match_writing_style: "make",
  make_image_prompt: "make",
  plan_game: "make",
  compare_products: "make",
  create_project: "studio",
  remix_site: "studio",
  list_projects: "studio",
  get_project: "studio",
  update_project: "studio",
  export_project: "studio",
};

const FEATURE_LINK = "link-underline mt-1 inline-flex min-h-10 items-center text-sm text-ink";

const DESIGN_TOOLS: ReadonlySet<string> = new Set(TOOL_NAMES);
const goalOf = (tool: AnyTool): Goal => FILED[tool] ?? (DESIGN_TOOLS.has(tool) ? "design" : "finish");

/** Listed by the server for old clients or called by a hook, so of no use to a reader. */
const UNLISTED: ReadonlySet<AnyTool> = new Set<AnyTool>(["list_templates", "session_check"]);

const BOX = (Object.keys(GOALS) as Goal[]).map((id) => ({
  id,
  want: GOALS[id],
  tools: [...WORKSPACE_TOOL_NAMES, ...TOOL_NAMES].filter((tool) => !UNLISTED.has(tool) && goalOf(tool) === id),
}));

/** What else the connection brings. Each count is read from the list the tools read. */
const FEATURES: { name: string; what: string; links: { href: string; label: string }[] }[] = [
  {
    name: "Skills library",
    what: `${count(SKILLS.length)} playbooks your agent can follow, plus the ones you save.`,
    links: [{ href: "/skills", label: "Browse skills" }],
  },
  {
    name: "Code map",
    what: "A script maps your codebase on your own machine, so your agent reads the map instead of every file.",
    links: [{ href: "/docs#map_code", label: "How the code map works" }],
  },
  {
    name: "Solana review",
    what: "Explains the public facts of a token or a transaction that your agent sends. Read only, and it takes no keys or addresses.",
    links: [{ href: "/docs#tool-start", label: "See the solana field" }],
  },
  {
    name: "Logos",
    what: "Three starting marks from a name, or a review of one your agent drew.",
    links: [{ href: "/logo-coach", label: "Try the logo coach" }],
  },
  {
    name: "Fonts and colour",
    what: `${count(FONT_PAIRS.length)} font pairings and ${count(PALETTES.length)} starting palettes, with contrast checked.`,
    links: [
      { href: "/font-pairing-generator", label: "Pair fonts" },
      { href: "/color-palette-generator", label: "Pick colours" },
    ],
  },
  {
    name: "Ad images",
    what: "One message laid out for each ad size, with a check on every file.",
    links: [{ href: "/ad-creative-generator", label: "Make ad images" }],
  },
  {
    name: "Design references",
    what: `Notes from ${count(sites.length)} real websites and app screens.`,
    links: [{ href: "/references", label: "Browse references" }],
  },
  {
    name: "Tact Studio",
    what: "Watch your agent edit a page, edit it yourself, then export the HTML.",
    links: [{ href: "/studio", label: "Open Studio" }],
  },
  {
    name: "Go",
    what: "Turn a goal into a first task and check whether Tact received a start.",
    links: [{ href: "/go", label: "Start from a goal" }],
  },
];

/** Cursor and what it is called now, as its tab in the install card says it. */
const CURSOR = `Cursor (${installClients.grok})`;

/** The named apps in the install tabs, the two this page is written for first. The last two tabs are not apps. */
const FIRST_APPS = ["claude-code", "grok"];
const APPS = Object.entries(installClients)
  .filter(([id]) => id !== "other" && id !== "curl")
  .sort(([a], [b]) => Number(FIRST_APPS.includes(b)) - Number(FIRST_APPS.includes(a)))
  .map(([id, name]) => (id === "grok" ? CURSOR : name));

/** The loop, in the visitor's terms. The call named beside each step is the one the agent makes. */
const LOOP: { name: string; call: AnyTool; does: string }[] = [
  {
    name: "Start",
    call: "start",
    does: "Your agent passes on what you typed. Tact answers with your rules, the lessons that fit this task, which of your installed tools to use, and a plan with a check on each step.",
  },
  {
    name: "Work",
    call: "next_step",
    does: "Your agent does the work in your editor, with your model and your files. On a long job Tact hands it one step at a time and keeps the rest of your asks open.",
  },
  {
    name: "Finish",
    call: "finish",
    does: "Your agent reports the check it ran and what went wrong. Tact keeps the problem with its fix. If the same problem ever comes back, Tact offers to make the fix a standing rule.",
  },
];

const MISSION_ASKS = mission.steps.filter((step) => step.job).length;

const [NOTHING, , WITH_TACT] = ARMS.map((arm) => totals("all", arm.id));

const FAQ: { q: string; a: string; more?: { href: string; label: string } }[] = [
  {
    q: "Does this really stop repeat mistakes?",
    a: `In our test of 20 coding tasks, an agent with Tact repeated ${WITH_TACT.repeats} of ${WITH_TACT.chances} mistakes it had been corrected on. With nothing that remembers, it repeated ${NOTHING.repeats} of ${NOTHING.chances}. Tact also took longer and cost more. It works on what your agent reports, so a mistake nobody reports is not kept.`,
    more: { href: "/benchmark", label: "Every result, with the losses" },
  },
  {
    q: "Why not just write a rules file?",
    a: "You have to write it, and a long chat can lose it. Tact is asked at the start of every task and returns only what applies: your rules, last time's mistake, and the installed skill and server that fit. You can still have the file: export_rules writes one from what Tact has learned.",
    more: { href: "/claude-md-checker", label: "Check a rules file you already have" },
  },
  {
    q: "Can it catch an agent that lies about being done?",
    a: "Not always. When a step needs proof, Tact asks for the check that was run and what came back, and turns down a line such as \"it works now\". It does not run the check itself, so a made up result can get through.",
  },
  {
    q: "What does Tact see, and who else sees it?",
    a: "It sees what your agent sends: the request, the names of your installed tools, what happened on the task and what it is asked to remember. It cannot open your files or your repository. Nothing is used to train AI models, and your rules and requests stay private to your account. One thing is shared by default: a solved problem and its fix, stripped of addresses, links and keys, can warn other people's agents. You can turn that off on the dashboard.",
  },
  {
    q: "Will it fill up my agent's context?",
    a: `The /mcp/lean endpoint lists ${LEAN_TOOLS.length} tools and can reach the rest through use. In our SDK test the initial tools/list result was 83.3% smaller in bytes. Looking up a tool can take extra calls. Token use depends on the client.`,
  },
  {
    q: "What counts as a call, and what happens when I run out?",
    a: `Starting a task is one call, and so is each run of a design tool. Finishing, memory, saved skills and mission steps are free. The free plan has ${count(PLANS.free.callsPerMonth)} calls a month. After that nothing is charged: a new task still gets your rules and known mistakes, while the plan and the design tools wait for next month or an upgrade.`,
  },
];

/** One of the working demos under "Also included": its name and result in a line, the demo a press away. */
function Extra({ title, line, children }: { title: string; line: string; children: ReactNode }) {
  return (
    // A link to an id inside a closed row makes the browser open it, sometimes before React arrives.
    <details suppressHydrationWarning className="group/extra border-t border-line/40">
      <summary className="flex cursor-pointer list-none items-start justify-between gap-6 py-6 [&::-webkit-details-marker]:hidden">
        <span className="grid flex-1 gap-x-10 gap-y-1 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-baseline">
          <span role="heading" aria-level={3} className="type-h3 text-balance">
            {title}
          </span>
          <span className="type-body max-w-[58ch]">{line}</span>
        </span>
        <span className="mt-1 font-mono text-lg leading-none text-muted transition group-open/extra:rotate-45 motion-reduce:transition-none" aria-hidden="true">
          +
        </span>
      </summary>
      <div className="pb-10 pt-2">{children}</div>
    </details>
  );
}

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const signedIn = Boolean(await getSessionUser());
  const snippets = activationSnippetsFor(null);
  const { free, pro, builder } = PLANS;
  const trial = trialSentence();

  return (
    <InstallChoice>
      <SiteNav signedIn={signedIn} />
      <main id="main-content" tabIndex={-1}>
        {/* 1. The promise, and one mistake going round the loop. */}
        <section className="relative isolate overflow-hidden border-b border-line/40">
          <div
            className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_78%_42%,#452a174d,transparent_58%)]"
            aria-hidden="true"
          />
          <div className="container-page grid gap-10 py-10 sm:py-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-center lg:gap-16 lg:py-16">
            <div>
              <h1 className="text-balance font-heading text-[clamp(2.5rem,1.5rem+3.8vw,4.5rem)] leading-[1.03] tracking-[-0.03em] text-ink">
                Your AI stops making the same mistake twice.
              </h1>
              <p className="type-lead mt-6 max-w-[44ch]">
                Tact gives Claude Code, Cursor or any MCP client your rules and past lessons before each task, and keeps
                what went wrong after it.
              </p>
              <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
                <a className="btn-primary" href="#install">
                  Connect Tact
                </a>
                <a className="link-underline inline-flex min-h-11 items-center text-sm text-ink" href="#try-tact">
                  See what your agent gets back
                </a>
              </div>
              <p className="type-small mt-4 flex flex-wrap items-center gap-x-3">
                {trial ?? `Free for ${count(free.callsPerMonth)} calls a month. No card needed.`}{" "}
                <a className="link-underline inline-flex min-h-11 items-center text-ink" href="/go">Try a first task</a>
              </p>
            </div>
            <LessonLoop />
          </div>
        </section>

        {/* 2. */}
        <section id="loop" aria-labelledby="loop-title" className="section anchor-offset border-b border-line/40">
          <div className="container-page">
            <h2 id="loop-title" className="type-h2">Every task goes through the same three steps.</h2>
            <ol className="mt-10 grid gap-x-12 gap-y-8 md:grid-cols-3">
              {LOOP.map((step) => (
                <li key={step.name} className="border-t border-line/60 pt-5">
                  <div className="flex items-baseline justify-between gap-4">
                    <h3 className="type-h3">{step.name}</h3>
                    <code className="font-mono text-[12.5px] text-muted">{step.call}</code>
                  </div>
                  <p className="type-body mt-3 max-w-[46ch]">{step.does}</p>
                </li>
              ))}
            </ol>
            <p className="type-body mt-10 max-w-[62ch]">
              You keep typing the way you do now. In Claude Code the plugin reminds your agent to call start on every
              task, hands your open asks back after a long chat is compacted, and can keep a turn going while some of them
              are still open.
            </p>
          </div>
        </section>

        {/* 3. Nothing focusable goes between the start of this section and the sheet: the hero link lands here. */}
        <section id="try-tact" tabIndex={-1} aria-labelledby="versus-title" className="section anchor-offset border-b border-line/40 bg-surface/50">
          <div className="container-page">
            <h2 id="versus-title" className="type-h2">What your agent gets back from start.</h2>
            <p className="type-body mb-10 mt-3 max-w-[58ch]">
              Pick a request. First comes what was typed, then the brief Tact adds to it before any work begins. These are
              saved results from {countWord(demo.accounts.length)} sample accounts. They show the brief, not the finished
              work.
            </p>
            <RunVersus id="run-versus" entries={demo.versus} accounts={demo.accounts} />
          </div>
        </section>

        {/* 4. */}
        <section id="proof" aria-labelledby="proof-title" className="section anchor-offset border-b border-line/40">
          <div className="container-page">
            <h2 id="proof-title" className="type-h2">Your agent cannot say done without naming its check.</h2>
            <p className="type-body mb-10 mt-3 max-w-[58ch]">
              One message with {countWord(MISSION_ASKS)} asks became a list of steps. Your agent claimed the first one was
              finished and Tact refused. Tact does not run the tests: it asks which check ran and what came back. Now you
              play the agent.
            </p>
            <MissionDemo />
          </div>
        </section>

        {/* 5. The hero's button lands here. */}
        <section id="install" aria-labelledby="install-title" className="section anchor-offset border-b border-line/40 bg-surface/50">
          {/* In the order it is done. On a phone the command comes straight after the first step, on a wide screen beside it. */}
          <div className="container-page grid gap-x-16 gap-y-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:grid-rows-[auto_1fr] lg:items-start">
            <div className="min-w-0">
              <h2 id="install-title" className="type-h2">Connect Tact</h2>
              <h3 id="clients" className="type-h4 anchor-offset mt-6">1. Pick your app and add Tact</h3>
              <p className="type-body mt-1.5 max-w-[48ch]">
                In the Claude app it is one button. In Claude Code it is one line in your terminal.{" "}
                {CURSOR} needs an{" "}
                <Link href={installDashboard("grok")} className="link-underline text-ink">
                  API key
                </Link>
                , so get that first.
              </p>
            </div>
            <div className="min-w-0 lg:col-start-2 lg:row-span-2 lg:row-start-1">
              <InstallTabs snippets={snippets} initialClient="claude-code" phoneClient="claude" />
            </div>
            <div className="min-w-0">
              <h3 className="type-h4">2. Sign in when your app asks</h3>
              <p className="type-body mt-1.5 max-w-[48ch]">
                New here? You can make your free account on the same screen. An app that uses a key skips this step.
                {!signedIn && (
                  <>
                    {" "}Want the account first?{" "}
                    <InstallLink className="link-underline text-ink" href="/login?mode=signup">
                      Create free account
                    </InstallLink>
                  </>
                )}
              </p>
              <h3 className="type-h4 mt-7">3. Send your agent this first message</h3>
              <p className="type-body mt-1.5 max-w-[48ch]">Put your own task at the end.</p>
              <figure className="mt-4 border-l-2 border-accent pl-5">
                <blockquote className="max-w-[48ch] text-[15px] leading-relaxed text-ink">{FIRST_PROMPT}</blockquote>
                <figcaption className="mt-3">
                  <CopyButton value={FIRST_PROMPT} label="Copy first message" />
                </figcaption>
              </figure>
              <p className="type-small mt-7 max-w-[52ch]">
                Works in {APPS.join(", ")}, and any other app that can add an MCP server by its address.{" "}
                <Link href="/blog/mcp-server-token-cost" className="link-underline text-ink">
                  Compare the full and lean tool lists
                </Link>.
              </p>
            </div>
          </div>
        </section>

        {/* 6. The price and the doubts come before the extras: they decide whether someone signs up. */}
        <section id="pricing" aria-labelledby="pricing-title" className="section-tight anchor-offset border-b border-line/40">
          <div className="container-page flex flex-wrap items-baseline gap-x-10 gap-y-3">
            <h2 id="pricing-title" className="type-h2">Price</h2>
            <p className="type-body max-w-[72ch] flex-1 basis-80">
              {trial ? (
                <>
                  <span className="text-ink">{trial}</span> Then {formatUsd(builder.priceMonthly)} a month, or stay on
                  Free with {count(free.callsPerMonth)} calls a month.{" "}
                </>
              ) : (
                <>
                  <span className="text-ink">Free for {count(free.callsPerMonth)} calls a month.</span> {pro.name} is{" "}
                  {formatUsd(pro.priceMonthly)} a month for {count(pro.callsPerMonth)}, {builder.name} is{" "}
                  {formatUsd(builder.priceMonthly)} for {count(builder.callsPerMonth)}.{" "}
                </>
              )}
              <Link href="/pricing" className="link-underline text-ink">
                See what each plan includes
              </Link>
              .
            </p>
          </div>
        </section>

        {/* 7. */}
        <section id="faq" aria-labelledby="faq-title" className="section anchor-offset border-b border-line/40 bg-surface/50">
          <div className="container-page grid gap-x-16 gap-y-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
            <div>
              <h2 id="faq-title" className="type-h2">Fair questions</h2>
              <p className="mt-4 max-w-[40ch] text-small text-muted">
                Something else? Read the{" "}
                <Link href="/docs" className="link-underline text-ink">
                  docs
                </Link>{" "}
                or write to{" "}
                <a href="mailto:hello@tactmcp.com" className="link-underline text-ink">
                  hello@tactmcp.com
                </a>
                .
              </p>
            </div>
            <div className="divide-y divide-line/40 border-y border-line/40">
              {FAQ.map((item) => (
                <details key={item.q} className="group">
                  {/* The padding is on the summary, so the whole row opens the answer. */}
                  <summary className="flex cursor-pointer list-none items-start justify-between gap-4 py-5 text-body font-medium text-ink [&::-webkit-details-marker]:hidden">
                    {item.q}
                    <span className="mt-0.5 font-mono text-muted transition group-open:rotate-45" aria-hidden="true">
                      +
                    </span>
                  </summary>
                  <p className="-mt-2 max-w-[62ch] pb-5 text-body leading-relaxed text-muted">
                    {item.a}
                    {item.more ? <>{" "}<Link href={item.more.href} className="link-underline text-ink">{item.more.label}</Link></> : null}
                  </p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* 8. Everything else. Each demo is a press away, and the header's Tools link opens the list of names. */}
        <section id="also" aria-labelledby="also-title" className="section anchor-offset">
          <div className="container-page">
            <h2 id="also-title" className="type-h2">Also included</h2>
            <p className="type-body mb-10 mt-3 max-w-[58ch]">
              The same connection brings these. Your agent calls them when a task needs one, and most can be tried on this site.
            </p>

            <Extra
              title="A rambling message, read into a job list"
              line="The asks it finds become a numbered list you can check. Marked words are the ones it read as an ask."
            >
              <div className="grid gap-x-10 gap-y-5 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
                <div className="min-w-0 lg:order-2">
                  <PromptPreview />
                </div>
                {/* The link carries the edited words over. It reads as text beside the box, not as a second button. */}
                <p className="max-w-[36ch] text-sm leading-relaxed text-muted [&>a]:min-h-10 [&>a]:border-0 [&>a]:p-0 [&>a]:underline [&>a]:decoration-line [&>a]:underline-offset-4 [&>a:hover]:bg-transparent [&>a:hover]:decoration-accent [&>a>span]:hidden">
                  Change the words or say your own, and the list follows. It reads by rules, not with a model, so it can
                  miss an ask or a change of mind. Want more control over the prompt?{" "}
                  <OpenOptimizer />
                </p>
              </div>
            </Extra>

            <Extra
              title="A page graded, fixed and graded again"
              line={`${AUDIT_RULE_COUNT} checks on a page your agent built, and what to fix first.`}
            >
              <div id="demo" className="anchor-offset">
                <AuditRegrade level={4} yourPage={false} />
                <p className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-3 text-body text-muted">
                  Grade your own page, or try fonts, colours, ads and logos.
                  <Link className="btn-ghost" href="/demos">
                    Open tool demos
                  </Link>
                </p>
              </div>
            </Extra>

            <Extra
              title="A page designed from one brief"
              line="Three directions for one brand name, with logos, ad images and a palette."
            >
              <div id="pages" className="anchor-offset">
                <PagesDemo />
              </div>
            </Extra>

            <Extra
              title={`All ${BOX.reduce((sum, goal) => sum + goal.tools.length, 0)} tools`}
              line="The names your agent sees, sorted by what you want done."
            >
              {/* The header's Tools link lands here, and the browser opens the row for it. */}
              <ul id="tools" className="scroll-mt-[calc(var(--nav-h)+9rem)] border-b border-line/40">
                {BOX.map((goal) => (
                  <li
                    key={goal.id}
                    className="grid gap-x-10 gap-y-1 border-t border-line/40 py-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-baseline"
                  >
                    <h4 className="type-h4">{goal.want}</h4>
                    <p className="font-mono text-[12.5px] leading-relaxed text-muted">{goal.tools.join(", ")}</p>
                  </li>
                ))}
              </ul>
            </Extra>

            <ul className="grid gap-x-12 border-t border-line/40 pt-10 sm:grid-cols-2 lg:grid-cols-3">
              {FEATURES.map((feature) => (
                <li key={feature.name} className="pb-8">
                  <h3 className="type-h4">{feature.name}</h3>
                  <p className="type-small mt-1.5 max-w-[44ch]">{feature.what}</p>
                  <p className="flex flex-wrap gap-x-5">
                    {feature.links.map((link) =>
                      // /go takes speech, and only a full page load gives it its own microphone rule.
                      link.href === "/go" ? (
                        <a key={link.href} href={link.href} className={FEATURE_LINK}>{link.label}</a>
                      ) : (
                        <Link key={link.href} href={link.href} className={FEATURE_LINK}>{link.label}</Link>
                      ),
                    )}
                  </p>
                </li>
              ))}
            </ul>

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
