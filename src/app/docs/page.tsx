import type { Metadata } from "next";
import Link from "next/link";

import { Breadcrumbs } from "@/components/breadcrumbs";
import { CodeBlock } from "@/components/code-block";
import { DocsDiscovery } from "@/components/docs-discovery";
import { DocsErrors } from "@/components/docs-errors";
import { DocsLimits } from "@/components/docs-limits";
import { DocsTools, type DocsToolSchema } from "@/components/docs-tools";
import { InstallTabs } from "@/components/install-tabs";
import { JsonLd } from "@/components/json-ld";
import { SiteFooter } from "@/components/site-footer";
import { SiteNav } from "@/components/site-nav";
import { appUrl } from "@/lib/env";
import { breadcrumbSchema, breadcrumbs, metadataFor, PAGE_SEO } from "@/lib/seo";
import { TOOL_LIST, TOOL_VERSION } from "@/lib/tools";
import { inputJsonSchema } from "@/lib/tools/json-schema";
import { activationSnippetsFor, exampleFor } from "@/lib/tools/examples";
import { currentPeriod, nextPeriodStart } from "@/lib/usage";

export const dynamic = "force-dynamic";

export const metadata: Metadata = metadataFor(PAGE_SEO.docs);

/**
 * Keep example responses readable and the page light: long strings (SVG files,
 * CSS blocks) and long arrays are shortened with a note of what was cut. The
 * full response is one curl away.
 */
const CI_GATE_WORKFLOW = `name: Tact design gate
on: deployment_status

jobs:
  grade:
    if: github.event.deployment_status.state == 'success'
    runs-on: ubuntu-latest
    steps:
      - uses: clujkeebs/tact@main
        with:
          url: \${{ github.event.deployment_status.environment_url }}
          api-key: \${{ secrets.TACT_API_KEY }}
          min-grade: B`;

function trimForDocs(value: unknown, depth = 0): unknown {
  if (typeof value === "string") {
    return value.length > 280 ? `${value.slice(0, 140)}… (${value.length.toLocaleString("en-US")} characters)` : value;
  }
  if (Array.isArray(value)) {
    const limit = depth === 0 ? 4 : 3;
    const kept = value.slice(0, limit).map((item) => trimForDocs(item, depth + 1));
    return value.length > limit ? [...kept, `… ${value.length - limit} more`] : kept;
  }
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, trimForDocs(item, depth + 1)]));
  }
  return value;
}

