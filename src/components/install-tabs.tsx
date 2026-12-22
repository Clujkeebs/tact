"use client";

import Link from "next/link";
import { Choice } from "./install-choice";
import { installClients, installDashboard, type InstallClient } from "@/lib/install-client";
import { useContext, useId, useRef, useState, type ReactNode } from "react";
import { ACTIVATION_KEY_ENV, ACTIVATION_KEY_PLACEHOLDER, LEAN_TOOLS } from "@/lib/activation";
import { CopyButton } from "./copy-button";

/**
 * The snippets this component shows. `activationSnippetsFor` returns all of
 * them, so a page passes its result straight in.
 */
export interface InstallSnippets {
  claudeConnectorUrl: string;
  claudeCodeTerminal: string;
  /** True when a key the user just created is already inside the key snippets. */
  includesKey?: boolean;
  mcpUrl: string;
  leanUrl: string;
  claudeCodePlugin: string;
  claudeCode: string;
  mcpJson: string;
  codexCli: string;
  codexToml: string;
  freebuffJson: string;
  freebuffRules: string;
  curl: string;
}

const ids = Object.keys(installClients) as InstallClient[];
const TABS = Object.values(installClients);
type Tab = (typeof TABS)[number];

interface Block {
  /** What the snippet is and whether it needs a key, in a few words. */
  label: string;
  code: string;
  /** Slash commands run one at a time, so each line gets its own copy button. */
  perLine?: boolean;
  note: ReactNode;
  /** A one-click way to do what the snippet does, shown above it. */
  action?: { href: string; label: string };
}

