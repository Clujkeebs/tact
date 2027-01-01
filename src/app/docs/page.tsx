import type { Metadata } from "next";
import Link from "next/link";
import { FirstTaskLink, InstallChoice, InstallLink } from "@/components/install-choice";

import { Breadcrumbs } from "@/components/breadcrumbs";
import { CodeBlock } from "@/components/code-block";
import { DocsAgentTools } from "@/components/docs-agent-tools";
import { DocsDiscovery } from "@/components/docs-discovery";
import { DocsErrors } from "@/components/docs-errors";
import { DocsLimits } from "@/components/docs-limits";
import { DocsLoop } from "@/components/docs-loop";
import { DocsTools, type DocsToolSchema } from "@/components/docs-tools";
import { InstallTabs } from "@/components/install-tabs";
import { JsonLd } from "@/components/json-ld";
import { SiteFooter } from "@/components/site-footer";
import { getSessionUser } from "@/lib/auth/server";
import { SiteNav } from "@/components/site-nav";
import { MEMORY_KINDS, MEMORY_LIMITS } from "@/lib/agent/memory";
import { appUrl } from "@/lib/env";
import { PLANS, PLAN_ORDER } from "@/lib/plans";
import { PROMPT_NAMES } from "@/lib/prompts/library";
import { breadcrumbSchema, breadcrumbs, metadataFor, PAGE_SEO } from "@/lib/seo";
import { TOOL_LIST, TOOL_VERSION } from "@/lib/tools";
import { inputJsonSchema } from "@/lib/tools/json-schema";
import { activationSnippetsFor, exampleFor } from "@/lib/tools/examples";
import { currentPeriod, nextPeriodStart } from "@/lib/usage";

export const dynamic = "force-dynamic";

export const metadata: Metadata = metadataFor(PAGE_SEO.docs);

/** The sections of the page, once, for the sidebar and for the small-screen contents list. */
const SECTIONS: { title: string; links: { href: string; label: string }[] }[] = [
  {
    title: "Start",
    links: [
      { href: "#loop", label: "The loop" },
      { href: "#mcp", label: "Connect a client" },
      { href: "#authentication", label: "API keys" },
      { href: "#oauth", label: "Sign in with OAuth" },
    ],
  },
  {
    title: "Your agent",
    links: [
      { href: "#agent-tools", label: "Agent tools" },
      { href: "#optional-tools", label: "Optional tools" },
      { href: "#memory", label: "Memory" },
      { href: "#prompts", label: "Prompts and reprompting" },
    ],
  },
  {
    title: "Reference",
    links: [
      { href: "#contribute", label: "Contribute" },
      { href: "#ci-gate", label: "CI design gate" },
      { href: "#discovery", label: "Discovery and CLI" },
      { href: "#responses", label: "Response shape" },
      { href: "#design-tools", label: "Design tools" },
      { href: "#errors", label: "Errors" },
      { href: "#limits", label: "Limits and caching" },
    ],
  },
];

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

