"use client";

import { useId, useRef, useState } from "react";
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
  const baseId = useId();
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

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
  const panelId = `${baseId}-panel`;
  const activeIndex = TABS.indexOf(tab);

  function onKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    const next =
      event.key === "ArrowRight"
        ? (activeIndex + 1) % TABS.length
        : event.key === "ArrowLeft"
          ? (activeIndex - 1 + TABS.length) % TABS.length
          : event.key === "Home"
            ? 0
            : event.key === "End"
              ? TABS.length - 1
              : -1;
    if (next < 0) return;
    event.preventDefault();
    setTab(TABS[next]);
    tabRefs.current[next]?.focus();
  }

  return (
    <div className="min-w-0 overflow-hidden rounded-panel border border-line/40 bg-surface/60">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line/40 px-3 py-2">
        <div className="flex flex-wrap gap-1" role="tablist" aria-label="Install method" onKeyDown={onKeyDown}>
          {TABS.map((item, index) => {
            const selected = tab === item;
            return (
              <button
                key={item}
                ref={(node) => {
                  tabRefs.current[index] = node;
                }}
                type="button"
                role="tab"
                id={`${baseId}-tab-${index}`}
                aria-selected={selected}
                aria-controls={panelId}
                tabIndex={selected ? 0 : -1}
                onClick={() => setTab(item)}
                className={`rounded-control px-2.5 py-1.5 text-xs transition ${
                  selected ? "bg-elevated text-ink" : "text-muted hover:text-ink"
                }`}
              >
                {item}
              </button>
            );
          })}
        </div>
        <CopyButton value={active.code} label="Copy" />
      </div>
      <div role="tabpanel" id={panelId} aria-labelledby={`${baseId}-tab-${activeIndex}`}>
        <pre tabIndex={0} className="overflow-x-auto bg-background/60 p-4 font-mono text-[12px] leading-relaxed text-ink/85">
          <code>{active.code}</code>
        </pre>
        <p className="border-t border-line/40 px-4 py-2.5 text-xs text-muted">{active.note}</p>
      </div>
    </div>
  );
}
