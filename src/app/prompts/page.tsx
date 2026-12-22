import { PromptOptimizer } from "@/components/prompt-optimizer";
import type { Metadata } from "next";
import Link from "next/link";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { CodeBlock } from "@/components/code-block";
import { JsonLd } from "@/components/json-ld";
import { PromptComposer } from "@/components/prompt-composer";
import { RepromptPlayground } from "@/components/reprompt-playground";
import { SiteFooter } from "@/components/site-footer";
import { SiteNav } from "@/components/site-nav";
import { MAX_JOBS } from "@/lib/agent/dictation";
import { appUrl } from "@/lib/env";
import { describePrompt, PROMPTS } from "@/lib/prompts/library";
import { DEFAULT_MAX_ATTEMPTS } from "@/lib/prompts/reprompt";
import { breadcrumbSchema, breadcrumbs, metadataFor, PAGE_SEO } from "@/lib/seo";
import { auditPage } from "@/lib/tools/audit-page";

export const metadata: Metadata = metadataFor(PAGE_SEO.prompts);

const crumbs = breadcrumbs([{ name: "Prompts", path: "/prompts" }]);

const GROUPS = [
  { category: "loop", title: "Any task", lede: "The loop for any request: Tact returns the plan and what it knows, your agent does the work, Tact keeps the lesson." },
  { category: "build", title: "Build", lede: "Start a page from nothing, with every design decision made by a tool." },
  { category: "improve", title: "Improve", lede: "Change a live page without breaking what already works." },
  { category: "brand", title: "Brand and copy", lede: "Decide type, colour and words once, then reuse them everywhere." },
] as const;

/** A deliberately weak page, so the sample reprompt has something to fix. */
const SAMPLE_HTML = `<!doctype html><html><head><title>Acme</title></head><body>
<div><p>Welcome to our website. We do many things for many people in many industries and markets.</p>
<p>Our solutions are innovative, scalable and best in class for teams of every size around the world.</p>
<img src="/hero.jpg"></div></body></html>`;

const STATUSES = [
  ["done", "Report the scores and stop."],
  ["retry", "Fix the listed findings in order, redeploy, verify again."],
  ["revert", "The last change made things worse: undo it before anything else."],
  ["fix_input", "The call was malformed: correct the named fields and call once more."],
  ["escalate", `Budget spent (${DEFAULT_MAX_ATTEMPTS} attempts) or no progress: stop and tell the user.`],
] as const;

