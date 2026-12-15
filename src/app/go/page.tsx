import type { Metadata } from "next";
import Link from "next/link";
import { GoComposer } from "@/components/go-composer";
import { SiteFooter } from "@/components/site-footer";
import { SiteNav } from "@/components/site-nav";
import { claudeConnectorLink } from "@/lib/activation";
import { appUrl } from "@/lib/env";
import { metadataFor, PAGE_SEO } from "@/lib/seo";

export const metadata: Metadata = metadataFor(PAGE_SEO.go);

const LOOP = [
  ["Research", "It reads widely on how people reach the goal and keeps only what several sources agree on."],
  ["Plan", "It writes the plan as rules with numbers and a stop rule, and checks it before acting."],
  ["Ask once", "Every login, account and limit it needs comes in one message. It keeps working while you answer."],
  ["Do", "It uses your connected tools, and works sites with no connector through your own signed-in browser (Claude in Chrome or computer use). It runs small first, logs every action with its reason, and never crosses a limit you set."],
  ["Adjust", "When results fall short it finds why, changes one thing and goes again, until the goal is met or a stop rule ends it."],
] as const;

export default function GoPage() {
  const connect = claudeConnectorLink(`${appUrl()}/mcp`);
  return (
    <>
      <SiteNav />
      <main id="main-content" tabIndex={-1}>
        <section className="container-page py-12 lg:py-16">
          <div className="grid gap-10 lg:grid-cols-[1.1fr_0.9fr] lg:items-start">
            <div>
              <h1 className="font-heading text-4xl tracking-tight sm:text-5xl">Say the goal. Your agent keeps going until it is done.</h1>
              <p className="mt-4 max-w-xl text-lg leading-relaxed text-muted">
                Tact runs inside the agent you already use, in Claude, ChatGPT or your terminal. Give it a goal, not a list of steps.
              </p>
              <div className="mt-8">
                <GoComposer />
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
              <h2 className="font-heading text-2xl tracking-tight">What happens after you press run</h2>
              <ol className="mt-5 space-y-4">
                {LOOP.map(([title, body], index) => (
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
              <div className="mt-8 rounded-md border border-line/60 p-4 text-sm leading-relaxed text-muted">
                <p className="font-medium text-ink">Lines it does not cross</p>
                <p className="mt-2">
                  It never asks for a seed phrase or private key, trades only inside the limits you set and paper-trades first,
                  posts only from your own accounts after you approve the batch, and uses websites the way their terms allow.
                </p>
              </div>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
