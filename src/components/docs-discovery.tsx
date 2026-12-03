import Link from "next/link";

import { CodeBlock } from "@/components/code-block";

/** The discovery section of /docs, generated front doors and the CLI. */
export function DocsDiscovery() {
  return (
    <section id="discovery" className="mt-14 scroll-mt-24">
      <h2 className="font-heading text-2xl font-semibold tracking-tight">Discovery &amp; CLI</h2>
      <p className="mt-3 text-sm leading-relaxed text-muted">
        Every front door is generated from one registry, so they cannot drift: REST, MCP, OpenAPI,{" "}
        <code className="font-mono text-ink">llms.txt</code> and the CLI. Adding a tool updates all of them at once.
      </p>
      <ul className="mt-4 space-y-2 text-sm leading-relaxed text-muted">
        <li>
          <Link href="/openapi.json" className="text-ink link-underline">
            /openapi.json
          </Link>{" "}
          — OpenAPI 3.1 with every input schema, output schema, example, rate cost and plan gate.
        </li>
        <li>
          <Link href="/llms.txt" className="text-ink link-underline">
            /llms.txt
          </Link>{" "}
          — the agent-readable map: tools, REST and MCP endpoints, plans and canonical examples.
        </li>
        <li>
          <code className="font-mono text-ink">node bin/taste.mjs</code> — a thin CLI that reads the public catalogue,
          so it knows every tool without a second registry.
        </li>
      </ul>
      <div className="mt-5">
        <CodeBlock
          title="shell"
          code={`node bin/taste.mjs tools

TASTE_API_KEY=tsk_live_... node bin/taste.mjs call pick_fonts \\
  --input '{"vibe":"technical, editorial","industry":"developer tools"}'

# or read the body from a file
TASTE_API_KEY=tsk_live_... node bin/taste.mjs call audit_page --input-file page.json`}
        />
      </div>
    </section>
  );
}
