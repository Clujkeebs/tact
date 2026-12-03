import type { Metadata } from "next";
import Link from "next/link";
import { InstallTabs } from "@/components/install-tabs";
import { LiveDemo } from "@/components/live-demo";
import { PricingCards } from "@/components/pricing-cards";
import { SiteFooter } from "@/components/site-footer";
import { SiteNav } from "@/components/site-nav";
import { COPY_FORMULAS } from "@/data/copy-formulas";
import { FONT_PAIRS } from "@/data/font-pairs";
import { LAYOUT_PATTERNS } from "@/data/layout-patterns";
import { PALETTES } from "@/data/palettes";
import { appUrl, stripeReadiness } from "@/lib/env";
import { metadataFor, PAGE_SEO } from "@/lib/seo";
import { AUDIT_RULE_COUNT } from "@/lib/tools/audit-page";
import { TOOL_LIST, type ToolName } from "@/lib/tools";
import { activationSnippetsFor } from "@/lib/tools/examples";

export const metadata: Metadata = metadataFor(PAGE_SEO.home);

const TOOL_META: Record<ToolName, { verb: string; blurb: string; sample: string }> = {
  pick_fonts: {
    verb: "Type",
    blurb: "Ranked Google Fonts pairings with a full type scale, CSS variables, a Tailwind config and the reasoning.",
    sample: '"heading": "Space Grotesk"',
  },
  pick_colors: {
    verb: "Colour",
    blurb: "WCAG-checked palettes with semantic roles, measured contrast ratios and ready-to-paste tokens.",
    sample: '"accent": "#D8F45C"',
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
  get_layout_patterns: {
    verb: "Layout",
    blurb: "The proven section order for the page type, with copy notes, conversion tips and Tailwind markup.",
    sample: '"page_type": "pricing"',
  },
};

const COMPARISON = [
  {
    dimension: "Same brief",
    prompt: "Different tokens on every call",
    taste: "Deterministic dataset, same answer, cached",
  },
  {
    dimension: "Accessibility",
    prompt: '"Looks fine to me"',
    taste: "Contrast ratios measured against WCAG 2.2 AA",
  },
  {
    dimension: "Critique",
    prompt: "Generic advice, ranked by nothing",
    taste: `${AUDIT_RULE_COUNT} checks, ordered by impact ÷ effort`,
  },
  {
    dimension: "Cost",
    prompt: "Full token spend every time",
    taste: "Cache hits are free; Claude only writes copy",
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
    a: "Curated, hand-checked datasets: 49 font pairings, 39 palettes, 16 layout patterns and 68 copy formulas. The colour tool recomputes contrast on every response, and the audit runs on your actual markup — the datasets are the starting point, not the answer.",
  },
  {
    q: "Is my content used for training?",
    a: "No. Inputs are hashed and cached so repeat calls are free, and copy briefs go to Claude only when you call optimize_copy. We do not train models on your content.",
  },
  {
    q: "Can I self-host it?",
    a: "Yes. It is a Next.js app with a Supabase schema, or a local JSON store if you skip Supabase. The README covers local setup and deployment.",
  },
];

export default function HomePage() {
  const base = appUrl();
  const billingEnabled = stripeReadiness().ready;

  const session = `$ claude mcp add --transport http taste ${base}/api/mcp

  ✓ connected · ${TOOL_LIST.length} tools

> pick_fonts
  { "vibe": "technical, editorial",
    "industry": "developer tools" }

{
  "pairs": [{
    "heading": { "family": "Space Grotesk" },
    "body":    { "family": "Inter" },
    "scale":   { "display": "3.75rem / 1.05" },
    "rationale": "Quirky terminals make a
      technical product feel opinionated;
      Inter stays invisible in UI copy."
  }],
  "meta": { "usage": { "remaining": 49 } }
}`;

  const stats = [
    { value: "6", label: "tools, one key" },
    { value: String(FONT_PAIRS.length), label: "font pairings" },
    { value: String(PALETTES.length), label: "accessible palettes" },
    { value: String(AUDIT_RULE_COUNT), label: "audit checks" },
  ];

  return (
    <>
      <SiteNav />
      <main>
        {/* Hero */}
        <section className="relative overflow-hidden border-b border-line/30">
          <div className="grid-bg absolute inset-0 opacity-[0.28]" aria-hidden="true" />
          <div
            className="absolute -top-48 left-1/2 h-96 w-[56rem] -translate-x-1/2 rounded-full bg-accent/[0.07] blur-3xl"
            aria-hidden="true"
          />
          <div className="container-page relative grid grid-cols-1 gap-14 py-20 lg:grid-cols-[1.06fr_0.94fr] lg:items-center lg:py-28">
            <div className="min-w-0 animate-rise">
              <p className="inline-flex items-center gap-2 rounded-full border border-line/50 bg-surface/60 px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.16em] text-muted">
                <span className="h-1.5 w-1.5 rounded-full bg-accent" aria-hidden="true" />
                v1 · MCP + REST · for AI agents
              </p>

              <h1 className="mt-6 text-display font-semibold text-ink">
                Your agent can build a page.
                <span className="block text-accent">Give it taste.</span>
              </h1>

              <p className="mt-6 max-w-xl text-lg leading-relaxed text-muted">
                Taste is the design and conversion intelligence API for coding agents. The tools return structured
                JSON for type, colour, copy, imagery, layout and CRO — WCAG-checked, cacheable, and ready to apply.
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

              <p className="mt-4 font-mono text-[11px] uppercase tracking-wide text-muted">
                No card · 2-minute setup · Claude Code, Cursor, Claude Desktop
              </p>
            </div>

            <div className="relative min-w-0">
              <div className="absolute -inset-6 rounded-[2rem] bg-accent/[0.06] blur-2xl" aria-hidden="true" />
              <div className="relative overflow-hidden rounded-2xl border border-line/50 bg-surface/80 shadow-2xl">
                <div className="flex items-center gap-2 border-b border-line/40 px-4 py-2.5">
                  <span className="h-2 w-2 rounded-full bg-danger/70" aria-hidden="true" />
                  <span className="h-2 w-2 rounded-full bg-warning/70" aria-hidden="true" />
                  <span className="h-2 w-2 rounded-full bg-success/70" aria-hidden="true" />
                  <span className="ml-2 font-mono text-[11px] text-muted">claude · taste</span>
                  <span className="ml-auto rounded-full border border-line/50 px-2 py-0.5 font-mono text-[9px] uppercase tracking-wide text-muted">
                    illustrative
                  </span>
                </div>
                <pre tabIndex={0} className="max-h-[430px] w-full max-w-full overflow-auto p-5 font-mono text-[11.5px] leading-relaxed text-ink/85">
                  <code>{session}</code>
                </pre>
              </div>
            </div>
          </div>
        </section>

        {/* Real numbers */}
        <section className="border-b border-line/30">
          <div className="container-page grid grid-cols-2 gap-y-8 py-10 sm:grid-cols-4">
            {stats.map((stat) => (
              <div key={stat.label}>
                <p className="font-heading text-3xl font-semibold tracking-tight text-ink">{stat.value}</p>
                <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.14em] text-muted">{stat.label}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Tools */}
        <section id="tools" className="border-b border-line/30 py-20 lg:py-24">
          <div className="container-page">
            <div className="max-w-2xl">
              <p className="eyebrow">The toolkit</p>
              <h2 className="mt-3 font-heading text-3xl font-semibold tracking-tight sm:text-4xl">
                Six decisions your agent should not guess at.
              </h2>
              <p className="mt-4 text-muted">
                Each tool returns the decision, the tokens to apply, and the reasoning — in one call, with a stable
                schema.
              </p>
            </div>

            <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {Object.entries(TOOL_META).map(([name, meta], index) => (
                <article key={name} className="card group flex flex-col p-5 transition hover:border-line/70">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted">
                      0{index + 1} · {meta.verb}
                    </span>
                    <span className="font-mono text-[10px] text-muted/60">↗</span>
                  </div>
                  <h3 className="mt-3 font-mono text-[13px] text-accent">{name}</h3>
                  <p className="mt-2 flex-1 text-sm leading-relaxed text-muted">{meta.blurb}</p>
                  <p className="mt-4 truncate rounded-md border border-line/30 bg-background/60 px-2.5 py-1.5 font-mono text-[10.5px] text-ink/70">
                    {meta.sample}
                  </p>
                </article>
              ))}
            </div>

            <div className="mt-6 flex flex-col gap-3 border-t border-line/30 pt-5 sm:flex-row sm:items-center sm:justify-between">
              <p className="font-mono text-[11px] uppercase tracking-wide text-muted">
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

        {/* Live demo */}
        <section id="demo" className="border-b border-line/30 py-20 lg:py-24">
          <div className="container-page">
            <div className="mb-10 flex flex-wrap items-end justify-between gap-6">
              <div className="max-w-2xl">
                <p className="eyebrow">Live demo</p>
                <h2 className="mt-3 font-heading text-3xl font-semibold tracking-tight sm:text-4xl">
                  Real output, not a screenshot.
                </h2>
                <p className="mt-4 text-muted">
                  Pick a vibe and run the call. This is the same handler, schema and cache the paid API uses.
                </p>
              </div>
              <p className="font-mono text-[11px] uppercase tracking-wide text-muted">
                no key required · rate-limited per IP
              </p>
            </div>
            <LiveDemo />
          </div>
        </section>

        {/* Why a tool */}
        <section className="border-b border-line/30 py-20 lg:py-24">
          <div className="container-page grid gap-12 lg:grid-cols-[0.85fr_1.15fr] lg:items-start">
            <div>
              <p className="eyebrow">Why not just prompt it</p>
              <h2 className="mt-3 font-heading text-3xl font-semibold tracking-tight sm:text-4xl">
                Taste is a system, not a better prompt.
              </h2>
              <p className="mt-4 text-muted">
                Prompting is great at prose and bad at guarantees. The things that make a page convert — measured
                contrast, CTA placement, trust signals, section order — are checkable, so they should be checked.
              </p>
              <p className="mt-4 text-sm leading-relaxed text-muted">
                Deterministic tools answer instantly and cost almost nothing. The one generative tool,{" "}
                <code className="font-mono text-ink">optimize_copy</code>, uses Claude and falls back to curated
                formulas if the model is unavailable.
              </p>
            </div>

            <div className="overflow-hidden rounded-2xl border border-line/40">
              <table className="w-full border-collapse text-left text-sm">
                <caption className="sr-only">Prompting compared with the Taste API</caption>
                <thead>
                  <tr className="border-b border-line/40 bg-surface/60">
                    <th scope="col" className="px-4 py-3 font-mono text-[10px] uppercase tracking-wide text-muted">
                      Dimension
                    </th>
                    <th scope="col" className="px-4 py-3 font-mono text-[10px] uppercase tracking-wide text-muted">
                      Prompting
                    </th>
                    <th scope="col" className="px-4 py-3 font-mono text-[10px] uppercase tracking-wide text-accent">
                      Taste
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {COMPARISON.map((row) => (
                    <tr key={row.dimension} className="border-b border-line/30 last:border-0">
                      <th scope="row" className="px-4 py-3.5 text-left font-medium text-ink">
                        {row.dimension}
                      </th>
                      <td className="px-4 py-3.5 text-muted">{row.prompt}</td>
                      <td className="px-4 py-3.5 text-ink">{row.taste}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* Install */}
        <section id="install" className="border-b border-line/30 py-20 lg:py-24">
          <div className="container-page grid grid-cols-1 gap-12 lg:grid-cols-[0.8fr_1.2fr] lg:items-center">
            <div>
              <p className="eyebrow">Install</p>
              <h2 className="mt-3 font-heading text-3xl font-semibold tracking-tight sm:text-4xl">
                Two minutes from key to first call.
              </h2>
              <ol className="mt-6 space-y-4 text-sm text-muted">
                <li className="flex gap-3">
                  <span className="font-mono text-accent">01</span>
                  <span>
                    <span className="text-ink">Create a free key</span> in the dashboard. 50 calls a month, no card.
                  </span>
                </li>
                <li className="flex gap-3">
                  <span className="font-mono text-accent">02</span>
                  <span>
                    <span className="text-ink">Paste the snippet</span> for your client. The server is stateless
                    Streamable HTTP — nothing to run locally.
                  </span>
                </li>
                <li className="flex gap-3">
                  <span className="font-mono text-accent">03</span>
                  <span>
                    <span className="text-ink">Ask your agent</span> to build the page. It will call the tools,
                    apply the tokens, and audit the result.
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
        <section id="pricing" className="border-b border-line/30 py-20 lg:py-24">
          <div className="container-page">
            <div className="mx-auto max-w-2xl text-center">
              <p className="eyebrow">Pricing</p>
              <h2 className="mt-3 font-heading text-3xl font-semibold tracking-tight sm:text-4xl">
                Priced per call, not per seat.
              </h2>
              <p className="mt-4 text-muted">
                Start free. Upgrade when your agent gets busy. Cache hits never count against the quota.
              </p>
            </div>
            <div className="mt-12">
              <PricingCards billingEnabled={billingEnabled} />
            </div>
            <p className="mt-6 text-center text-xs text-muted">
              Every plan includes every tool, REST and MCP. Builder adds priority support and the
              highest self-serve quota.
            </p>
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="py-20 lg:py-24">
          <div className="container-page grid gap-10 lg:grid-cols-[0.7fr_1.3fr]">
            <div>
              <p className="eyebrow">FAQ</p>
              <h2 className="mt-3 font-heading text-3xl font-semibold tracking-tight">The questions that decide it.</h2>
              <p className="mt-4 text-sm leading-relaxed text-muted">
                Still unsure? The docs include every request and response, generated from the live schemas.
              </p>
              <Link href="/docs" className="mt-4 inline-block text-sm text-accent link-underline">
                Read the docs
              </Link>
            </div>
            <div className="divide-y divide-line/30 border-y border-line/30">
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
        <section className="relative overflow-hidden border-t border-line/30 bg-surface/40">
          <div className="grid-bg absolute inset-0 opacity-20" aria-hidden="true" />
          <div className="container-page relative py-20 text-center">
            <h2 className="mx-auto max-w-2xl font-heading text-3xl font-semibold tracking-tight sm:text-4xl">
              The next page your agent ships can look designed.
            </h2>
            <p className="mx-auto mt-4 max-w-xl text-muted">
              50 calls, no card. One key unlocks the toolkit over REST and MCP.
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
    </>
  );
}
