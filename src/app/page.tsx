import { PLANS } from "@/lib/plans";
import { MissionDemo } from "@/components/mission-demo";
import type { Metadata } from "next";
import Link from "next/link";
import brand from "@/data/brand.generated.json";
import { InstallTabs } from "@/components/install-tabs";
import { LiveDemo } from "@/components/live-demo";
import { PricingCards } from "@/components/pricing-cards";
import { LIBRARY_SIZE } from "@/lib/templates/library";
import { Showcase } from "@/components/showcase";
import { TemplateWall } from "@/components/template-wall";
import { SiteFooter } from "@/components/site-footer";
import { SiteNav } from "@/components/site-nav";
import { COPY_FORMULAS } from "@/data/copy-formulas";
import { FONT_PAIRS } from "@/data/font-pairs";
import { LAYOUT_PATTERNS } from "@/data/layout-patterns";
import { PALETTES } from "@/data/palettes";
import { appUrl, stripeReadiness } from "@/lib/env";
import { JsonLd } from "@/components/json-ld";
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
 * The page follows the order `design_page` returns for a saas_landing brief:
 * hero → proof → problem/solution → feature ladder → how it works → objection
 * handling → final CTA. The demo and pricing sit inside that order because the
 * product needs them to be usable; the bands themselves are hand-applied.
 */

const TOOL_META = {
  pick_fonts: {
    verb: "Type",
    blurb: "Ranked Google Fonts pairings with a full type scale, CSS variables, a Tailwind config and the reasoning.",
    sample: `"heading": "${brand.font.heading.family}"`,
  },
  pick_colors: {
    verb: "Colour",
    blurb: "WCAG-checked palettes with semantic roles, measured contrast ratios and ready-to-paste tokens.",
    sample: '"accent": "#FAFAF9"',
  },
  optimize_copy: {
    verb: "Copy",
    blurb: "Headlines, CTAs and value props written with named conversion frameworks, each with a rationale.",
    sample: '"framework": "PAS"',
  },
  choose_images: {
    verb: "Imagery",
    blurb: "Art direction that converts for the niche, plus Unsplash and Pexels search queries and alt text.",
    sample: '"style": "editorial product"',
  },
  audit_page: {
    verb: "Audit",
    blurb: `${AUDIT_RULE_COUNT} deterministic checks scored 0–100 across hierarchy, CTA, trust, clarity, mobile and speed.`,
    sample: '"overall": 78',
  },
  verify_fix: {
    verb: "Verify",
    blurb: "Audits the old and the new page with the same checks, then shows the score delta, resolved findings and any regressions.",
    sample: '"verdict": "improved"',
  },
  get_layout_patterns: {
    verb: "Layout",
    blurb: "The proven section order for the page type, with copy notes, conversion tips and Tailwind markup.",
    sample: '"page_type": "pricing"',
  },
  design_page: {
    verb: "Design",
    blurb: "One brief becomes a whole page spec: page grid, layout, type scale, WCAG palette, spacing tokens and section classes.",
    sample: '"confidence": "exact"',
  },
  design_logo: {
    verb: "Logo",
    blurb: "A logo brief your agent draws from, nine gates its mark has to pass, and the lockups, app icon and favicon built around it.",
    sample: '"review": { "passes": true }',
  },
  make_creatives: {
    verb: "Creatives",
    blurb: "On-brand social and ad images at every placement's exact size, with safe zones and copy-length checks.",
    sample: '"format": "instagram_story"',
  },
} satisfies Record<ToolName, { verb: string; blurb: string; sample: string }>;