/**
 * Keep example responses readable and the page light: long strings (SVG files,
 * CSS blocks) and long arrays are shortened with a note of what was cut. The
 * full response is one curl away.
 */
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
    <InstallChoice>
      <SiteNav signedIn={Boolean(await getSessionUser())} />
      <main id="main-content" tabIndex={-1} className="container-page py-12">
        <div className="grid gap-12 lg:grid-cols-[210px_minmax(0,1fr)]">
          {/* Sidebar */}
          <aside className="hidden lg:block">
            <nav aria-label="Documentation" className="sticky top-24 max-h-[calc(100vh-7rem)] space-y-6 overflow-y-auto pb-4 text-sm">
              {SECTIONS.map((section) => (
                <div key={section.title}>
                  <p className="text-[13px] font-medium text-ink">{section.title}</p>
                  <ul className="mt-3 space-y-1.5 text-muted">
                    {section.links.map((link) => (
                      <li key={link.href}>
                        <a href={link.href} className="transition hover:text-ink">
                          {link.label}
                        </a>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
              <div>
                <p className="text-[13px] font-medium text-ink">Design tools</p>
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
                <p className="text-[13px] font-medium text-ink">Machine-readable</p>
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
            </nav>
          </aside>

          {/* Content */}
          <div className="min-w-0 max-w-3xl">
            <div className="mb-8">
              <Breadcrumbs items={breadcrumbs([{ name: "Documentation", path: "/docs" }])} />
            </div>
            <h1 className="font-heading text-4xl tracking-tight sm:text-5xl">The loop, then every tool.</h1>
            <div className="mt-5 flex flex-wrap gap-5">
              <a className="link-underline" href="/agents">Agent quickstart</a>
              <a className="link-underline" href="/demos">Public tool demos</a>
            </div>
            <p className="mt-4 text-muted">
              Tact helps with everyday questions, science, writing, marketing and code. Enable it in the current chat and add the first prompt to client instructions where supported. The client chooses when to call tools. Each start uses one call and can save task details in run history. Omit secrets and private details. For a quick question, answer in one pass and finish. For a campaign, define the audience, offer and goal, compare conversion rates and get approval before sending, posting or spending. This page covers the loop your agent runs on every
              task, how to connect a client, and the reference for every tool. The start response and the tool examples
              are real output, not mock-ups.
            </p>

            <h2 id="project-status" className="mt-6 scroll-mt-24 font-heading text-xl">Switch chats without restarting work</h2>
            <p className="mt-2 text-muted">
              Open a run receipt in the dashboard and copy its status prompt into a trusted MCP client on the same Tact account.
              For example, ask it to call <code>start</code> once with <code className="break-words">{'{"request":"Status update only","project":"orchard"}'}</code>.
              Replace orchard with your exact project. Omitting it checks global records only.
            </p>
            <p className="mt-2 text-muted">
              A review costs one start call and opens no job. It returns the latest receipt for up to five distinct recent goals
              in retained history. Waiting means no finish was recorded. Reported means a client supplied evidence.
              If pickup hours are still unchecked, confirm them at the source before asking anyone to publish. Stop here without calling <code>finish</code>.
            </p>

            <h2 className="mt-6 font-heading text-xl">Try a website brief</h2>
            <p className="mt-2 text-muted">
              Tell your agent, “Build me a website.” Name your project if you have more than one.
              For example, “Use my Orchard project. We sell fruit boxes to busy families. Help visitors choose a box.”
              Ask the agent to remember those details for Orchard if you want to reuse them.
              Check the proposed audience and goal, then ask to see the page on a phone and try the main button.
            </p>

            {/* The sidebar is hidden below the large breakpoint, so small screens get the same list here. */}
            <details className="group mt-8 rounded-card border border-line/40 lg:hidden">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-4 py-3 text-sm font-medium text-ink">
                On this page
                <span className="font-mono text-muted transition group-open:rotate-45" aria-hidden="true">
                  +
                </span>
              </summary>
              <nav aria-label="On this page" className="grid gap-x-8 gap-y-5 border-t border-line/30 px-4 py-4 text-sm sm:grid-cols-3">
                {SECTIONS.map((section) => (
                  <div key={section.title}>
                    <p className="font-medium text-ink">{section.title}</p>
                    <ul className="link-list text-muted">
                      {section.links.map((link) => (
                        <li key={link.href}>
                          <a href={link.href} className="link-underline">
                            {link.label}
                          </a>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </nav>
            </details>

            <DocsLoop />

            {/* Connect */}
            <section id="mcp" className="mt-16 scroll-mt-24 border-t border-line/30 pt-10">
              <h2 className="font-heading text-2xl tracking-tight">Connect a client</h2>
              <p className="mt-3 text-sm leading-relaxed text-muted">
                The MCP endpoint is <code className="font-mono text-ink [overflow-wrap:anywhere]">{snippets.mcpUrl}</code>, using
                Streamable HTTP in stateless mode. There is nothing to install or run. Claude, Claude Code, Cursor (now
                called Grok Build), VS Code and the Codex CLI support sign-in through OAuth. Choose Codex below for the terminal command and an optional API key fallback.
                Raw requests use an API key.
              </p>
              <div className="mt-5">
                <InstallTabs snippets={snippets} />
                <FirstTaskLink />
              </div>
              <p className="mt-5 text-sm leading-relaxed text-muted">
                For a direct test, send an authenticated POST with your bearer token in the Authorization header. This is the body
                of a <code className="font-mono text-ink">start</code> call:
              </p>
              <div className="mt-3">
                <CodeBlock title="json-rpc" code={snippets.jsonRpc} />
              </div>
            </section>

            <section id="team-preview" className="mt-12 scroll-mt-24">
              <h2 className="font-heading text-2xl tracking-tight">Preview a team workflow</h2>
              <p className="my-4 text-sm leading-relaxed text-muted">
                Ask Claude or Codex to call setup with these arguments. Use aliases only. Copy each returned role prompt into an authorized session when its step is due. Tact previews the order and budget. It never sends the prompts or grants access.
              </p>
              <CodeBlock title="setup" code={JSON.stringify({ team: {
                name: "guide", job: "quickstart", revision: 1, kind: "docs",
                author: "writer", reviewer: "reader", max_steps: 6, reports: [],
              } }, null, 2)} />
              <p className="my-4 text-sm leading-relaxed text-muted">
                Keep one private copy per job. Append the report below only after checking the draft. Repeat setup with the complete list, using fresh evidence IDs for scope and edges. A failure sends the draft back for repair. Stop at the step limit or after three failed attempts. Raise revision when the brief changes and keep old reports in the budget.
              </p>
              <CodeBlock title="Example report" code={JSON.stringify({ revision: 1, attempt: 1, stage: "draft", result: "pass", evidence_id: "example-draft" }, null, 2)} />
              <p className="mt-4 text-sm leading-relaxed text-muted">
                References are client reports. Verify the result at the user entry point before calling finish. Duplicate checks apply only to the supplied list. To preview a correction, add feedback inside team. Send only the categories below. Keep the wording private and review any standing change separately.
              </p>
              <CodeBlock title="Example feedback" code={JSON.stringify({ applies: "task", source: "typed", issue: "missing-proof" }, null, 2)} />
            </section>

            {/* Authentication */}
            <section id="authentication" className="mt-14 scroll-mt-24">
              <h2 className="font-heading text-2xl tracking-tight">API keys</h2>
              <p className="mt-3 text-sm leading-relaxed text-muted">
                A client that cannot sign in, the REST API and CI send an API key. Create one in the{" "}
                <InstallLink href="/dashboard" className="text-ink link-underline">
                  dashboard
                </InstallLink>{" "}
                and send it as a bearer token on every request. Keys are stored as HMAC-SHA256 digests, so we cannot
                show one again, only rotate it.
              </p>
              <div className="mt-4">
                <CodeBlock
                  title="http"
                  code={`Authorization: Bearer tct_live_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
X-Api-Key: tct_live_...   # alternative for clients that cannot set Authorization`}
                />
              </div>
              <p className="mt-4 text-sm leading-relaxed text-muted">
                Claude Code can send a key instead of signing in, which is what a headless run needs:
              </p>
              <div className="mt-3">
                <CodeBlock title="shell" code={snippets.claudeCodeKey} />
              </div>
              <p className="mt-3 text-xs leading-relaxed text-muted">
                Keys are scoped to one account. Rotation revokes every previous key immediately. Never ship a key in
                client-side code. Call Tact from your server or your agent runtime.
              </p>
            </section>

            <section id="mcp-first" className="mt-14 scroll-mt-24">
              <h2 className="font-heading text-2xl tracking-tight">Choose MCP before a browser</h2>
              <p className="mt-3 text-sm leading-relaxed text-muted">
                A host calling <code>start</code> can report one exact operation in <code>mcp_route</code>. Use only tool names and state.
                For example, after confirming a connected GitHub tool, include this field alongside the task.
              </p>
              <CodeBlock title="start field" code={JSON.stringify({ mcp_route: { server: "github", operation: "get_pr_info", state: "available" } }, null, 2)} />
              <p className="mt-3 text-sm leading-relaxed text-muted">
                Follow <code>use.route</code>. Saved setup is a hint. Use <code>claimed</code> pending discovery.
                Report <code>missing</code> only after checking the operation is absent. Explain the gap and set <code>browser_authorized</code> only for an approved fallback.
                Set preference to <code>mcp_only</code> or <code>browser</code> for explicit user choices.
                Stop on denied or expired access. For an uncertain write, check a read-only receipt before doing anything else.
                Tact recommends a route based on the host report. It cannot grant access, dispatch tools or force another client to consult it.
              </p>
            </section>

            <section id="connections" className="mt-14 scroll-mt-24">
              <p className="eyebrow">Connections preview</p>
              <h2 className="font-heading text-2xl">Check a public GitHub branch</h2>
              <p className="mt-3 text-sm leading-relaxed text-muted">
                Open <Link className="link-underline" href="/dashboard/connections">Connections</Link> to see availability.
                A disabled workspace cannot start a link. On an enabled deployment, review one public repository and
                branch before continuing to Composio. Cancel if GitHub asks for extra scopes. Complete approval in the same
                browser within ten minutes. Authorization covers one commit ID check on that branch at a time for 24 hours.
              </p>
              <p className="mt-3 text-sm leading-relaxed text-muted">
                Choose Test public branch. In each compatible client signed into the same Tact account, ask the agent to call
                setup with <code>{'{"portable":{"action":"status"}}'}</code>, then
                {" "}<code>{'{"portable":{"action":"read_public_head"}}'}</code> if authorized. Compare each observed SHA with
                GitHub. Only the full and lean MCP test clients with a simulated provider have been checked.
              </p>
              <p className="mt-3 text-sm leading-relaxed text-muted">
                Remove Tact access to stop future calls. Review OAuth grants separately in GitHub settings.
                Native plugins, local servers and credentials stay in the original app.
              </p>
            </section>

            <section id="chat-handoff" className="mt-14 scroll-mt-24">
              <p className="eyebrow">Without MCP</p>
              <h2 className="font-heading text-2xl">Copy a page outline for any chat</h2>
              <p className="mt-3 text-sm leading-relaxed text-muted">
                In <Link className="link-underline" href="/studio">Studio</Link>, choose Copy for any chat on a saved page.
                Select only the section labels you want to share, review the exact text, then copy it into a trusted chat.
                Leave sensitive items out. This is manual. A consumer chat such as Gemini or Z.ai can differ from its developer API.
                Tact does not sign in to that chat, send a request or receive a result automatically.
              </p>
              <p className="mt-3 text-sm leading-relaxed text-muted">
                Return to the same project version and selection. Paste just the JSON reply and choose what to keep.
                The result is a private, named checkpoint for up to 30 days. Chat suggestions remain unverified.
                This never edits the page, grants tool access or counts as a completed agent run.
              </p>
            </section>

            <section id="contribute" aria-labelledby="contribute-title" className="mt-14 scroll-mt-24">
              <h2 id="contribute-title" className="font-heading text-2xl tracking-tight">Help improve Tact</h2>
              <p className="mt-3 leading-relaxed">
                <strong>GitHub issues are public.</strong> Anyone can see your GitHub identity, title, answers and any attachments after you submit.
                These links open blank forms. Tact sends no workspace content or run data.
              </p>
              <p className="mt-3 text-sm leading-relaxed text-muted">
                Use a fictional example. Include the intended outcome, expected evidence, minimum permissions and when to stop.
                Leave out real prompts, chats, customer details, keys, files and screenshots.
                For vulnerabilities, follow the{" "}
                <a className="link-underline text-ink" rel="noreferrer" href="https://github.com/Clujkeebs/tact/blob/main/SECURITY.md">private reporting instructions</a>.
              </p>
              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                <div className="card flex flex-col gap-3 p-4">
                  <h3 className="font-medium">Propose a workflow template</h3>
                  <p className="grow text-sm leading-relaxed text-muted">Describe who handles each step. For example, a writer drafts a lesson and a reviewer stops if a source is missing.</p>
                  <a className="btn-ghost min-h-12 text-center" rel="noreferrer" href="https://github.com/Clujkeebs/tact/issues/new?template=workflow.yml">Open workflow form on GitHub</a>
                </div>
                <div className="card flex flex-col gap-3 p-4">
                  <h3 className="font-medium">Report a reproducible bug</h3>
                  <p className="grow text-sm leading-relaxed text-muted">Name the screen and client, then list the shortest steps that show how the observed result differs from the expected one.</p>
                  <a className="btn-ghost min-h-12 text-center" rel="noreferrer" href="https://github.com/Clujkeebs/tact/issues/new?template=bug.yml">Open bug form on GitHub</a>
                </div>
              </div>
              <p className="mt-4 text-sm leading-relaxed text-muted">
                Review your draft on GitHub before you submit it yourself. Suggestions require review and never run automatically.
                For code changes, see the{" "}
                <a className="link-underline text-ink" rel="noreferrer" href="https://github.com/Clujkeebs/tact/blob/main/CONTRIBUTING.md">contribution terms</a>{" "}
                under FSL-1.1-ALv2.
              </p>
            </section>

            <section id="run-receipts" className="mt-14 scroll-mt-24">
              <h2 className="font-heading text-2xl tracking-tight">Read a run receipt</h2>
              <p className="mt-3 text-sm leading-relaxed text-muted">
                In <Link href="/dashboard#work-focus" className="underline">Work to revisit</Link>, open Unfinished or Reported done.
                Compare the required check with the evidence recorded. An accepted client report does not independently confirm delivery.
                If a finish is missing, check the original chat before repeating any action. Studio simulations stay separate.
              </p>
            </section>

            <section id="project-brief" className="mt-14 scroll-mt-24">
              <h2 className="font-heading text-2xl tracking-tight">Share a project brief between chats</h2>
              <ol className="mt-3 list-decimal space-y-3 pl-5 text-sm leading-relaxed text-muted">
                <li>Pick one <Link className="underline" href="/studio">Studio</Link> project. Ask a connected agent to read its ID and version with <code>get_project</code> and <code>brief_only: true</code>.</li>
                <li>Ask it to propose a brief via <code>update_project</code> using only the project ID and <code>brief_proposal</code>. Include the current version, source alias, idea, audience, goal, constraint and proof needed. Leave out private notes, conversations and credentials.</li>
                <li>Open Project brief in Studio. Review the wording and approve or dismiss it. A pending idea never replaces a shared goal. If the version changed, reread before submitting again.</li>
                <li>In a fresh connected chat on the same Tact account, request the approved brief by project ID with <code>brief_only: true</code>. Stop sharing in Studio to clear future reads. Previously retrieved copies may remain.</li>
              </ol>
              <h3 id="studio-handoff" className="mt-6 scroll-mt-24 font-heading text-xl">Switch clients with a check to repeat</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted">
                In a connected chat or MCP-capable CLI, ask the sender to save a Studio handoff after you approve the brief.
                Review the three short lines first. Use only a safe summary of the last check, its evidence and one thing to verify.
                Omit personal details, links, secrets, commands, permissions and private files. Each line allows up to 140 characters.
              </p>
              <details className="mt-3 text-sm">
                <summary className="min-h-12 cursor-pointer py-3 underline">Example save_checkpoint arguments for a connected client</summary>
                <p>Replace the example ID, project version and approved brief revision with the current values from get_project. Keep the goal exactly as shown.</p>
                <pre className="mt-2 overflow-x-auto rounded-control bg-surface p-3 text-xs">{JSON.stringify({
                  project: "00000000-0000-4000-8000-000000000001", goal: "Studio handoff",
                  handoff: {version: 4, revision: 3}, done: ["Desktop form reached confirmation", "Sample record appeared after refresh"],
                  next: ["Repeat with a phone and the keyboard open"],
                }, null, 2)}</pre>
              </details>
              <p className="mt-3 text-sm leading-relaxed text-muted">
                When saved, give only <code>read_with_get_project</code> to another compatible client on the same Tact account as
                the arguments to <code>get_project</code>. It reads one checkpoint and returns a client report with the constraint and required proof.
                The token count is an estimate. Recheck the result and permissions yourself. No automatic execution or independent verification occurs.
              </p>
              <p className="mt-3 text-sm leading-relaxed text-muted">
                Project edits or revoked approval invalidate the receipt. Refresh the brief and save a new handoff after review.
                Checkpoints share the account limit of 20 and last up to 30 days. To remove one earlier, use <code>load_checkpoint</code> with its exact name and <code>forget: true</code>.
                Removing sharing blocks future project reads but leaves the checkpoint until deletion or expiry.
              </p>
              <p className="mt-3 text-sm leading-relaxed text-muted">
                <strong>Try a review pipeline in Studio.</strong> After approval, open Project brief and edit the inputs and evidence for research, drafting and independent review.
                Run a simulation with missing evidence or a sample verdict. Only the latest private draft is saved when you choose Save private draft.
                Replacing or revoking the brief clears it. The simulation checks references and roles, never the content of real evidence.
              </p>
              <p className="mt-3 text-sm leading-relaxed text-muted">
                For the separate fixed MCP team rehearsal, add <code>rehearsal</code> with the same <code>project_id</code>, approved revision and empty reports to that read.
                For example, draft a trial lesson offer, check its free pricing, then check the booking path.
                Replay the reports in order with revision, attempt, stage (draft, scope, edges), result (pass or fail) and a fresh evidence_id per check.
                To resume, keep just those references in a private named checkpoint. The simulation runs no agents and verifies no evidence.
              </p>
            </section>

            {/* OAuth */}
            <section id="oauth" className="mt-14 scroll-mt-24">
              <h2 className="font-heading text-2xl tracking-tight">Sign in with OAuth</h2>
              <p className="mt-3 text-sm leading-relaxed text-muted">
                Clients that connect to remote MCP servers by signing in need no key. Add{" "}
                <code className="font-mono text-ink">/mcp</code> as a connector, sign in to Tact when the client opens
                the approval page, and choose Allow. The connection uses your account, plan and limits, and you can
                remove it under Connected apps on the dashboard. New here? Choose Continue without an email on that page. You
                get the free plan at once and can add an email later to keep the account.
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

            <DocsAgentTools />
            <section id="optional-tools" className="mt-12 scroll-mt-24">
              <h2 className="font-heading text-2xl tracking-tight">Optional creative tools</h2>
              <p className="my-4 text-sm leading-relaxed text-muted">
                Ask your agent to look up a single lane in find_skills. Choose web, games, 3d, video, design or audio.
                For example, look up game physics with these arguments.
              </p>
              <CodeBlock title="find_skills" code={JSON.stringify({ references: { lane: "games", task: "game-physics" } }, null, 2)} />
              <p className="mt-4 text-sm leading-relaxed text-muted">
                Omit task for up to three references. Each lists inputs, requirements and a result check.
                If your client only shows the older fields, use category references and the lane name as query.
                Refresh the tool list for audio consent and byte limits.
                Discovery-only entries need separate review. This lookup does not inspect installations, run tools,
                download models, approve spending or share files. Never include recordings or credentials.
                For an audio edit, set audio_consent to true only with explicit permission from everyone recorded.
              </p>
            </section>

            {/* Memory */}
            <section id="memory" className="mt-14 scroll-mt-24">
              <h2 className="font-heading text-2xl tracking-tight">Memory</h2>
              <p className="mt-3 text-sm leading-relaxed text-muted">
                A memory is one sentence with a kind ({MEMORY_KINDS.join(", ")}) and a scope: global, or a project
                name. Your agent saves one with <code className="font-mono text-ink">remember</code> when you state a
                rule or it finds the cause of a failure, and <code className="font-mono text-ink">finish</code> saves
                the problems and corrections of each run. <code className="font-mono text-ink">start</code> returns
                the ones that apply to the task. <code className="font-mono text-ink">recall</code> reads or searches
                the rest, <code className="font-mono text-ink">forget</code> deletes one or all of them, and{" "}
                <code className="font-mono text-ink">export_rules</code> writes them into the rules file your client
                reads on its own.
              </p>
              <p className="mt-3 text-sm leading-relaxed text-muted">
                How many are kept depends on the plan:{" "}
                {PLAN_ORDER.map((plan) => `${PLANS[plan].name} ${MEMORY_LIMITS[plan].toLocaleString("en-US")}`).join(", ")}.
                Memories are private to your account, kept for a year after the last change and removed when you delete
                your account.
              </p>
            </section>

            {/* Prompts */}
            <section id="prompts" className="mt-14 scroll-mt-24">
              <h2 className="font-heading text-2xl tracking-tight">Prompts and reprompting</h2>
              <p className="mt-3 text-sm leading-relaxed text-muted">
                <code className="font-mono text-ink">prompts/list</code> on the MCP endpoint returns the guided
                workflows and your saved prompts as <code className="font-mono text-ink">my_&lt;name&gt;</code>. Over
                REST, <code className="font-mono text-ink [overflow-wrap:anywhere]">GET {base}/api/v1/prompts</code> lists them and{" "}
                <code className="font-mono text-ink">POST /api/v1/prompts/{"{name}"}</code> renders one. Both are free.
              </p>
              <p className="mt-3 break-words font-mono text-[12px] leading-relaxed text-ink/85">{PROMPT_NAMES.join(", ")}</p>
              <p className="mt-3 text-sm leading-relaxed text-muted">
                Every <code className="font-mono text-ink">audit_page</code> and{" "}
                <code className="font-mono text-ink">verify_fix</code> response includes{" "}
                <code className="font-mono text-ink">meta.reprompt</code>: a <code className="font-mono text-ink">status</code>{" "}
                (done, retry, revert, fix_input or escalate), up to five findings to fix in order with a check for each,
                and the next prompt to follow. Send a result to{" "}
                <code className="font-mono text-ink">POST /api/v1/reprompt</code> with an{" "}
                <code className="font-mono text-ink">attempt</code> number to apply the three-attempt stop rule.{" "}
                <a href="/prompts" className="text-ink link-underline">
                  Browse and try the prompts
                </a>
                .
              </p>
            </section>

            {/* CI gate */}
            <section id="ci-gate" className="mt-14 scroll-mt-24">
              <h2 className="font-heading text-2xl tracking-tight">CI design gate</h2>
              <p className="mt-3 text-sm leading-relaxed text-muted">
                Grade every preview deploy before it merges. The GitHub Action calls{" "}
                <code className="font-mono text-ink">audit_page</code> on the deployed URL, writes the scores and the
                top fixes to the job summary, and fails the check when the grade is below{" "}
                <code className="font-mono text-ink">min-grade</code> (default B). Each workflow run is one{" "}
                <code className="font-mono text-ink">audit_page</code> call.
                Store your API key as the <code className="font-mono text-ink">TACT_API_KEY</code> repository secret.
              </p>
              <div className="mt-5">
                <CodeBlock title=".github/workflows/tact.yml" code={CI_GATE_WORKFLOW} />
              </div>
              <p className="mt-3 text-sm leading-relaxed text-muted">
                Outputs: <code className="font-mono text-ink">grade</code>, <code className="font-mono text-ink">score</code>{" "}
                and <code className="font-mono text-ink">passed</code>. When it fails, hand the summary to your agent and
                close with <code className="font-mono text-ink">verify_fix</code> to prove the score moved.
              </p>
            </section>

            <DocsDiscovery />

            {/* Responses */}
            <section id="responses" className="mt-14 scroll-mt-24">
              <h2 className="font-heading text-2xl tracking-tight">Response shape</h2>
              <p className="mt-3 text-sm leading-relaxed text-muted">
                Every successful design tool call returns the same envelope.{" "}
                <code className="font-mono text-ink">data</code> is the tool-specific payload.{" "}
                <code className="font-mono text-ink">meta</code> is what your agent needs to decide whether to keep
                going. The agent tools return their own shapes, like the <a href="#loop" className="text-ink link-underline">start response</a> above.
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
                <InstallLink href="/dashboard" className="text-ink link-underline">
                  open your dashboard
                </InstallLink>
                .
              </p>
            </section>
          </div>
        </div>
      </main>
      <SiteFooter />
      <JsonLd data={breadcrumbSchema([{ name: "Documentation", path: "/docs" }])} />
    </InstallChoice>
  );
}