function Mono({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <code className={`font-mono text-[11.5px] text-ink/85 ${className}`}>{children}</code>;
}

const CODE = "font-mono text-[12px] leading-relaxed text-ink/85";

/**
 * Show sign-in first where supported. The snippets are built once in
 * lib/activation so this component does not copy endpoint URLs.
 */
export function InstallTabs({
  snippets,
  onNeedKey,
  initialClient,
}: {
  initialClient?: InstallClient;
  snippets: InstallSnippets;
  /**
   * On the dashboard the key is on the same page: the "your API key" link
   * becomes a button that reveals it. Elsewhere it links to the dashboard.
   */
  onNeedKey?: () => void;
}) {
  const choice = useContext(Choice);
  const [tab, select] = useState<Tab>(installClients[initialClient ?? "claude"]);
  function setTab(value: Tab) {
    select(value);
    choice?.select(ids[TABS.indexOf(value)]);
  }
  const dashboard = installDashboard(ids[TABS.indexOf(tab)]);
  const baseId = useId();
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const keyLink = onNeedKey ? (
    <button type="button" onClick={onNeedKey} className="link-underline text-ink">
      your API key
    </button>
  ) : (
    <Link href={dashboard} className="link-underline text-ink">
      your API key
    </Link>
  );
  const keyVariable = ACTIVATION_KEY_ENV.slice(1);
  const keyInFile = snippets.includesKey ? (
    "The key you just created is already in it."
  ) : (
    <>
      Replace <Mono>{ACTIVATION_KEY_PLACEHOLDER}</Mono> with {keyLink}.
    </>
  );

  const blocksByTab: Record<Tab, Block[]> = {
    "Claude app": [
      {
        label: "One click. No key.",
        code: snippets.mcpUrl,
        action: { href: snippets.claudeConnectorUrl, label: "Add to Claude" },
        note: "For claude.ai, the Claude desktop app and the Claude phone app: a connector added once shows up in all three. Add to Claude opens Claude's connector window with the name and URL filled in. Check the URL is this one, click Add, then Connect, sign in to Tact and click Allow access. In a chat, turn Tact on from the tools menu. Ask Claude to use Tact start and finish for everyday questions, science, marketing and code. The client decides whether to call tools. To do it by hand: Customize, Connectors, Add custom connector, name it Tact and paste the URL. Claude's Free plan allows one custom connector: if Add is greyed out or refused, remove the one you have, or use the Claude Code tab, which has no such limit.",
      },
    ],
    "Claude Code": [
      {
        label: "Terminal, one line. Recommended. No key.",
        code: snippets.claudeCodeTerminal,
        note: (
          <>
            Paste it into your terminal, not inside Claude. Then start <Mono>claude</Mono>, run <Mono>/mcp</Mono>,
            choose tact and sign in. Restart any Claude Code session that was already open.
          </>
        ),
      },
      {
        label: "Inside Claude Code. No key.",
        code: snippets.claudeCodePlugin,
        perLine: true,
        note: (
          <>
            The same plugin, typed inside Claude Code in a terminal or the desktop app, one line at a time. Then run{" "}
            <Mono>/mcp</Mono>, choose tact and sign in. The plugin also
            installs two hooks that remind the agent to call start on every task and after a compaction, and the{" "}
            <Mono>/tact:setup</Mono>, <Mono>/tact:run</Mono> and <Mono>/tact:mission</Mono> skills.
          </>
        ),
      },
      {
        label: "Without the plugin. No key.",
        code: snippets.claudeCode,
        note: (
          <>
            Run it in a terminal, then <Mono>/mcp</Mono> inside Claude Code to sign in. To send an API key instead of
            signing in, add <Mono>{`--header "Authorization: Bearer ${ACTIVATION_KEY_ENV}"`}</Mono>.
          </>
        ),
      },
    ],
    Codex: [
      {
        label: "Sign in with the Codex CLI",
        code: snippets.codexCli,
        note: (
          <>
            Run this in a terminal. If sign-in does not start, run <Mono>codex mcp login tact</Mono>.
            Open the link from Codex, sign in to Tact and choose Allow access. Run <Mono>codex mcp list</Mono>{" "}
            and check that tact shows OAuth. Start a new Codex session and ask it to call Tact start on your first task.
          </>
        ),
      },
      {
        label: "Alternative: use an API key",
        code: snippets.codexToml,
        note: (
          <>
            Add or replace the <Mono>[mcp_servers.tact]</Mono> section in <Mono>~/.codex/config.toml</Mono>.
            Set <Mono>{keyVariable}</Mono> to {keyLink} in the environment that launches Codex, then restart Codex.
            Keep the key out of the file.
          </>
        ),
      },
    ],
    "Grok Build": [
      {
        label: "Config file, with your API key",
        code: snippets.mcpJson,
        note: (
          <>
            Save it as <Mono>.cursor/mcp.json</Mono> in the project, or <Mono>~/.cursor/mcp.json</Mono> for every
            project. Grok Build was Cursor until 30 November 2026 and still reads that path. {keyInFile}
          </>
        ),
      },
    ],
    Freebuff: [
      {
        label: "Config file, with your API key",
        code: snippets.freebuffJson,
        note: (
          <>
            Save it as <Mono>~/.agents/mcp.json</Mono> for every project, or <Mono>.agents/mcp.json</Mono> in one
            project, then restart <Mono>freebuff</Mono> from inside the project folder.{" "}
            {snippets.includesKey ? (
              "The key you just created is already in it, so keep the file private."
            ) : (
              <>
                Export <Mono>{keyVariable}</Mono> with {keyLink} in the shell that starts Freebuff; it fills in the
                header.
              </>
            )}
          </>
        ),
      },
      {
        label: "One line for AGENTS.md",
        code: snippets.freebuffRules,
        note: (
          <>
            Freebuff reads <Mono>AGENTS.md</Mono> and <Mono>CLAUDE.md</Mono> in the project. This line asks it to call
            start on every task without being asked. The tools show up as <Mono>tact__start</Mono>,{" "}
            <Mono>tact__finish</Mono> and so on.
          </>
        ),
      },
    ],
    "Other clients": [
      {
        label: "Any other MCP client",
        code: snippets.mcpJson,
        note: (
          <>
            Most clients take this shape: the server URL and an Authorization header. The server speaks streamable
            HTTP, so there is nothing to install. {keyInFile}
          </>
        ),
      },
    ],
    curl: [
      {
        label: "One start call, with your API key",
        code: snippets.curl,
        note: (
          <>
            No MCP client: one JSON-RPC request to the same endpoint. The reply is the brief and the plan your agent
            would get, and it counts as one call.{" "}
            {snippets.includesKey ? (
              "The key you just created is already in the command."
            ) : (
              <>
                Export <Mono>{keyVariable}</Mono> with {keyLink} first.
              </>
            )}
          </>
        ),
      },
    ],
  };

  const blocks = blocksByTab[tab];
  const leanDirect = LEAN_TOOLS.filter((name) => name !== "use");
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
      <div
        className="flex flex-wrap gap-1 border-b border-line/40 px-2 py-1.5"
        role="tablist"
        aria-label="Client"
        onKeyDown={onKeyDown}
      >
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
              className={`min-h-10 rounded-control px-3 text-[13px] transition ${
                selected ? "bg-elevated text-ink" : "text-muted hover:text-ink"
              }`}
            >
              {item}
            </button>
          );
        })}
      </div>

      <div role="tabpanel" id={panelId} aria-labelledby={`${baseId}-tab-${activeIndex}`}>
        {!onNeedKey && (
          <div className="px-4 pt-4">
            <Link href={dashboard} className="btn-ghost w-full sm:w-auto">Continue setup in Tact</Link>
          </div>
        )}
        {blocks.map((block, blockIndex) => {
          // A command on one line gets its copy button beside it, like the plugin lines.
          const lines = block.perLine || !block.code.includes("\n");
          return (
          <div key={block.label} className={blockIndex > 0 ? "border-t border-line/40" : undefined}>
            {block.action ? (
              <div className="px-4 pt-4">
                <a href={block.action.href} target="_blank" rel="noopener noreferrer" className="btn-primary w-full sm:w-auto">
                  {block.action.label}
                </a>
              </div>
            ) : null}
            <div className="flex min-h-[52px] items-center justify-between gap-3 py-1.5 pl-4 pr-1.5">
              <p className="min-w-0 text-[13px] font-medium leading-snug text-muted">{block.label}</p>
              {lines ? null : <CopyButton value={block.code} />}
            </div>
            {lines ? (
              <ol className="border-y border-line/30 bg-background/60">
                {block.code.split("\n").map((line, lineIndex) => (
                  <li
                    key={line}
                    className={`flex items-center gap-3 py-1.5 pl-4 pr-1.5 ${lineIndex > 0 ? "border-t border-line/20" : ""}`}
                  >
                    {/* One short command a line: wrap it so a phone shows the whole command. */}
                    <pre className={`min-w-0 flex-1 whitespace-pre-wrap [overflow-wrap:anywhere] ${CODE}`}>
                      <code>{line}</code>
                    </pre>
                    <CopyButton value={line} />
                  </li>
                ))}
              </ol>
            ) : (
              // A config file keeps its shape and scrolls.
              <pre tabIndex={0} className={`overflow-x-auto border-y border-line/30 bg-background/60 p-4 ${CODE}`}>
                <code>{block.code}</code>
              </pre>
            )}
            <p className="px-4 py-3 text-xs leading-relaxed text-muted">{block.note}</p>
          </div>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-line/40 bg-background/30 px-4 py-3">
        <p className="min-w-0 flex-1 basis-64 text-xs leading-relaxed text-muted">
          Watching your context? <Mono className="[overflow-wrap:anywhere]">{snippets.leanUrl}</Mono>
          {` exposes ${LEAN_TOOLS.length} tools instead of the full list: `}
          <Mono>{leanDirect.join(", ")}</Mono> and one <Mono>use</Mono> tool that reaches everything else.
        </p>
        <CopyButton value={snippets.leanUrl} label="Copy lean URL" />
      </div>
    </div>
  );
}