// Plain stroke glyphs in the house style: 1.5px, round caps, currentColor. Keyed
// by tool, so the registry-driven ladder cannot show a card without one.
const ICONS: Record<ToolName, React.ReactNode> = {
  pick_fonts: <path d="M4 6V4h16v2M9 20h6M12 4v16" />,
  pick_colors: (
    <>
      <circle cx="9" cy="12" r="5" />
      <circle cx="15" cy="12" r="5" />
    </>
  ),
  optimize_copy: <path d="M4 6h16M4 12h10M4 18h13" />,
  choose_images: (
    <>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M3 16l5-5 4 4 3-3 6 6" />
    </>
  ),
  audit_page: (
    <>
      <path d="M21 12a9 9 0 1 1-9-9" />
      <path d="M12 12l5-5" />
    </>
  ),
  verify_fix: <path d="M4 12l5 5L20 6" />,
  get_layout_patterns: (
    <>
      <rect x="3" y="3" width="7" height="7" rx="1" />
      <rect x="14" y="3" width="7" height="7" rx="1" />
      <rect x="3" y="14" width="7" height="7" rx="1" />
      <rect x="14" y="14" width="7" height="7" rx="1" />
    </>
  ),
  design_page: <path d="M4 20l4-1 11-11-3-3L5 16l-1 4zM14 6l3 3" />,
  design_logo: <path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z" />,
  make_creatives: (
    <>
      <rect x="3" y="3" width="18" height="18" rx="3" />
      <path d="M12 8v8M8 12h8" />
    </>
  ),
};

// The ladder follows the registry: a new tool cannot be listed in the API and
// forgotten on the landing page, and removing one cannot leave a stale card.
const TOOLS = TOOL_LIST.map((tool) => ({ name: tool.name, ...TOOL_META[tool.name] }));

const COACH = [
  {
    tool: "recall · remember",
    title: "It learns you",
    body: "Your rules, your stack, your brand facts, how you like things done. Said once, applied in every session after, in every client.",
  },
  {
    tool: "lessons",
    title: "It learns from its mistakes",
    body: "When a step fails, the reason is saved. The next plan that touches the same thing gets the warning before it starts.",
  },
  {
    tool: "review_plan",
    title: "It thinks before it builds",
    body: "Plans are challenged first: no check that proves the work, a delete or deploy with nothing guarding it, a smaller version that ships today.",
  },
  {
    tool: "start_mission · next_step",
    title: "It finishes the job",
    body: "A goal becomes checked steps. Every reply is the next instruction, so the agent keeps going instead of handing work back half done.",
  },
  {
    tool: "save_checkpoint · context_budget",
    title: "It keeps the thread",
    body: "State is saved at each milestone and loaded back after a compaction or in a new session. It also says what to drop when context fills up.",
  },
  {
    tool: "export_rules",
    title: "It runs your rules and permissions",
    body: "One call writes CLAUDE.md, Cursor rules or AGENTS.md from what it has learned, with a safe permission list, so the rules hold even without a tool call.",
  },
] as const;

const COMPARISON = [
  {
    dimension: "Same brief",
    prompt: "Different tokens on every call",
    tact: "Deterministic dataset, same answer, cached",
  },
  {
    dimension: "Accessibility",
    prompt: "“Looks fine to me”",
    tact: "Contrast ratios measured against WCAG 2.2 AA",
  },
  {
    dimension: "Critique",
    prompt: "Generic advice, ranked by nothing",
    tact: `${AUDIT_RULE_COUNT} checks, ordered by impact ÷ effort`,
  },
  {
    dimension: "Cost",
    prompt: "Full token spend every time",
    tact: "Cache hits are free; Claude only writes copy",
  },
];

