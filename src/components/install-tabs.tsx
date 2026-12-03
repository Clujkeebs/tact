"use client";

import { useState } from "react";
import { CopyButton } from "./copy-button";

export interface InstallSnippets {
  claudeCode: string;
  claudeDesktop: string;
  mcpJson: string;
  curl: string;
}

const TABS = ["Claude Code", "Cursor", "Claude Desktop", "curl"] as const;
type Tab = (typeof TABS)[number];

/**
 * Install examples for the docs and the activation panel. The snippets are
 * built on the server from the registry, so this component never holds a second
 * hand-written copy of a tool example.
 */
export function InstallTabs({ snippets }: { snippets: InstallSnippets }) {
  const [tab, setTab] = useState<Tab>("Claude Code");

  const snippetsByTab: Record<Tab, { code: string; note: string }> = {
    "Claude Code": {
      note: "Adds the server for this project. Run it from your repo root.",
      code: snippets.claudeCode,
    },
    Cursor: {
      note: "Save as .cursor/mcp.json in the project, then reload MCP servers.",
      code: snippets.mcpJson,
    },
    "Claude Desktop": {
      note: "Customize → Connectors → Add → Custom (Web). Add the URL, then the Authorization header under Request headers. Free plans allow one custom connector.",
      code: snippets.claudeDesktop,
    },
    curl: {
      note: "The same tools over plain REST. No MCP client required.",
      code: snippets.curl,
    },
  };

  const active = snippetsByTab[tab];

  return (
    <div className="min-w-0 overflow-hidden rounded-2xl border border-line/40 bg-surface/60">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line/40 px-3 py-2">
        <div className="flex flex-wrap gap-1" role="tablist" aria-label="Install method">
          {TABS.map((item) => (
            <button
              key={item}
              type="button"
              role="tab"
              aria-selected={tab === item}
              onClick={() => setTab(item)}
              className={`rounded-md px-2.5 py-1.5 text-xs transition ${
                tab === item ? "bg-elevated text-ink" : "text-muted hover:text-ink"
              }`}
            >
              {item}
            </button>
          ))}
        </div>
        <CopyButton value={active.code} label="Copy" />
      </div>
      <pre tabIndex={0} className="overflow-x-auto bg-background/60 p-4 font-mono text-[12px] leading-relaxed text-ink/85">
        <code>{active.code}</code>
      </pre>
      <p className="border-t border-line/40 px-4 py-2.5 text-xs text-muted">{active.note}</p>
    </div>
  );
}
