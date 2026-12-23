import Link from "next/link";
import { CopyButton } from "@/components/copy-button";
import { SiteFooter } from "@/components/site-footer";
import { SiteNav } from "@/components/site-nav";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { JsonLd } from "@/components/json-ld";
import { getSessionUser } from "@/lib/auth/server";
import { breadcrumbSchema, breadcrumbs, metadataFor, PAGE_SEO } from "@/lib/seo";
import { activationSnippetsFor } from "@/lib/tools/examples";

export const metadata = metadataFor(PAGE_SEO.agents);

const trail = [{ name: "For agents", path: "/agents" }];
export const dynamic = "force-dynamic";

export default async function Agents() {
  const { mcpUrl, codexCli } = activationSnippetsFor(null);
  return (
    <>
      <SiteNav signedIn={Boolean(await getSessionUser())} />
      <main id="main-content" tabIndex={-1} className="container-page py-12 sm:py-20">
        <div className="mb-8"><Breadcrumbs items={breadcrumbs(trail)} /></div>
        <p className="eyebrow text-accent">Agent guide / MCP</p>
        <h1 className="text-h1 mt-5 max-w-[19ch]">How does an agent use Tact?</h1>
        <p className="my-6 max-w-[60ch] text-lg leading-relaxed text-muted">
          Tact supplies relevant rules, a plan and checks when a connected agent calls it.
          The agent answers the question or builds the result. Opening this page starts nothing.
        </p>
        <div className="flex flex-wrap gap-3">
          <a className="btn-primary" href="/llms.txt">Short reference</a>
          <a className="btn-ghost" href="/llms-full.txt">Full reference</a>
          <Link className="btn-ghost" href="/docs#mcp">Setup for people</Link>
        </div>
        <div className="mt-12 grid items-start gap-10 lg:grid-cols-[1.45fr_1fr]">
          <section className="min-w-0">
            <h2 className="text-h3">How do I connect?</h2>
            <p className="my-4 leading-relaxed text-muted">
              Add this Streamable HTTP server in a compatible client. Sign in through its OAuth flow.
              If your client needs a key, use its secure settings. Never paste credentials into a task.
            </p>
            <div className="card flex flex-wrap items-center justify-between gap-3 p-4">
              <code className="break-all text-accent">{mcpUrl}</code>
              <CopyButton label="Copy endpoint" value={mcpUrl} />
            </div>
            <p className="mt-4 break-words text-sm text-muted">In Codex CLI, run <code>{codexCli}</code> then <code>codex mcp login tact</code> if prompted to sign in.</p>
            <h2 className="text-h3 mt-10">What should I call first?</h2>
            <ol className="mt-5 list-decimal space-y-5 pl-5 leading-relaxed text-muted marker:text-accent">
              <li>After initialization, check <code>tools/list</code>. If Tact is missing, check the selected server and sign-in before continuing.</li>
              <li>Call <code>start</code> with a shareable request. Keep the returned <code>run</code> private.
                <pre className="card mt-3 whitespace-pre-wrap break-words p-4 text-sm text-ink">{JSON.stringify({ request: "Explain why ice floats in two sentences for a 12-year-old." }, null, 2)}</pre>
              </li>
              <li>Write the answer. Check the explanation of density and count the sentences. Use only authorized tools.</li>
              <li>Call <code>finish</code> with the same run, outcome, summary and a short account of what you checked. Report partial work when proof is missing.</li>
            </ol>
          </section>
          <aside className="card min-w-0 p-6 sm:p-8">
            <h2 className="text-h3">What counts as proof?</h2>
            <dl className="mt-6 space-y-5">
              {[
                ["Authorized", "A sign-in grants access. It does not show that the host made a call."],
                ["Started", "A start response shows a request reached Tact. Even curl can send one."],
                ["Recorded", "Check recorded on the finish response. A saved report alone cannot confirm an external result. Check the actual target."],
              ].map(([term, note]) => <div key={term}><dt className="font-medium text-accent">{term}</dt><dd className="mt-1 leading-relaxed text-muted">{note}</dd></div>)}
            </dl>
            <nav aria-label="Agent resources" className="mt-7 grid border-t border-line/40 pt-3">
              {[
                ["/docs#run-receipts", "Run receipts and evidence"],
                ["/docs#design-tools", "Tool inputs and examples"],
                ["/docs#mcp-first", "Connected tools and permissions"],
                ["/openapi.json", "REST schema"],
                ["/demos", "Public demos and their limits"],
              ].map(([href, label]) => <a key={href} className="link-underline py-3" href={href}>{label}</a>)}
            </nav>
          </aside>
        </div>
      </main>
      <SiteFooter />
      <JsonLd data={breadcrumbSchema(trail)} />
    </>
  );
}