const FAQ = [
  {
    q: "Do I need an MCP client?",
    a: "No. Every tool is a plain HTTP endpoint under /api/v1 that takes JSON and returns JSON. MCP is the nicer path for Claude Code, Cursor and Claude Desktop, but curl works identically.",
  },
  {
    q: "What counts as a call?",
    a: "One successful tool invocation. Cache hits are logged but never bill against your quota. Failed validation returns 400 and does not count.",
  },
  {
    q: "What happens when I hit the limit?",
    a: "The tool returns a structured error with code usage_limit_exceeded and a message written to be quoted to your user, including the price and the upgrade link. No silent failures, no surprise overage charges.",
  },
  {
    q: "Where does the design data come from?",
    a: `Curated, hand-checked datasets: ${FONT_PAIRS.length} font pairings, ${PALETTES.length} palettes, ${LAYOUT_PATTERNS.length} layout patterns and ${COPY_FORMULAS.length} copy formulas. The colour tool recomputes contrast on every response, and the audit runs on your actual markup — the datasets are the starting point, not the answer.`,
  },
  {
    q: "Is my content used for training?",
    a: "No. Inputs are hashed and cached so repeat calls are free, and copy briefs go to Claude only when you call optimize_copy. We do not train models on your content.",
  },
  {
    q: "Can I self-host it?",
    a: "Yes. It is a Next.js app on Postgres (Neon, Supabase or any Postgres), or a local JSON store for development. The README covers local setup and deployment.",
  },
];

const SPEC_SWATCHES = ["background", "surface", "elevated", "text", "accent", "border"] as const;

