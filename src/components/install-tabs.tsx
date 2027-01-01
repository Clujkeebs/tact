"use client";

import Link from "next/link";
import { Choice } from "./install-choice";
import { installClients, installDashboard, type InstallClient } from "@/lib/install-client";
import { Fragment, useContext, useId, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { ACTIVATION_KEY_ENV, ACTIVATION_KEY_PLACEHOLDER, LEAN_TOOLS } from "@/lib/activation";
import { CopyButton } from "./copy-button";

/**
 * The snippets this component shows. `activationSnippetsFor` returns all of
 * them, so a page passes its result straight in.
 */
export interface InstallSnippets {
  claudeConnectorUrl: string;
  cursorInstallUrl: string;
  cursorJson: string;
  vscodeInstallUrl: string;
  vscodeJson: string;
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

const TABS = Object.keys(installClients) as InstallClient[];

/** Cursor users look for "Cursor", so its tab carries both names. */
const TAB_NAME: Record<InstallClient, string> = { ...installClients, grok: `Cursor (${installClients.grok})` };

interface Block {
  /** What this way of connecting is, in a few words. */
  title: string;
  /** Whether it signs in or sends an API key. */
  access: "No key needed" | "Uses your API key" | "Optional";
  code: string;
  /** Where a config file goes or where a long command runs. Shown above a multi-line snippet. */
  file?: string;
  /** Slash commands run one at a time, so each line gets its own copy button. */
  perLine?: boolean;
  /** Who this is for or what the snippet is, when the title alone does not say. */
  lead?: ReactNode;
  /** What to do with the snippet, in order. One step is set as a sentence. */
  steps?: ReactNode[];
  /** Worth knowing, but not a step. */
  notes?: ReactNode[];
  /** A one-click way to do what the snippet does, shown above it. */
  action?: { href: string; label: string };
}

function Mono({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <code className={`font-mono text-[11.5px] text-ink/85 ${className}`}>{children}</code>;
}

const CODE = "font-mono text-[12px] leading-relaxed text-ink/85";
const PROSE = "max-w-prose text-[13px] leading-relaxed text-muted";

/**
 * Code that may carry the key the user just created. Until they choose to show
 * it the key is blurred on screen. The text stays in the page, so the copy
 * button and a manual selection both still give the real key.
 */
function Code({ text, secret, shown }: { text: string; secret?: string | null; shown: boolean }) {
  if (!secret || shown || !text.includes(secret)) return <>{text}</>;
  return (
    <>
      {text.split(secret).map((part, index) => (
        <Fragment key={index}>
          {index > 0 ? <span className="blur-[5px]">{secret}</span> : null}
          {part}
        </Fragment>
      ))}
    </>
  );
}

/**
 * Show sign-in first where supported. The snippets are built once in
 * lib/activation so this component does not copy endpoint URLs.
 */
/** A phone has no terminal to paste a command into. */
const PHONE = "(max-width: 640px) and (pointer: coarse)";
const onPhoneChange = (changed: () => void) => {
  const query = window.matchMedia(PHONE);
  query.addEventListener("change", changed);
  return () => query.removeEventListener("change", changed);
};

export function InstallTabs({
  snippets,
  onNeedKey,
  initialClient,
  phoneClient,
  secret = null,
  secretShown = true,
}: {
  initialClient?: InstallClient;
  /** The tab a phone opens on, until the visitor picks one. */
  phoneClient?: InstallClient;
  snippets: InstallSnippets;
  /**
   * On the dashboard the key is on the same page: the "your API key" link
   * becomes a button that reveals it. Elsewhere it links to the dashboard.
   */
  onNeedKey?: () => void;
  /** The key inside the snippets, when the dashboard wants it covered on screen. */
  secret?: string | null;
  /** False keeps that key blurred. Copying is not affected. */
  secretShown?: boolean;
}) {
  const choice = useContext(Choice);
  const [picked, select] = useState<InstallClient | null>(null);
  const phone = useSyncExternalStore(onPhoneChange, () => window.matchMedia(PHONE).matches, () => false);
  const tab = picked ?? (phone && phoneClient ? phoneClient : (initialClient ?? "claude"));
  function setTab(value: InstallClient) {
    select(value);
    choice?.select(value);
  }
  const dashboard = installDashboard(tab);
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

  const blocksByTab: Record<InstallClient, Block[]> = {
    claude: [
      {
        title: "Add Tact as a connector",
        access: "No key needed",
        code: snippets.mcpUrl,
        action: { href: snippets.claudeConnectorUrl, label: "Add to Claude" },
        lead: "For claude.ai, the Claude desktop app and the Claude phone app. A connector added once shows up in all three.",
        steps: [
          "Choose Add to Claude. Claude's connector window opens with the name and URL filled in.",
          "Check the URL is the one shown here, then click Add.",
          "Click Connect, sign in to Tact or continue without an email, and click Allow access.",
          "In a chat, turn Tact on from the tools menu.",
        ],
        notes: [
          "To do it by hand: Customize, Connectors, Add custom connector, name it Tact and paste the URL.",
          "Claude's Free plan allows one custom connector: if Add is greyed out or refused, remove the one you have, or use the Claude Code tab, which has no such limit.",
          "Ask Claude to use Tact start and finish for everyday questions, science, marketing and code. The client decides whether to call tools.",
        ],
      },
    ],
    "claude-code": [
      {
        title: "Install the plugin from a terminal (recommended)",
        access: "No key needed",
        code: snippets.claudeCodeTerminal,
        steps: [
          "Paste it into your terminal, not inside Claude.",
          <>
            Start <Mono>claude</Mono>, run <Mono>/mcp</Mono>, choose tact and sign in.
          </>,
          "Restart any Claude Code session that was already open.",
        ],
        notes: [
          <>
            The plugin adds hooks that remind your agent to call start, bring back open asks after a compaction, and
            can keep a turn going while asks are open. To turn them off, disable the plugin under{" "}
            <Mono>/plugin</Mono>. It also adds the <Mono>/tact:setup</Mono>, <Mono>/tact:run</Mono> and{" "}
            <Mono>/tact:mission</Mono> skills.
          </>,
        ],
      },
      {
        title: "Install the same plugin inside Claude Code",
        access: "No key needed",
        code: snippets.claudeCodePlugin,
        perLine: true,
        steps: [
          "Type the two lines inside Claude Code, in a terminal or the desktop app, one at a time.",
          <>
            Run <Mono>/mcp</Mono>, choose tact and sign in.
          </>,
        ],
      },
      {
        title: "Add the server without the plugin",
        access: "No key needed",
        code: snippets.claudeCode,
        steps: [
          "Run it in a terminal.",
          <>
            Run <Mono>/mcp</Mono> inside Claude Code and sign in.
          </>,
        ],
        notes: [
          <>
            To send an API key instead of signing in, add{" "}
            <Mono>{`--header "Authorization: Bearer ${ACTIVATION_KEY_ENV}"`}</Mono>.
          </>,
        ],
      },
    ],
    codex: [
      {
        title: "Sign in with the Codex CLI",
        access: "No key needed",
        code: snippets.codexCli,
        steps: [
          <>
            Run it in a terminal. If sign-in does not start, run <Mono>codex mcp login tact</Mono>.
          </>,
          "Open the link from Codex, sign in to Tact and choose Allow access.",
          <>
            Run <Mono>codex mcp list</Mono> and check that tact shows OAuth.
          </>,
          "Start a new Codex session and ask it to call Tact start on your first task.",
        ],
      },
      {
        title: "Use an API key instead",
        access: "Uses your API key",
        code: snippets.codexToml,
        file: "~/.codex/config.toml",
        steps: [
          <>
            Add or replace the <Mono>[mcp_servers.tact]</Mono> section in <Mono>~/.codex/config.toml</Mono>.
          </>,
          <>
            Set <Mono>{keyVariable}</Mono> to {keyLink} in the environment that launches Codex.
          </>,
          "Restart Codex.",
        ],
        notes: ["Keep the key out of the file."],
      },
    ],
    grok: [
      {
        title: "Add it with one click",
        access: "No key needed",
        code: snippets.cursorJson,
        file: ".cursor/mcp.json",
        action: { href: snippets.cursorInstallUrl, label: "Add to Cursor" },
        lead: "Works whether your app says Cursor or Grok Build.",
        steps: [
          "Choose Add to Cursor. The app opens and asks to install tact.",
          "Check the URL is the one shown here, then install it.",
          "When the app asks you to sign in, sign in to Tact or continue without an email, then click Allow access.",
        ],
        notes: [
          <>
            If the button does nothing, save the file above as <Mono>.cursor/mcp.json</Mono> in the project, or{" "}
            <Mono>~/.cursor/mcp.json</Mono> for every project.
          </>,
        ],
      },
      {
        title: "Use an API key instead",
        access: "Uses your API key",
        code: snippets.mcpJson,
        file: ".cursor/mcp.json",
        lead: "The same file works whether your app says Cursor or Grok Build.",
        steps: [
          <>
            Save it as <Mono>.cursor/mcp.json</Mono> in the project, or <Mono>~/.cursor/mcp.json</Mono> for every
            project.
          </>,
        ],
        notes: [keyInFile],
      },
    ],
    vscode: [
      {
        title: "Add it with one click",
        access: "No key needed",
        code: snippets.vscodeJson,
        file: ".mcp.json",
        action: { href: snippets.vscodeInstallUrl, label: "Add to VS Code" },
        steps: [
          "Choose Add to VS Code. The app opens and shows the server.",
          "Check the URL is the one shown here, then install it and start it.",
          "When VS Code asks you to sign in, sign in to Tact or continue without an email, then click Allow access.",
          "Open chat in agent mode and ask it to call Tact start on your first task.",
        ],
        notes: [
          <>
            If the button does nothing, save the file above as <Mono>.mcp.json</Mono> in the top folder of the project.
          </>,
        ],
      },
    ],
    freebuff: [
      {
        title: "Add a config file",
        access: "Uses your API key",
        code: snippets.freebuffJson,
        file: "~/.agents/mcp.json",
        steps: [
          <>
            Save it as <Mono>~/.agents/mcp.json</Mono> for every project, or <Mono>.agents/mcp.json</Mono> in one
            project.
          </>,
          ...(snippets.includesKey
            ? []
            : [
                <>
                  Export <Mono>{keyVariable}</Mono> with {keyLink} in the shell that starts Freebuff. It fills in the
                  header.
                </>,
              ]),
          <>
            Restart <Mono>freebuff</Mono> from inside the project folder.
          </>,
        ],
        notes: snippets.includesKey
          ? ["The key you just created is already in it, so keep the file private."]
          : undefined,
      },
      {
        title: "Add one line to AGENTS.md",
        access: "Optional",
        code: snippets.freebuffRules,
        lead: (
          <>
            Freebuff reads <Mono>AGENTS.md</Mono> and <Mono>CLAUDE.md</Mono> in the project. This line asks it to call
            start on every task without being asked.
          </>
        ),
        notes: [
          <>
            The tools show up as <Mono>tact__start</Mono>, <Mono>tact__finish</Mono> and so on.
          </>,
        ],
      },
    ],
    other: [
      {
        title: "Any other MCP client",
        access: "Uses your API key",
        code: snippets.mcpJson,
        file: "MCP config",
        lead: "Most clients take this shape: the server URL and an Authorization header. The server speaks streamable HTTP, so there is nothing to install.",
        notes: [keyInFile],
      },
    ],
    curl: [
      {
        title: "Send one start call",
        access: "Uses your API key",
        code: snippets.curl,
        file: "Terminal",
        lead: "No MCP client: one JSON-RPC request to the same endpoint. The reply is the brief and the plan your agent would get, and it counts as one call.",
        notes: [
          snippets.includesKey ? (
            "The key you just created is already in the command."
          ) : (
            <>
              Export <Mono>{keyVariable}</Mono> with {keyLink} first.
            </>
          ),
        ],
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
      {/* Three to a row on a phone, so every client is in view without scrolling sideways. */}
      <div
        className="grid grid-cols-3 gap-1 border-b border-line/40 p-1.5 sm:flex sm:flex-wrap"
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
              className={`min-h-10 rounded-control border px-2 text-[13px] leading-tight transition sm:px-3 ${
                selected
                  ? "border-line/70 bg-elevated text-ink"
                  : "border-transparent text-muted hover:bg-elevated/50 hover:text-ink"
              }`}
            >
              {TAB_NAME[item]}
            </button>
          );
        })}
      </div>

      <div role="tabpanel" id={panelId} aria-labelledby={`${baseId}-tab-${activeIndex}`}>
        {blocks.map((block, blockIndex) => {
          // A command on one line gets its copy button beside it, like the plugin lines.
          const lines = block.perLine || !block.code.includes("\n");
          const steps = block.steps ?? [];
          return (
            <div key={block.title} className={blockIndex > 0 ? "border-t border-line/40" : undefined}>
              <div className="px-4 pt-4">
                <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                  <p className="text-sm font-medium text-ink">{block.title}</p>
                  <p className="meta">{block.access}</p>
                </div>
                {block.lead ? <p className={`mt-1.5 ${PROSE}`}>{block.lead}</p> : null}
                {block.action ? (
                  <a
                    href={block.action.href}
                    {...(block.action.href.startsWith("https:") ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                    className="btn-primary mt-3 w-full sm:w-auto"
                  >
                    {block.action.label}
                  </a>
                ) : null}
              </div>

              {lines ? (
                <ol className="mt-3 border-y border-line/30 bg-background/60">
                  {block.code.split("\n").map((line, lineIndex) => (
                    <li
                      key={line}
                      className={`flex items-center gap-3 py-1.5 pl-4 pr-1.5 ${lineIndex > 0 ? "border-t border-line/20" : ""}`}
                    >
                      {/* One short command a line: wrap it so a phone shows the whole command. */}
                      <pre className={`min-w-0 flex-1 whitespace-pre-wrap [overflow-wrap:anywhere] ${CODE}`}>
                        <code>
                          <Code text={line} secret={secret} shown={secretShown} />
                        </code>
                      </pre>
                      <CopyButton value={line} />
                    </li>
                  ))}
                </ol>
              ) : (
                <div className="mt-3 border-y border-line/30 bg-background/60">
                  <div className="flex items-center justify-between gap-3 border-b border-line/20 py-1.5 pl-4 pr-1.5">
                    <p className="min-w-0 font-mono text-[11.5px] text-muted [overflow-wrap:anywhere]">{block.file}</p>
                    <CopyButton value={block.code} />
                  </div>
                  {/* A config file keeps its shape and scrolls. */}
                  <pre tabIndex={0} className={`overflow-x-auto p-4 ${CODE}`}>
                    <code>
                      <Code text={block.code} secret={secret} shown={secretShown} />
                    </code>
                  </pre>
                </div>
              )}

              <div className="space-y-2.5 px-4 pb-4 pt-3">
                {steps.length > 1 ? (
                  <ol className={`list-decimal space-y-1 pl-5 marker:text-muted ${PROSE}`}>
                    {steps.map((step, stepIndex) => (
                      <li key={stepIndex} className="pl-1">
                        {step}
                      </li>
                    ))}
                  </ol>
                ) : steps.length === 1 ? (
                  <p className={PROSE}>{steps[0]}</p>
                ) : null}
                {block.notes?.map((note, noteIndex) => (
                  <p key={noteIndex} className="max-w-prose text-xs leading-relaxed text-muted">
                    {note}
                  </p>
                ))}
              </div>
            </div>
          );
        })}
        {!onNeedKey && (
          <div className="border-t border-line/40 p-4">
            <Link href={dashboard} className="btn-ghost w-full sm:w-auto">Continue setup in Tact</Link>
          </div>
        )}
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
