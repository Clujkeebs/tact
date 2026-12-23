import Link from "next/link";
import { LEAN_TOOL_NAMES, USE_TOOL, WORKSPACE_TOOL_CATALOGUE } from "@/lib/mcp/workspace-catalogue";

/**
 * Every tool the MCP server registers for an account, in catalogue order: the
 * loop first, then projects, missions, skills, research, checkpoints and memory.
 * The list is the catalogue itself, so a tool added there appears here.
 */
export function DocsAgentTools() {
  return (
    <section id="agent-tools" className="mt-16 scroll-mt-24 border-t border-line/30 pt-10">
      <h2 className="font-heading text-2xl tracking-tight">Agent tools</h2>
      <p className="mt-3 text-sm leading-relaxed text-muted">
        The {WORKSPACE_TOOL_CATALOGUE.length} tools below are served over MCP and scoped to your account.{" "}
        <code className="font-mono text-ink">start</code> costs one call from your monthly quota. Every other tool here
        is free. Open a row to read the description your agent is given, word for word.
      </p>

      <div className="mt-5 divide-y divide-line/30 border-y border-line/30">
        {WORKSPACE_TOOL_CATALOGUE.map((tool) => (
          <details key={tool.name} id={`tool-${tool.name}`} className="group scroll-mt-24">
            <summary className="grid cursor-pointer list-none grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-4 gap-y-0.5 py-3 text-sm sm:grid-cols-[11rem_minmax(0,1fr)_auto]">
              <code className="min-w-0 break-words font-mono text-[12.5px] text-accent">{tool.name}</code>
              <span className="col-start-1 row-start-2 min-w-0 text-ink sm:col-start-2 sm:row-start-1">{tool.title}</span>
              <span
                className="col-start-2 row-start-1 font-mono text-muted transition group-open:rotate-45 sm:col-start-3"
                aria-hidden="true"
              >
                +
              </span>
            </summary>
            <p className="-mt-1 pb-3 text-sm leading-relaxed text-muted sm:pl-[12rem] sm:pr-8">{tool.description}</p>
          </details>
        ))}
      </div>

      <p className="mt-4 text-xs leading-relaxed text-muted">
        Use <code>/mcp/lean</code> for clients that drop query parameters. The original <code>/mcp?tools=lean</code> still works. The lean endpoint lists {LEAN_TOOL_NAMES.length} tools instead:{" "}
        {LEAN_TOOL_NAMES.filter((name) => name !== USE_TOOL.name).join(", ")} and{" "}
        <code className="font-mono text-ink">{USE_TOOL.name}</code>, which can run the full catalogue under the same permissions and metering.
        Call <code>use</code> with <code>{"{}"}</code> to browse or <code>{'{"tool":"pick_fonts","help":true}'}</code> to inspect
        an input schema without running the tool. This shorter list does not restrict access.{" "}
        <Link className="link-underline text-ink" href="/blog/mcp-server-token-cost">Compare full and lean MCP discovery costs</Link>.
      </p>
    </section>
  );
}