export default async function DocsPage() {
  const base = appUrl();
  const snippets = activationSnippetsFor(null);
  const examplePeriod = currentPeriod();

  const entries = await Promise.all(
    TOOL_LIST.map(async (tool) => {
      const schema = (inputJsonSchema(tool.inputSchema) as DocsToolSchema | null) ?? {};
      const example = await exampleFor(tool.name);
      return { tool, schema, example: { ...example, response: trimForDocs(example.response) } };
    }),
  );

  return (
    <>
      <SiteNav />
      <main id="main-content" tabIndex={-1} className="container-page py-12">
        <div className="grid gap-12 lg:grid-cols-[210px_minmax(0,1fr)]">
          {/* Sidebar */}
          <aside className="hidden lg:block">
            <div className="sticky top-24 space-y-6 text-sm">
              <div>
                <p className="eyebrow">Start</p>
                <ul className="mt-3 space-y-1.5 text-muted">
                  <li>
                    <a href="#authentication" className="hover:text-ink">
                      Authentication
                    </a>
                  </li>
                  <li>
                    <a href="#mcp" className="hover:text-ink">
                      MCP setup
                    </a>
                  </li>
                  <li>
                    <a href="#prompts" className="hover:text-ink">
                      Prompts &amp; reprompting
                    </a>
                  </li>
                  <li>
                    <a href="#oauth" className="hover:text-ink">
                      Sign in with OAuth
                    </a>
                  </li>
                  <li>
                    <a href="#memory" className="hover:text-ink">
                      Memory &amp; plan review
                    </a>
                  </li>
                  <li>
                    <a href="#ci-gate" className="hover:text-ink">
                      CI design gate
                    </a>
                  </li>
                  <li>
                    <a href="#responses" className="hover:text-ink">
                      Response shape
                    </a>
                  </li>
                  <li>
                    <a href="#errors" className="hover:text-ink">
                      Errors
                    </a>
                  </li>
                  <li>
                    <a href="#limits" className="hover:text-ink">
                      Limits &amp; caching
                    </a>
                  </li>
                  <li>
                    <a href="#discovery" className="hover:text-ink">
                      Discovery &amp; CLI
                    </a>
                  </li>
                </ul>
              </div>
              <div>
                <p className="eyebrow">Tools</p>
                <ul className="mt-3 space-y-1.5 font-mono text-[12px] text-muted">
                  {TOOL_LIST.map((tool) => (
                    <li key={tool.name}>
                      <a href={`#${tool.name}`} className="hover:text-accent">
                        {tool.name}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <p className="eyebrow">Reference</p>
                <ul className="mt-3 space-y-1.5 text-muted">
                  <li>
                    {/* /api/v1 is a JSON response, not a Next.js page; a plain anchor avoids an RSC navigation. */}
                    {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
                    <a href="/api/v1" className="hover:text-ink">
                      JSON catalogue
                    </a>
                  </li>
                  <li>
                    <a href="/openapi.json" className="hover:text-ink">
                      OpenAPI 3.1
                    </a>
                  </li>
                  <li>
                    <a href="/llms.txt" className="hover:text-ink">
                      llms.txt
                    </a>
                  </li>
                  <li>
                    <a href="/api/health" className="hover:text-ink">
                      Health
                    </a>
                  </li>
                  <li>
                    <Link href="/pricing" className="hover:text-ink">
                      Pricing
                    </Link>
                  </li>
                </ul>
              </div>
            </div>
          </aside>

          {/* Content */}
          <div className="min-w-0 max-w-3xl">
            <div className="mb-8">
              <Breadcrumbs items={breadcrumbs([{ name: "Documentation", path: "/docs" }])} />
            </div>
            <p className="eyebrow">Documentation · v{TOOL_VERSION}</p>
            <h1 className="mt-3 font-heading text-4xl tracking-tight sm:text-5xl">
              Every tool, one bearer key.
            </h1>
            <p className="mt-4 text-muted">
              Tact is an HTTP API with an MCP server on top. Every response is JSON, every schema is published, and
              every example below was generated by running the real tool against its own output schema.
            </p>

            {/* Authentication */}
            <section id="authentication" className="mt-14 scroll-mt-24">
              <h2 className="font-heading text-2xl tracking-tight">Authentication</h2>
              <p className="mt-3 text-sm leading-relaxed text-muted">
                Create a key in the{" "}
                <Link href="/dashboard" className="text-ink link-underline">
                  dashboard
                </Link>
                . Send it as a bearer token on every request. Keys are stored as HMAC-SHA256 digests — we cannot show
                one again, only rotate it.
              </p>
              <div className="mt-4">
                <CodeBlock
                  title="http"
                  code={`Authorization: Bearer tct_live_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
X-Api-Key: tct_live_...   # alternative for clients that cannot set Authorization`}
                />
              </div>
              <p className="mt-3 text-xs leading-relaxed text-muted">
                Keys are scoped to one account. Rotation revokes every previous key immediately. Never ship a key in
                client-side code — call the API from your server or your agent runtime.
              </p>
            </section>

            {/* MCP */}
            <section id="mcp" className="mt-14 scroll-mt-24">
              <h2 className="font-heading text-2xl tracking-tight">MCP setup</h2>
              <p className="mt-3 text-sm leading-relaxed text-muted">
                The MCP endpoint is <code className="font-mono text-ink">{base}/api/mcp</code>, using Streamable HTTP
                in stateless mode. There is nothing to install or host.
              </p>
              <div className="mt-5">
                <InstallTabs snippets={snippets} />
              </div>
              <p className="mt-4 text-xs leading-relaxed text-muted">
                Tool names match the REST paths. A raw MCP call looks like this:
              </p>
              <div className="mt-3">
                <CodeBlock title="json-rpc" code={snippets.jsonRpc} />
              </div>
            </section>

            {/* Prompts */}
            <section id="prompts" className="mt-14 scroll-mt-24">
              <h2 className="font-heading text-2xl tracking-tight">Prompts &amp; reprompting</h2>
              <p className="mt-3 text-sm leading-relaxed text-muted">
                <code className="font-mono text-ink">prompts/list</code> on the MCP endpoint returns guided workflows
                (build_landing_page, waitlist_page, redesign_page, fix_audit_findings, brand_identity, brand_system, launch_creatives, conversion_copy) and
                your saved prompts as <code className="font-mono text-ink">my_&lt;name&gt;</code>. Over REST,{" "}
                <code className="font-mono text-ink">GET {base}/api/v1/prompts</code> lists them and{" "}
                <code className="font-mono text-ink">POST /api/v1/prompts/{"{name}"}</code> renders one. Both are free.
              </p>
              <p className="mt-3 text-sm leading-relaxed text-muted">
                Every audit_page and verify_fix response includes{" "}
                <code className="font-mono text-ink">meta.reprompt</code>: a <code className="font-mono text-ink">status</code>{" "}
                (done, retry, revert, fix_input or escalate), up to five findings to fix in order with a check for each,
                and the next prompt to follow. Send a result to{" "}
                <code className="font-mono text-ink">POST /api/v1/reprompt</code> with an{" "}
                <code className="font-mono text-ink">attempt</code> number to apply the three-attempt stop rule.{" "}
                <Link href="/prompts" className="text-ink link-underline">
                  Browse and try the prompts
                </Link>
                .
              </p>
            </section>

            {/* OAuth */}
            <section id="oauth" className="mt-14 scroll-mt-24">
              <h2 className="font-heading text-2xl tracking-tight">Sign in with OAuth</h2>
              <p className="mt-3 text-sm leading-relaxed text-muted">
                Clients that connect to remote MCP servers by signing in need no key. Add{" "}
                <code className="font-mono text-ink">/mcp</code> as a connector, sign in to Tact when the client opens
                the approval page, and choose Allow. The connection uses your account, plan and limits, and you can
                remove it under Connected apps on the dashboard.
              </p>
              <ul className="mt-4 space-y-2 text-sm leading-relaxed text-muted">
                <li>
                  Flow: OAuth 2.1 authorization code with PKCE (S256) for public clients. Dynamic client registration
                  at <code className="font-mono text-ink">/api/oauth/register</code>.
                </li>
                <li>
                  Discovery: <code className="font-mono text-ink">/.well-known/oauth-protected-resource</code> and{" "}
                  <code className="font-mono text-ink">/.well-known/oauth-authorization-server</code>. A 401 from the
                  MCP endpoint points to the first.
                </li>
                <li>
                  Tokens: access tokens last one hour; refresh tokens last 60 days, are single-use and rotate on every
                  refresh. Reusing an old refresh token ends the connection.
                </li>
                <li>API keys keep working on the same endpoint. Use whichever your client supports.</li>
              </ul>
            </section>

            {/* Memory */}
            <section id="memory" className="mt-14 scroll-mt-24">
              <h2 className="font-heading text-2xl tracking-tight">Memory &amp; plan review</h2>
              <p className="mt-3 text-sm leading-relaxed text-muted">
                Five MCP tools make any model work like your agent. They are free to call and private to your account.
              </p>
              <ul className="mt-4 space-y-3 text-sm leading-relaxed text-muted">
                <li>
                  <code className="font-mono text-ink">recall</code> returns a briefing of what Tact knows about you:
                  rules, permissions, lessons from past mistakes, preferences, stack and brand facts, ranked for the
                  task. Agents call it first in every session.
                </li>
                <li>
                  <code className="font-mono text-ink">remember</code> saves one sentence with a kind (rule, preference,
                  stack, brand, permission, lesson, fact) and a scope: global, or a project name. When a mission step is
                  reported failed or blocked, its reason is saved as a lesson for you.
                </li>
                <li>
                  <code className="font-mono text-ink">forget</code> deletes one memory by id, or all of them.
                </li>
                <li>
                  <code className="font-mono text-ink">review_plan</code> takes a goal and steps and returns a verdict
                  (ready, ready_with_notes, revise), the gaps to fix, the memories that apply and questions that push
                  past the literal ask.
                </li>
                <li>
                  <code className="font-mono text-ink">export_rules</code> writes the memory into CLAUDE.md, Cursor
                  rules, AGENTS.md, Windsurf or Copilot instructions, and a starting permission list for Claude Code.
                  Your agent shows you the file before writing it.
                </li>
              </ul>
              <p className="mt-4 text-sm leading-relaxed text-muted">
                Limits: Free keeps 25 memories, Pro 300, Builder 1,000. Memories are kept for a year after the last
                change and removed when you delete your account.
              </p>
            </section>

            {/* CI gate */}
            <section id="ci-gate" className="mt-14 scroll-mt-24">
              <h2 className="font-heading text-2xl tracking-tight">CI design gate</h2>
              <p className="mt-3 text-sm leading-relaxed text-muted">
                Grade every preview deploy before it merges. The GitHub Action calls audit_page on the deployed URL,
                writes the scores and the top fixes to the job summary, and fails the check when the grade is below{" "}
                <code className="font-mono text-ink">min-grade</code> (default B). Each run is one audit_page call.
                Store your API key as the <code className="font-mono text-ink">TACT_API_KEY</code> repository secret.
              </p>
              <div className="mt-5">
                <CodeBlock title=".github/workflows/tact.yml" code={CI_GATE_WORKFLOW} />
              </div>
              <p className="mt-3 text-sm leading-relaxed text-muted">
                Outputs: <code className="font-mono text-ink">grade</code>, <code className="font-mono text-ink">score</code>{" "}
                and <code className="font-mono text-ink">passed</code>. When it fails, hand the summary to your agent and
                finish with verify_fix to prove the score moved.
              </p>
            </section>

            <DocsDiscovery />

            {/* Responses */}
            <section id="responses" className="mt-14 scroll-mt-24">
              <h2 className="font-heading text-2xl tracking-tight">Response shape</h2>
              <p className="mt-3 text-sm leading-relaxed text-muted">
                Every successful call returns the same envelope. `data` is the tool-specific payload; `meta` is what
                your agent needs to decide whether to keep going.
              </p>
              <div className="mt-4">
                <CodeBlock
                  title="json"
                  code={`{
  "ok": true,
  "tool": "pick_fonts",
  "version": "${TOOL_VERSION}",
  "data": { "...": "tool output" },
  "meta": {
    "cached": false,
    "latency_ms": 12,
    "tokens": 0,
    "model": null,
    "usage": {
      "plan": "free",
      "period": "${examplePeriod}",
      "used": 12,
      "limit": 50,
      "remaining": 38,
      "unlimited": false,
      "resets_at": "${nextPeriodStart(examplePeriod)}",
      "basis": "quota",
      "window": "month"
    },
    "request_id": "…"
  }
}`}
                />
              </div>
              <p className="mt-3 text-xs leading-relaxed text-muted">
                <code className="font-mono text-ink">meta.usage</code> is a monthly quota meter, not a call count:{" "}
                <code className="font-mono text-ink">used</code> includes billable calls that have not completed (in
                flight or stranded), and <code className="font-mono text-ink">basis</code>/{" "}
                <code className="font-mono text-ink">window</code> say so. Completed calls only are reported by the
                account snapshot at <code className="font-mono text-ink">/api/v1/me</code> under{" "}
                <code className="font-mono text-ink">usage.calls</code> (<code className="font-mono text-ink">summary</code>{" "}
                and <code className="font-mono text-ink">days</code>), and by the dashboard chart.
              </p>
            </section>

            <DocsTools base={base} entries={entries} />

            <DocsErrors />

            <DocsLimits base={base} />

            <section className="mt-16 border-t border-line/30 pt-8">
              <p className="text-xs leading-relaxed text-muted">
                Version {TOOL_VERSION}. Responses are additive: new fields may appear, existing fields will not change
                shape without a new version path. Questions:{" "}
                <Link href="/dashboard" className="text-ink link-underline">
                  open your dashboard
                </Link>
                .
              </p>
            </section>
          </div>
        </div>
      </main>
      <SiteFooter />
      <JsonLd data={breadcrumbSchema([{ name: "Documentation", path: "/docs" }])} />
    </>
  );
}
