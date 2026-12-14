import Link from "next/link";

import { CodeBlock } from "@/components/code-block";

/** The discovery section of /docs, generated front doors and the CLI. */
export function DocsDiscovery() {
  return (
    <section id="discovery" className="mt-14 scroll-mt-24">
      <h2 className="font-heading text-2xl tracking-tight">Discovery and CLI</h2>
      <p className="mt-3 text-sm leading-relaxed text-muted">
        Every front door is generated from one registry, so they cannot drift: REST, MCP, OpenAPI,{" "}
        <code className="font-mono text-ink">llms.txt</code> and the CLI. Adding a tool updates all of them at once.
      </p>
      <dl className="mt-4 divide-y divide-line/20 border-y border-line/20 text-sm leading-relaxed">
        <div className="grid gap-x-6 gap-y-0.5 py-2.5 sm:grid-cols-[10rem_minmax(0,1fr)]">
          <dt>
            <Link href="/openapi.json" className="-my-2.5 inline-flex min-h-10 items-center font-mono text-[12.5px] text-ink link-underline">
              /openapi.json
            </Link>
          </dt>
          <dd className="text-muted">
            OpenAPI 3.1 for the design tools, with every input schema, output schema, example, rate cost and plan gate.
          </dd>
        </div>
        <div className="grid gap-x-6 gap-y-0.5 py-2.5 sm:grid-cols-[10rem_minmax(0,1fr)]">
          <dt>
            <Link href="/llms.txt" className="-my-2.5 inline-flex min-h-10 items-center font-mono text-[12.5px] text-ink link-underline">
              /llms.txt
            </Link>
          </dt>
          <dd className="text-muted">
            The map an agent reads: the loop, every tool, the REST and MCP endpoints, plans and canonical examples.
          </dd>
        </div>
        <div className="grid gap-x-6 gap-y-0.5 py-2.5 sm:grid-cols-[10rem_minmax(0,1fr)]">
          <dt className="font-mono text-[12.5px] text-ink">node bin/tact.mjs</dt>
          <dd className="text-muted">
            A thin CLI that reads the public catalogue, so it knows every design tool without a second registry.
          </dd>
        </div>
      </dl>
      <div className="mt-5">
        <CodeBlock
          title="shell"
          code={`node bin/tact.mjs tools

TACT_API_KEY=tct_live_... node bin/tact.mjs call pick_fonts \\
  --input '{"vibe":"technical, editorial","industry":"developer tools"}'

# or read the body from a file
TACT_API_KEY=tct_live_... node bin/tact.mjs call audit_page --input-file page.json`}
        />
      </div>
    </section>
  );
}