export default function HomePage() {
  const base = appUrl();
  const billingEnabled = stripeReadiness().ready;
  const roles = brand.palette.roles;

  const stats = [
    { value: String(TOOL_LIST.length), label: "tools, one key" },
    { value: String(FONT_PAIRS.length), label: "font pairings" },
    { value: String(PALETTES.length), label: "accessible palettes" },
    { value: String(AUDIT_RULE_COUNT), label: "audit checks" },
  ];

  return (
    <>
      <SiteNav />
      <main id="main-content" tabIndex={-1}>
        {/* Hero */}
        <section className="relative overflow-hidden border-b border-line/40">
          <div className="grid-bg absolute inset-0 opacity-[0.22]" aria-hidden="true" />
          <div className="hero-atmosphere" aria-hidden="true" />
          <div className="container-page relative grid grid-cols-1 gap-14 py-16 lg:grid-cols-[1.05fr_0.95fr] lg:items-center lg:py-24">
            <div className="hero-seq min-w-0">
              <p className="inline-flex items-center gap-2.5 border border-line/60 bg-surface/60 px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.18em] text-muted">
                <span className="h-1 w-1 bg-accent" aria-hidden="true" />
                New · Memory · Plan review · Quality gates
              </p>

              <h1 className="mt-7 text-display text-ink">
                Bring any model.{" "}
                <span className="block italic text-ink/90">Tact makes it your agent.</span>
              </h1>

              <p className="mt-6 max-w-[48ch] text-body leading-relaxed text-muted">
                Tact is one MCP server that coaches whatever model you use. It learns your rules and your stack,
                challenges weak plans, keeps the thread across sessions, remembers its mistakes, and won&apos;t call a
                page done until it grades B or better on {AUDIT_RULE_COUNT} checks. Free to start, ${PLANS.pro.priceMonthly} a
                month after.
              </p>

              <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                <Link href="/login?next=/dashboard" className="btn-primary">
                  Start free — 50 calls
                  <span aria-hidden="true">→</span>
                </Link>
                <a href="#demo" className="btn-ghost">
                  Try a live call
                </a>
              </div>

              <p className="mt-5 font-mono text-[10.5px] uppercase tracking-[0.14em] text-muted">
                No card · two-minute setup · Claude Code, Cursor, Claude Desktop
              </p>
            </div>

            <aside className="relative min-w-0">
              <div className="hero-card relative rounded-panel border border-line/70 bg-surface/80 p-6 shadow-[0_40px_120px_-40px_rgba(250,250,249,0.22)]">
                <div className="flex items-center justify-between gap-4 font-mono text-[10px] uppercase tracking-[0.16em]">
                  <span className="text-ink">design_page</span>
                  <span className="text-muted">this page · v1</span>
                </div>

                <div className="mt-6 flex items-end justify-between gap-4 border-b border-line/50 pb-6">
                  <span className="font-heading text-[92px] leading-[0.8] tracking-[-0.04em] text-ink">Aa</span>
                  <div className="pb-1 text-right">
                    <p className="font-heading text-2xl leading-tight text-ink">{brand.font.heading.family}</p>
                    <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.14em] text-muted">
                      / {brand.font.body.family}
                    </p>
                  </div>
                </div>

                <dl className="mt-5 space-y-3 text-sm">
                  <div className="flex items-baseline justify-between gap-4">
                    <dt className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted">Palette</dt>
                    <dd className="text-ink">{brand.palette.name}</dd>
                  </div>
                  <div className="flex items-baseline justify-between gap-4">
                    <dt className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted">Contrast</dt>
                    <dd className="whitespace-nowrap text-ink">
                      {brand.palette.contrast.worst_ratio}:1 · {brand.palette.contrast.aaa_text ? "AAA" : "AA"}
                    </dd>
                  </div>
                  <div className="flex items-baseline justify-between gap-4">
                    <dt className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted">Sections</dt>
                    <dd className="text-ink">{brand.design.sections.length}</dd>
                  </div>
                </dl>

                <div className="fill-in mt-4 flex gap-1.5" aria-hidden="true">
                  {SPEC_SWATCHES.map((role, index) => (
                    <span
                      key={role}
                      className="h-6 flex-1 rounded-sm border border-line/40"
                      style={{ background: roles[role], ["--i" as string]: index }}
                      title={`${role}: ${roles[role]}`}
                    />
                  ))}
                </div>

                <div className="mt-6 border-t border-line/50 pt-4">
                  <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted">Section order</p>
                  <ol className="fill-in mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5 font-mono text-[10.5px] text-muted">
                    {brand.design.sections.map((section, index) => (
                      <li key={section.order} className="flex min-w-0 gap-2" style={{ ["--i" as string]: index + SPEC_SWATCHES.length }}>
                        <span className="text-muted">{String(section.order).padStart(2, "0")}</span>
                        <span className="truncate">{section.name}</span>
                      </li>
                    ))}
                  </ol>
                </div>
              </div>
              <p className="mt-3 font-mono text-[10px] uppercase tracking-[0.14em] text-muted">
                Generated by the tool it sells — not a mockup
              </p>
            </aside>
          </div>
        </section>

        {/* Template wall */}
        <section className="border-b border-line/40 py-12 sm:py-14" aria-labelledby="wall-heading">
          <div className="container-page flex flex-wrap items-end justify-between gap-4">
            <h2 id="wall-heading" className="max-w-[26ch] font-heading text-2xl leading-tight tracking-tight text-ink sm:text-3xl">
              {LIBRARY_SIZE.toLocaleString("en-US")} pages your agent can start from, every one audited.
            </h2>
            <Link href="/templates" className="text-sm text-ink link-underline">
              Browse the library
            </Link>
          </div>
          <div className="mt-8">
            <TemplateWall />
          </div>
        </section>

        {/* Proof strip */}
        <section className="border-b border-line/40 bg-surface">
          <div className="container-page py-10">
            <div className="grid grid-cols-2 gap-y-8 sm:grid-cols-4">
              {stats.map((stat) => (
                <div key={stat.label}>
                  <p className="font-heading text-4xl leading-none tracking-tight text-ink">{stat.value}</p>
                  <p className="mt-2 font-mono text-[10px] uppercase tracking-[0.14em] text-muted">{stat.label}</p>
                </div>
              ))}
            </div>
            <p className="mt-8 max-w-[70ch] border-t border-line/40 pt-5 text-sm leading-relaxed text-muted">
              No invented logos, no testimonial we have not earned. The proof is the dataset: deterministic output,
              measured contrast, and one cacheable answer per brief.
            </p>
          </div>
        </section>

        {/* What the coach does */}
        <section id="coach" className="scroll-mt-24 border-b border-line/40 py-16 sm:py-20">
          <div className="container-page">
            <p className="eyebrow">What it does for your agent</p>
            <h2 className="mt-4 max-w-[24ch] text-h2 text-ink">The model is smart. Tact makes it tactical.</h2>
            <p className="mt-4 max-w-prose text-muted">
              A model starts every session knowing nothing about you and stops when it thinks it is done. Tact fixes
              both, in Claude Code, Cursor, Codex or anything else that speaks MCP.
            </p>
            <ul className="mt-10 grid gap-px border border-line/50 bg-line/50 sm:grid-cols-2 lg:grid-cols-3">
              {COACH.map((item) => (
                <li key={item.title} className="bg-background p-6">
                  <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted">{item.tool}</p>
                  <h3 className="mt-3 font-heading text-xl leading-snug text-ink">{item.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted">{item.body}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Problem → solution */}
        <section className="border-b border-line/40 bg-surface">
          <div className="container-page grid gap-10 py-16 sm:py-20 lg:grid-cols-2 lg:items-start">
            <div>
              <p className="eyebrow">Why not just prompt it</p>
              <h2 className="mt-4 text-h2 text-ink">Prompting is good at prose. It is bad at guarantees.</h2>
              <p className="mt-5 max-w-[52ch] text-body leading-relaxed text-muted">
                The things that make a page convert — measured contrast, CTA placement, trust signals, section
                order — are checkable, so they should be checked. A model that guessed at them yesterday can guess
                differently today.
              </p>
              <p className="mt-4 max-w-[52ch] text-sm leading-relaxed text-muted">
                Tact turns those decisions into data: a deterministic dataset, one published schema, the reasoning
                attached. Judgement is a system, not a talent.
              </p>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <caption className="sr-only">Prompting compared with the Tact API</caption>
                <thead>
                  <tr className="border-b border-line/60">
                    <th scope="col" className="py-3 pr-4 font-mono text-[10px] uppercase tracking-[0.14em] text-muted">
                      Dimension
                    </th>
                    <th scope="col" className="px-4 py-3 font-mono text-[10px] uppercase tracking-[0.14em] text-muted">
                      Prompting
                    </th>
                    <th scope="col" className="px-4 py-3 font-mono text-[10px] uppercase tracking-[0.14em] text-ink">
                      Tact
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {COMPARISON.map((row) => (
                    <tr key={row.dimension} className="border-b border-line/40 last:border-0">
                      <th scope="row" className="py-4 pr-4 text-left font-medium text-ink">
                        {row.dimension}
                      </th>
                      <td className="px-4 py-4 text-muted">{row.prompt}</td>
                      <td className="px-4 py-4 text-ink">{row.tact}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* Feature ladder */}
        <section id="tools" className="reveal scroll-mt-24 border-b border-line/40 py-16 sm:py-20">
          <div className="container-page">
            <div className="max-w-[62ch]">
              <p className="eyebrow">The toolkit</p>
              <h2 className="mt-4 text-h2 text-ink">{TOOLS.length} tools. One key. No guessing.</h2>
              <p className="mt-5 text-body leading-relaxed text-muted">
                Each tool returns the decision, the tokens to apply, and the reasoning — in one call, with a stable
                schema.
              </p>
            </div>

            <div className="mt-12 grid grid-cols-2 gap-x-4 gap-y-7 sm:gap-x-8 sm:gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
              {TOOLS.map(({ name, ...meta }, index) => (
                <article key={name} className="group flex flex-col border-t border-line/60 pt-4 transition duration-300 hover:-translate-y-1 hover:border-ink/60 sm:pt-5">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted">
                      {String(index + 1).padStart(2, "0")} · {meta.verb}
                    </span>
                    <span className="font-mono text-[10px] text-muted" aria-hidden="true">
                      ↗
                    </span>
                  </div>
                  <div className="mt-4 flex flex-col items-start gap-2.5 sm:flex-row sm:items-center sm:gap-3">
                    <span
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-control border border-line/60 bg-surface text-ink transition duration-300 group-hover:border-ink/60 group-hover:bg-elevated"
                      aria-hidden="true"
                    >
                      <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                        {ICONS[name]}
                      </svg>
                    </span>
                    <h3 className="break-words font-mono text-[12.5px] text-ink sm:text-[13px]">{name}</h3>
                  </div>
                  <p className="mt-2 hidden text-sm leading-relaxed text-muted sm:block">{meta.blurb}</p>
                  <p className="mt-4 hidden truncate rounded-sm border border-line/40 bg-background/60 px-2.5 py-1.5 font-mono text-[10.5px] text-ink/70 sm:block">
                    {meta.sample}
                  </p>
                </article>
              ))}
            </div>

            <div className="mt-10 flex flex-col gap-3 border-t border-line/40 pt-5 sm:flex-row sm:items-center sm:justify-between">
              <p className="font-mono text-[10.5px] uppercase tracking-[0.12em] text-muted">
                + {LAYOUT_PATTERNS.length} layout patterns · {COPY_FORMULAS.length} copy formulas · one key
              </p>
              <p className="flex flex-wrap gap-x-4 gap-y-2 text-sm">
                <Link href="/font-pairing-generator" className="text-muted transition hover:text-ink">
                  Font pairing generator
                </Link>
                <Link href="/color-palette-generator" className="text-muted transition hover:text-ink">
                  Palette generator
                </Link>
                <Link href="/landing-page-audit" className="text-muted transition hover:text-ink">
                  Page audit
                </Link>
              </p>
            </div>
          </div>
        </section>

        <section id="missions" className="reveal scroll-mt-24 border-b border-line/40 py-16 sm:py-20">
          <div className="container-page">
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted">Mission mode · the coach</p>
            <h2 className="mt-4 max-w-[24ch] text-h2 text-ink">Give it a goal. It locks in until the page passes.</h2>
            <p className="mt-4 max-w-prose text-muted">
              Your agent calls <code className="font-mono text-[13px] text-ink">start_mission</code> once and Tact coaches
              it one checked step at a time, with the right skills for each. It can&apos;t call the page done until the
              audit says so.
            </p>
            <MissionDemo />
          </div>
        </section>

        {/* Showcase */}
        <section id="showcase" className="reveal scroll-mt-24 border-b border-line/40 py-16 sm:py-20">
          <span id="looks" className="block scroll-mt-24" aria-hidden="true" />
          <div className="container-page">
            <div className="mb-10 max-w-[62ch]">
              <h2 className="text-h2 text-ink">A brief in, a brand out.</h2>
              <p className="mt-5 text-body leading-relaxed text-muted">
                Pick a brief, then change the art direction. The page is rebuilt from the hero down each time: new
                composition, new graphics, new motion, with a palette and type pairing to match. These are live
                pages from the template library, not screenshots.
              </p>
            </div>
            <Showcase />
            <p className="mt-8 text-sm text-muted">
              Fictional brands.{" "}
              <Link href="/templates" className="text-ink link-underline">
                Browse all {LIBRARY_SIZE.toLocaleString("en-US")} templates
              </Link>
            </p>
          </div>
        </section>

        {/* Live demo */}
        <section id="demo" className="reveal scroll-mt-24 border-b border-line/40 py-16 sm:py-20">
          <div className="container-page">
            <div className="mb-10 flex flex-wrap items-end justify-between gap-6">
              <div className="max-w-[62ch]">
                <p className="eyebrow">Live demo</p>
                <h2 className="mt-4 text-h2 text-ink">Real output, not a screenshot.</h2>
                <p className="mt-5 text-body leading-relaxed text-muted">
                  Get a logo brief and have a mark checked, make ad creatives, pick type and colour, or audit a live page. Every tab runs the same
                  handler, schema and cache the paid API uses — and downloads the real files.
                </p>
              </div>
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted">
                no key required · rate-limited per IP
              </p>
            </div>
            <LiveDemo />
          </div>
        </section>

        {/* How it works */}
        <section id="install" className="reveal scroll-mt-24 border-b border-line/40 py-16 sm:py-20">
          <div className="container-page grid grid-cols-1 gap-12 lg:grid-cols-[0.8fr_1.2fr] lg:items-start">
            <div>
              <p className="eyebrow">How it works</p>
              <h2 className="mt-4 text-h2 text-ink">Two minutes from key to first call.</h2>
              <ol className="mt-7 space-y-5 text-sm text-muted">
                <li className="flex gap-4 border-t border-line/40 pt-4">
                  <span className="font-mono text-[10px] text-muted">01</span>
                  <span>
                    <span className="text-ink">Create a free key</span> in the dashboard. 50 calls a month, no card.
                  </span>
                </li>
                <li className="flex gap-4 border-t border-line/40 pt-4">
                  <span className="font-mono text-[10px] text-muted">02</span>
                  <span>
                    <span className="text-ink">Paste the snippet</span> for your client. The server is stateless
                    Streamable HTTP — nothing to run locally.
                  </span>
                </li>
                <li className="flex gap-4 border-t border-line/40 pt-4">
                  <span className="font-mono text-[10px] text-muted">03</span>
                  <span>
                    <span className="text-ink">Ask your agent</span> to design the page. It calls the tools, applies
                    the tokens, then audits the result.
                  </span>
                </li>
              </ol>
              <p className="mt-6 text-xs leading-relaxed text-muted">
                On an older Claude Desktop build, use{" "}
                <code className="font-mono text-ink">npx -y mcp-remote {base}/api/mcp</code> with the Authorization
                header. Cursor reads <code className="font-mono text-ink">.cursor/mcp.json</code>.
              </p>
            </div>
            <InstallTabs snippets={activationSnippetsFor(null)} />
          </div>
        </section>

        {/* Pricing */}
        <section id="pricing" className="reveal scroll-mt-24 border-b border-line/40 bg-surface py-16 sm:py-20">
          <div className="container-page">
            <div className="mx-auto max-w-[58ch] text-center">
              <p className="eyebrow">Pricing</p>
              <h2 className="mt-4 text-h2 text-ink">Priced per call, not per seat.</h2>
              <p className="mt-5 text-body leading-relaxed text-muted">
                Start free. Upgrade when your agent gets busy. Cache hits never count against the quota.
              </p>
            </div>
            <div className="mt-12">
              <PricingCards billingEnabled={billingEnabled} />
            </div>
          </div>
        </section>

        {/* Objection handling */}
        <section id="faq" className="reveal scroll-mt-24 py-16 sm:py-20">
          <div className="container-page grid gap-10 lg:grid-cols-[0.7fr_1.3fr]">
            <div>
              <p className="eyebrow">Objections</p>
              <h2 className="mt-4 text-h2 text-ink">The questions that decide it.</h2>
              <p className="mt-5 text-sm leading-relaxed text-muted">
                Still unsure? The docs include every request and response, generated from the live schemas.
              </p>
              <Link href="/docs" className="mt-4 inline-block text-sm text-ink link-underline">
                Read the docs
              </Link>
              <p className="mt-3 text-sm leading-relaxed text-muted">
                More questions:{" "}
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
                <details key={item.q} className="group py-4">
                  <summary className="flex cursor-pointer list-none items-start justify-between gap-4 text-sm font-medium text-ink">
                    {item.q}
                    <span className="mt-0.5 font-mono text-muted transition group-open:rotate-45" aria-hidden="true">
                      +
                    </span>
                  </summary>
                  <p className="mt-2 max-w-prose text-sm leading-relaxed text-muted">{item.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* Final CTA */}
        <section className="relative overflow-hidden border-t border-line/40 bg-elevated">
          <div className="grid-bg absolute inset-0 opacity-20" aria-hidden="true" />
          <div className="container-page relative py-20 text-center">
            <p className="eyebrow">Start with 50 calls</p>
            <h2 className="mx-auto mt-4 max-w-[26ch] text-h1 text-ink">
              The next page your agent ships can look designed.
            </h2>
            <p className="mx-auto mt-5 max-w-[48ch] text-body text-muted">
              One key unlocks the toolkit over REST and MCP. No card.
            </p>
            <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
              <Link href="/login?next=/dashboard" className="btn-primary">
                Get an API key
              </Link>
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
    </>
  );
}
