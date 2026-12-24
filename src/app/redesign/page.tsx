import { visuals } from "@/lib/visual-library";
import { selection } from "@/lib/projects/design-selection";
import { DesignDirections } from "@/components/design-directions";
import { BRIEFS } from "@/components/design-strip";
import type { Metadata } from "next";
import Link from "next/link";
import { GoComposer } from "@/components/go-composer";
import { SiteFooter } from "@/components/site-footer";
import { SiteNav } from "@/components/site-nav";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { JsonLd } from "@/components/json-ld";
import { claudeConnectorLink } from "@/lib/activation";
import { appUrl } from "@/lib/env";
import { breadcrumbSchema, breadcrumbs, metadataFor, PAGE_SEO } from "@/lib/seo";

export const metadata: Metadata = metadataFor(PAGE_SEO.redesign);

const trail = [{ name: "Design directions", path: "/redesign" }];

/** What gives a generated app away, and what Tact has the agent do instead. */
const TELLS = [
  ["The same purple gradient and soft glow as every other launch", "A palette picked for your product and audience, every text pair checked for contrast"],
  ["Inter at one weight, everything centred", "A type pairing with a real scale, and a layout that leads with one thing"],
  ["Rows of identical rounded cards with emoji icons", "Sections shaped by what they say: a sequence gets steps, a comparison gets a table"],
  ["Headlines that could sell anything", "Copy that names your user, their problem and what changes for them"],
  ["Placeholder proof and stock smiles", "Only real numbers and real screenshots, or none at all"],
  ["Looks fine on a laptop, breaks on a phone", "Checked at phone width, with focus states and reduced motion"],
] as const;

const STEPS = [
  ["Grade it", "Tact audits the live page and returns a grade with the fixes that matter most, in order."],
  ["Spec it", "It writes a design spec for your product: type, colour, layout and copy, with the reasons."],
  ["Rebuild it", "Your agent edits your own code, in your repo, one fix at a time."],
  ["Grade it again", "Tact compares before and after. Ask your agent to inspect any regressions before shipping."],
] as const;

const EXAMPLES = [
  "Make my vibecoded app look and convert like a real product",
  "Redesign my landing page so it stops looking AI-generated",
  "Polish my SaaS dashboard: type, colour, spacing and empty states",
] as const;

/** A brand name typed in the home page demo arrives as plain text: one line, no longer than the Brand field allows. */
function carried(value: string | string[] | undefined) {
  if (typeof value !== "string") return undefined;
  return value.replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, 26) || undefined;
}

export default async function RedesignPage({searchParams}: {searchParams: Promise<{refs?: string; kind?: string | string[]; brand?: string | string[]}>}) {
  const { refs, kind, brand } = await searchParams;
  const chosen = selection(refs);
  const example = BRIEFS.findIndex(brief => brief.photo === kind);
  const connect = claudeConnectorLink(`${appUrl()}/mcp`);
  return (
    <>
      <SiteNav />
      <main id="main-content" tabIndex={-1}>
        <div className="container-page pt-5"><Breadcrumbs items={breadcrumbs(trail)} /></div>
        {refs && !chosen && <p role="alert" className="container-page py-4">Unknown or duplicate selection. Choose up to two reviewed references.</p>}
        <DesignDirections briefs={BRIEFS} initial={{ kind: example < 0 ? 0 : example, brand: carried(brand) }}
          chosen={chosen} options={chosen ? visuals.map(({site}) => ({ name:site.name, slug:site.slug })) : []} />
        <section id="review" className="container-page border-t border-line/60 py-12 lg:py-16">
          <div className="grid gap-10 lg:grid-cols-[1.1fr_0.9fr] lg:items-start">
            <div>
              <h2 className="font-heading text-4xl tracking-tight sm:text-5xl">Already have a site?</h2>
              <p className="mt-4 max-w-xl text-lg leading-relaxed text-muted">
                Give your agent the page and what you want to keep. Tact can audit the current design, guide the changes and compare the result.
              </p>
              <div className="mt-8">
                <GoComposer examples={EXAMPLES} label="What should look better?" />
              </div>
              <p className="mt-4 text-sm text-muted">
                Not connected yet?{" "}
                <a href={connect} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4 hover:text-ink">
                  Add Tact to Claude
                </a>{" "}
                or see <Link href="/docs" className="underline underline-offset-4 hover:text-ink">every other app</Link>.
              </p>
            </div>
            <div>
              <h2 className="font-heading text-2xl tracking-tight">How it runs</h2>
              <ol className="mt-5 space-y-4">
                {STEPS.map(([title, body], index) => (
                  <li key={title} className="flex gap-4">
                    <span className="font-heading text-lg text-accent" aria-hidden="true">
                      {index + 1}
                    </span>
                    <div>
                      <p className="font-medium">{title}</p>
                      <p className="mt-1 text-sm leading-relaxed text-muted">{body}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </section>

        <section className="container-page border-t border-line/60 py-12 lg:py-16">
          <h2 className="max-w-2xl font-heading text-3xl tracking-tight">What gives a generated app away, and what your agent does instead</h2>
          <div className="mt-8">
            <table aria-label="Common design issues and fixes" className="w-full table-fixed border-collapse text-left text-sm [overflow-wrap:anywhere]">
              <thead>
                <tr className="border-b border-line/60 text-muted">
                  <th scope="col" className="w-1/2 py-3 pr-6 font-medium">Looks generated</th>
                  <th scope="col" className="w-1/2 py-3 font-medium text-ink">After Tact</th>
                </tr>
              </thead>
              <tbody>
                {TELLS.map(([before, after]) => (
                  <tr key={before} className="border-b border-line/40 align-top">
                    <td className="py-4 pr-6 leading-relaxed text-muted">{before}</td>
                    <td className="py-4 leading-relaxed">{after}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="container-page border-t border-line/60 py-12 lg:py-16">
          <div className="grid gap-10 lg:grid-cols-[0.9fr_1.1fr]">
            <div>
              <h2 className="font-heading text-3xl tracking-tight">Which file or prompt do I need?</h2>
              <p className="mt-4 max-w-md leading-relaxed text-muted">
                Use the comparison prompt when you want your agent to explore alternatives. After you choose,
                keep DESIGN.md in your repository so another session can follow the same decisions.
              </p>
              <a href="#directions" className="link-underline mt-4 inline-flex min-h-10 items-center text-accent">Compare directions</a>
            </div>
            <table aria-label="Design exports" className="w-full table-fixed border-collapse text-left text-sm [overflow-wrap:anywhere]">
              <thead>
                <tr className="border-b border-line/60 text-muted">
                  <th scope="col" className="w-2/5 py-3 pr-4 font-medium">Export</th>
                  <th scope="col" className="py-3 font-medium text-ink">What it gives your agent</th>
                </tr>
              </thead>
              <tbody>
                {[
                  ["Three-option prompt", "One brief and selected references. Your agent proposes three layouts and waits for your choice."],
                  ["DESIGN.md", "The chosen layout, type scale, colors, navigation, motion and acceptance checks."],
                  ["Build prompt", "Instructions to implement the chosen direction with existing content and test the result."],
                ].map(([row, description]) => (
                  <tr key={row} className="border-b border-line/40 align-top">
                    <th scope="row" className="py-4 pr-4 font-medium">{row}</th>
                    <td className="py-4">{description}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </main>
      <SiteFooter />
      <JsonLd data={breadcrumbSchema(trail)} />
    </>
  );
}