export default async function PromptsPage() {
  const base = appUrl();
  const sampleAudit = await auditPage({ html: SAMPLE_HTML, goal: "signup" });
  const sample = JSON.stringify({ ok: true, tool: "audit_page", data: sampleAudit });
  const prompts = PROMPTS.map(describePrompt);

  const mcpSnippet = `# Claude Code: each prompt is a slash command.
# Arguments are positional, in the order shown on each card.
/mcp__tact__build_landing_page "Acme invoices" "freelancers" signup
/mcp__tact__fix_audit_findings https://acme.com/pricing purchase

# Any MCP client: prompts/list, then prompts/get with arguments.`;
  const restSnippet = `curl ${base}/api/v1/prompts/waitlist_page \\
  -H 'Content-Type: application/json' \\
  -d '{"arguments":{"product":"Acme invoices","promise":"early access"}}'

curl ${base}/api/v1/reprompt \\
  -H 'Content-Type: application/json' \\
  -d '{"result": <audit_page JSON>, "attempt": 1}'`;

  return (
    <>
      <SiteNav />
      <main id="main-content" tabIndex={-1}>
        <section className="relative overflow-hidden border-b border-line/30">
          <div className="grid-bg absolute inset-0 opacity-20" aria-hidden="true" />
          <div className="container-page relative py-8 lg:py-10">
            <Breadcrumbs items={crumbs} />
            <div className="mt-5 max-w-3xl">
              <p className="eyebrow">Free prompt optimizer</p>
              <h1 className="mt-3 font-heading text-4xl tracking-tight sm:text-5xl">
                Turn a rough request into a testable prompt.
              </h1>
              <p className="mt-4 text-lg leading-relaxed text-muted">
                Type or dictate a request, then paste the answer back to catch missed limits and get a follow-up prompt. Free, with no sign-in.
              </p>
              {/* The list's limit is read from the reader, so this line cannot drift from what it does. */}
              <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted">
                Put each ask in its own sentence and a long message comes back as a numbered job list, in the order you
                said them, with your limits kept apart. The list holds up to {MAX_JOBS} jobs and counts any asks said after
                that. Read it against what you meant before you copy the prompt.
              </p>
            </div>
            <PromptOptimizer />
            <div className="mt-5 flex flex-wrap gap-x-6 text-sm text-accent">
              <a href="/redesign" className="link-underline inline-flex min-h-10 items-center">Compare three website designs</a>
              <a href="/prompt-optimizer.mp4" className="link-underline inline-flex min-h-10 items-center">Watch the demo</a>
              <Link href="/blog/rough-prompt-to-regression-test" className="link-underline inline-flex min-h-10 items-center">See a worked example</Link>
              <Link href="/docs" className="link-underline inline-flex min-h-10 items-center">Connect Tact to your agent</Link>
            </div>
            <ol className="mt-10 grid max-w-4xl gap-4 sm:grid-cols-3">
              {[
                ["1. Optimize", "Enter a request and review the asks and limits Tact kept. Copy the prompt into your AI chat."],
                ["2. Check the answer", "Paste the reply under Check answer. Look for missed limits and add feedback about meaning or accuracy."],
                ["3. Compare revisions", "Send the follow-up in the same chat. Choose Check a revision to see which issues the new answer fixed."],
              ].map(([title, body]) => (
                <li key={title} className="card p-4">
                  <p className="font-heading text-lg tracking-tight">{title}</p>
                  <p className="mt-1 text-sm text-muted">{body}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <div className="container-page space-y-14 py-12">
          {GROUPS.map((group) => (
            <section key={group.category} aria-labelledby={`group-${group.category}`}>
              <h2 id={`group-${group.category}`} className="font-heading text-2xl tracking-tight">
                {group.title}
              </h2>
              <p className="mt-1 text-sm text-muted">{group.lede}</p>
              <div className="mt-6 grid gap-4 lg:grid-cols-2">
                {prompts
                  .filter((prompt) => prompt.category === group.category)
                  .map((prompt) => (
                    <article key={prompt.name} id={prompt.name} className="card scroll-mt-24 p-5">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <h3 className="font-heading text-lg tracking-tight">{prompt.title}</h3>
                        <code className="font-mono text-[11px] text-muted">{prompt.name}</code>
                      </div>
                      <p className="mt-1 text-sm text-muted">{prompt.description}</p>
                      <p className="mt-2 font-mono text-[10.5px] uppercase tracking-wide text-muted">
                        {prompt.tools.join(" → ")}
                      </p>
                      <div className="mt-4">
                        <PromptComposer prompt={prompt} />
                      </div>
                    </article>
                  ))}
              </div>
            </section>
          ))}

          <section id="reprompt" aria-labelledby="reprompt-heading" className="scroll-mt-24">
            <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
              <div>
                <h2 id="reprompt-heading" className="font-heading text-2xl tracking-tight">
                  Reprompting
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-muted">
                  Agents fail after an audit in two ways: they fix everything at once and break something, or they loop on
                  the same finding forever. The reprompt names at most five findings in priority order, gives each a check
                  to run before claiming success, and carries an attempt budget. It rides along on every audit_page and
                  verify_fix response as <code className="font-mono text-[12px] text-ink">meta.reprompt</code>.
                </p>
                <dl className="mt-5 space-y-2 text-sm">
                  {STATUSES.map(([status, meaning]) => (
                    <div key={status} className="flex gap-3">
                      <dt className="w-20 shrink-0 font-mono text-[11px] uppercase tracking-wide text-ink">{status}</dt>
                      <dd className="text-muted">{meaning}</dd>
                    </div>
                  ))}
                </dl>
              </div>
              <div className="card p-5">
                <RepromptPlayground sample={sample} />
              </div>
            </div>
          </section>

          <section aria-labelledby="use-heading">
            <h2 id="use-heading" className="font-heading text-2xl tracking-tight">
              Use them from your agent
            </h2>
            <p className="mt-1 text-sm text-muted">
              Rendering a prompt and reprompting are free and need no key. Your own saved prompts need your key and appear
              as <code className="font-mono text-[12px] text-ink">my_&lt;name&gt;</code>:{" "}
              <Link href="/dashboard#prompts" className="text-ink link-underline">
                save them in the dashboard
              </Link>
              .
            </p>
            <div className="mt-5 grid gap-4 lg:grid-cols-2">
              <CodeBlock title="MCP" language="text" code={mcpSnippet} />
              <CodeBlock title="REST" language="bash" code={restSnippet} />
            </div>
          </section>
        </div>
      </main>
      <SiteFooter />
      <JsonLd data={breadcrumbSchema([{ name: "Prompts", path: "/prompts" }])} />
    </>
  );
}
