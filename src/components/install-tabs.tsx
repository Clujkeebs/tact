"use client";

import { useState } from "react";
import { CopyButton } from "./copy-button";

const TABS = ["Claude Code", "Cursor", "Claude Desktop", "curl"] as const;
type Tab = (typeof TABS)[number];

export function InstallTabs({ baseUrl }: { baseUrl: string }) {
  const [tab, setTab] = useState<Tab>("Claude Code");

  const snippets: Record<Tab, { language: string; code: string; note: string }> = {
    "Claude Code": {
      language: "bash",
      note: "Adds the server for this project. Run it from your repo root.",
      code: `claude mcp add --transport http taste ${baseUrl}/api/mcp \\
  --header "Authorization: Bearer $TASTE_API_KEY"`,
    },
    Cursor: {
      language: "json",
      note: "Save as .cursor/mcp.json in the project, then reload MCP servers.",
      code: `{
  "mcpServers": {
    "taste": {
      "url": "${baseUrl}/api/mcp",
      "headers": {
        "Authorization": "Bearer tsk_live_YOUR_KEY"
      }
    }
  }
}`,
    },
    "Claude Desktop": {
      language: "json",
      note: "Settings → Developer → Edit Config. Restart Claude after saving.",
      code: `{
  "mcpServers": {
    "taste": {
      "url": "${baseUrl}/api/mcp",
      "headers": {
        "Authorization": "Bearer tsk_live_YOUR_KEY"
      }
    }
  }
}`,
    },
    curl: {
      language: "bash",
      note: "The same tools over plain REST. No MCP client required.",
      code: `curl -s ${baseUrl}/api/v1/pick_fonts \\
  -H "Authorization: Bearer $TASTE_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"vibe":"editorial, confident","industry":"fintech","use_case":"pricing"}'`,
    },
  };

  const active = snippets[tab];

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
