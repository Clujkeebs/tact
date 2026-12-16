import type { Metadata } from "next";
import Link from "next/link";
import { GoComposer } from "@/components/go-composer";
import { SiteFooter } from "@/components/site-footer";
import { SiteNav } from "@/components/site-nav";
import { claudeConnectorLink } from "@/lib/activation";
import { appUrl } from "@/lib/env";
import { PLANS } from "@/lib/plans";
import { metadataFor, PAGE_SEO } from "@/lib/seo";

export const metadata: Metadata = metadataFor(PAGE_SEO.redesign);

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
  ["Grade it again", "Tact compares before and after. It stops at a B or better and never ships a regression."],
] as const;

const EXAMPLES = [
  "Make my vibecoded app look and convert like a real product",
  "Redesign my landing page so it stops looking AI-generated",
  "Polish my SaaS dashboard: type, colour, spacing and empty states",
] as const;

export default function RedesignPage() {
  const connect = claudeConnectorLink(`${appUrl()}/mcp`);
  const pro = PLANS.pro.priceMonthly;
  return (
    <>
      <SiteNav />
      <main id="main-content" tabIndex={-1}>
        <section className="container-page py-12 lg:py-16">
          <div className="grid gap-10 lg:grid-cols-[1.1fr_0.9fr] lg:items-start">
            <div>
              <h1 className="font-heading text-4xl tracking-tight sm:text-5xl">Your AI-built app works. Now make it look like you meant it.</h1>
              <p className="mt-4 max-w-xl text-lg leading-relaxed text-muted">
                Tact gives the agent you already use a designer&rsquo;s brief and a grader. It audits your page, writes the spec, has your agent
                rebuild it in your own code, and grades it again until it passes.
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
          <div className="mt-8 overflow-x-auto">
            <table className="w-full min-w-[36rem] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-line/60 text-muted">
                  <th scope="col" className="w-1/2 py-3 pr-6 font-medium">Looks generated</th>
                  <th scope="col" className="w-1/2 py-3 font-medium text-ink">After Tact</th>
                </tr>
              </thead>
              <tbody>
                {TELLS.map(([before, after]) => (
                  <tr key={before} className="border-b border-line/40 align-top">
                    <td className="py-4 pr-6 leading-relaxed text-muted line-through decoration-line">{before}</td>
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
              <h2 className="font-heading text-3xl tracking-tight">An agency, or your own agent</h2>
              <p className="mt-4 max-w-md leading-relaxed text-muted">
                Design agencies that fix AI-built apps quote from about $1,500 for a single landing page and one to two weeks. Tact puts the same
                audit, spec and review inside the agent that already has your code.
              </p>
            </div>
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-line/60 text-muted">
                  <th scope="col" className="py-3 pr-4 font-medium"><span className="sr-only">Compared on</span></th>
                  <th scope="col" className="py-3 pr-4 font-medium">Design agency</th>
                  <th scope="col" className="py-3 font-medium text-ink">Tact in your agent</th>
                </tr>
              </thead>
              <tbody>
                {[
                  ["Price", "From about $1,500 a page", `Free to start, Pro is $${pro} a month`],
                  ["Time", "One to two weeks", "One sitting with your agent"],
                  ["Who edits the code", "A handoff you implement", "Your agent, in your repo"],
                  ["The next change", "A new quote", "Ask again"],
                ].map(([row, agency, tact]) => (
                  <tr key={row} className="border-b border-line/40 align-top">
                    <th scope="row" className="py-4 pr-4 font-medium">{row}</th>
                    <td className="py-4 pr-4 text-muted">{agency}</td>
                    <td className="py-4">{tact}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
