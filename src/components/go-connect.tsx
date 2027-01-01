"use client";

import { useEffect, useRef, useState } from "react";
import { FIRST_EXAMPLE as manual, FIRST_MCP_PROMPT as task, ACTIVATION_TOOL, buildActivationSnippets, parseActivationSnapshot, type ActivationCallSummary } from "@/lib/activation";
import { checkoutWalkthrough } from "@/lib/checkout-walkthrough";
import { CallReceipt } from "./call-receipt";
import { CopyButton } from "./copy-button";

import { goClients as clients, goClient, type GoClient as Client } from "@/lib/install-client";

function CheckoutReview({ lean }: { lean: boolean }) {
  const [project, setProject] = useState("");
  const [open, setOpen] = useState(false);
  const { task, check } = checkoutWalkthrough(project, lean);
  return <div>
    <button type="button" className="link-underline min-h-11 text-accent" aria-expanded={open}
      onClick={() => {
        if (!project) setProject("checkout-" + crypto.randomUUID().slice(0, 12));
        setOpen(!open);
      }}>Try a checkout review</button>
    {open && <div className="space-y-3 rounded-control border border-line p-4">
      <p className="font-medium text-ink">Find one fix in a <a href="/references/bootstrap-checkout?device=tablet&state=errors" target="_blank" rel="noopener noreferrer" className="link-underline">tablet checkout example ↗</a></p>
      <p>Ask for one fix and a keyboard test. Your agent should cite the screenshot and report what it checked. Copying runs nothing. Calls use your usual limits.</p>
      <details><summary className="cursor-pointer py-2">Preview task</summary>
        <p className="select-text text-ink [overflow-wrap:anywhere]">{task}</p>
      </details>
      <CopyButton label="Copy checkout task" value={task} className="min-h-11" />
      <p className="font-medium text-ink">In another chat, check this task</p>
      <p>Paste into a trusted chat on the same Tact account to see the reported status for <code className="break-all">{project}</code>. Save this prompt before leaving. A new visit uses a new label.</p>
      <details><summary className="cursor-pointer py-2">Preview status check</summary>
        <p className="select-text text-ink [overflow-wrap:anywhere]">{check}</p>
      </details>
      <CopyButton label="Copy fresh chat check" value={check} className="min-h-11" />
    </div>}
  </div>;
}

function Setup({ client, baseUrl, lean, onManual }: { client: Client; lean: boolean; baseUrl: string; onManual: () => void }) {
  const snippets = buildActivationSnippets({ baseUrl });
  if (client === "manual") return <div className="space-y-3">
    <p>Paste this into any chat, including the Gemini app. This is a manual handoff. It won’t call Tact or save a run.</p>
    <p>{manual}</p>
    <CopyButton label="Copy standalone task" value={manual} />
    <p>For your own goal, type it below and choose Preview, then Copy optimized prompt. <a className="link-underline" href="/docs#chat-handoff">Manual handoff guide</a></p>
  </div>;

  const command = client === "codex" ? snippets.codexCli :
    client === "claude-code" ? snippets.claudeCode + (lean ? "/lean" : "") :
    client === "gemini" ? "gemini mcp add --transport http tact " + snippets.mcpUrl : null;
  return <div className="space-y-3">
    <h3 className="font-medium text-ink">1. Connect {clients[client]}</h3>
    {client === "claude" && <p><a className="link-underline text-accent" target="_blank" rel="noopener noreferrer" href={snippets.claudeConnectorUrl}>Add Tact to Claude ↗</a> or paste this URL under Customize → Connectors → Add custom connector.</p>}
    {client === "cursor" && <>
      <p><a className="btn-primary" href={snippets.cursorInstallUrl}>Add to Cursor</a></p>
      <p>The app opens and asks to install tact. It may be called Grok Build. If nothing opens, add a remote server with this URL in its MCP settings.</p>
    </>}
    {client === "vscode" && <>
      <p><a className="btn-primary" href={snippets.vscodeInstallUrl}>Add to VS Code</a></p>
      <p>The app opens and shows the server to install. Start it and sign in when asked. If nothing opens, run <code>MCP: Add Server</code> from the Command Palette, choose HTTP and use this URL.</p>
    </>}
    {client === "chatgpt" && <>
      <p>Creating a custom connection requires ChatGPT web and <a className="link-underline" href="https://help.openai.com/en/articles/12584461">workspace permission</a> on Business or Enterprise/Edu. The mobile app can’t create one. If Tact is already available in your workspace, skip to step 2.</p>
      <div>
        <p>Don’t see Add custom MCP server?</p>
        <button type="button" className="btn-ghost mt-2 min-h-11" onClick={onManual}>Use manual handoff</button>
      </div>
      <p>To create a connection, open Plugins → + → Add custom MCP server. Enter Tact and the URL below, choose OAuth, review the warning and create the plugin. Check the tools before using it.</p>
    </>}
    {client === "other" && <p>Add a remote Streamable HTTP server named Tact. Choose OAuth if supported. For key-only clients, use <a className="link-underline" href="/dashboard?client=other">dashboard setup</a>. Keep keys out of chat and URLs.</p>}
    {client === "claude-code" && <p>
      <strong className="text-ink">{lean ? "Lean · 6 tools listed" : "Full tool list"}</strong>.{" "}
      {lean && <>Call <code>use</code> to reach the other tools. </>}
      Choose one setup. If <code>tact</code> is already configured, review it in <code>/mcp</code> and update its URL instead of adding a second server. This page won’t change it.
    </p>}
    {command && <p>Run this in a terminal with the CLI installed. On a tablet without a terminal, use a compatible web app or the manual option.</p>}
    <div className="rounded-control border border-line p-3">
      <code className="mb-2 block select-all text-ink [overflow-wrap:anywhere]">{command ?? snippets.mcpUrl}</code>
      <CopyButton label={command ? "Copy command" : "Copy server URL"} value={command ?? snippets.mcpUrl} />
    </div>
    <p>
      {client === "codex" && <>If prompted, follow the sign-in link. Otherwise run <code>codex mcp login tact</code>. </>}
      {client === "claude-code" && <>Open Claude Code and use <code>/mcp</code> to authenticate Tact. </>}
      {client === "gemini" && <>Open Gemini CLI and use <code>/mcp auth tact</code> if prompted. This is separate from the Gemini chat app. </>}
      On the Tact page, sign in or choose Continue without an email, then review access before approving. If your app lacks custom MCP, choose the manual option above.
    </p>
    <h3 className="font-medium text-ink">2. Try a task in a new chat</h3>
    <p>Enable Tact in the chat’s tools and paste this request.</p>
    <p className="border-l-2 border-accent pl-3 text-ink">{task}</p>
    <CopyButton value={task} label="Copy first task" />
  </div>;
}

type Status = "checking" | "waiting" | "error" | "signin" | ActivationCallSummary;

function StartCheck({ client, signedIn, lean }: { client: Client | ""; lean: boolean; signedIn: boolean }) {
  const [status, setStatus] = useState<Status>(signedIn ? "checking" : "signin");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!signedIn) return;
    let current: AbortController | undefined;
    function check() {
      if (document.hidden) return;
      current?.abort();
      setStatus("checking");
      const controller = new AbortController();
      current = controller;
      const timeout = setTimeout(() => controller.abort(), 10000);
      fetch("/api/activation", { cache: "no-store", signal: controller.signal })
        .then(async response => {
          if (response.status === 401) return "signin" as const;
          const snapshot = response.ok && parseActivationSnapshot(await response.json());
          if (!snapshot || (snapshot.latest && snapshot.latest.tool !== ACTIVATION_TOOL)) return "error" as const;
          return snapshot.latest ?? "waiting" as const;
        })
        .catch(() => "error" as const)
        .then(result => { if (current === controller) setStatus(result); })
        .finally(() => clearTimeout(timeout));
    }
    check();
    document.addEventListener("visibilitychange", check);
    return () => { document.removeEventListener("visibilitychange", check); current?.abort(); current = undefined; };
  }, [attempt, signedIn]);

  const back = client ? "/go?client=" + client + (lean ? "&tools=lean" : "") : "/go";
  return <div className="border-t border-line pt-4">
    <div role="status">
      {status === "signin" && <a className="link-underline inline-flex min-h-11 items-center text-accent" href={"/login?next=" + encodeURIComponent(back)}>Sign in to check recent starts</a>}
      {status === "checking" && "Checking recent calls…"}
      {status === "error" && "Couldn’t check recent calls. Try again."}
      {status === "waiting" && "No completed start in the last 50 calls. Check the account and ask your agent to call Tact start."}
      {typeof status === "object" && <>
        <p className="font-medium text-ink">Most recent start on this account · {status.created_at.slice(0,10)}</p>
        <CallReceipt call={status} />
        <p className="mt-3">We checked the last 50 calls. This start doesn’t prove the selected app called Tact or that a task finished. <a className="link-underline" href="/dashboard">Review the run</a></p>
      </>}
    </div>
    {status !== "signin" && <button type="button" className="btn-ghost mt-3 min-h-11" disabled={status === "checking"}
      onClick={() => { setStatus("checking"); setAttempt(n => n+1); }}>Check for start</button>}
  </div>;
}

const QUICK = "flex min-h-14 w-full items-center justify-between gap-3 rounded-control border px-4 py-2 text-left text-base font-medium text-ink transition-colors hover:border-accent hover:bg-accent/10";

/** The four apps most people use, each one press from being added. The rest are in the list under them. */
function QuickConnect({ client, baseUrl, onPick }: { client: Client | ""; baseUrl: string; onPick: (client: Client) => void }) {
  const snippets = buildActivationSnippets({ baseUrl });
  const look = (key: Client) => `${QUICK} ${client === key ? "border-accent bg-accent/10" : "border-line"}`;
  const does = (text: string) => <span className="shrink-0 text-sm font-normal text-accent">{text}</span>;
  return <ul role="list" className="grid gap-2 sm:grid-cols-2">
    <li><a className={look("claude")} href={snippets.claudeConnectorUrl} target="_blank" rel="noopener noreferrer" onClick={() => onPick("claude")}>{clients.claude}{does("Add ↗")}</a></li>
    <li><button type="button" className={look("claude-code")} aria-pressed={client === "claude-code"} onClick={() => onPick("claude-code")}>{clients["claude-code"]}{does("Get command")}</button></li>
    <li><a className={look("cursor")} href={snippets.cursorInstallUrl} onClick={() => onPick("cursor")}>Cursor{does("Add")}</a></li>
    <li><a className={look("vscode")} href={snippets.vscodeInstallUrl} onClick={() => onPick("vscode")}>{clients.vscode}{does("Add")}</a></li>
  </ul>;
}

export function GoConnect({ initial, baseUrl, signedIn, leanClaudeCode = false }: { initial: Client | ""; leanClaudeCode?: boolean; baseUrl: string; signedIn: boolean }) {
  const [client, setClient] = useState<Client | "">(initial);
  const lean = leanClaudeCode && client === "claude-code";
  const chooser = useRef<HTMLSelectElement>(null);
  return <section id="connect" aria-label="Connect your app" className="card mt-6 scroll-mt-24 min-w-0 space-y-4 p-5 text-sm leading-relaxed text-muted sm:p-6">
    <h2 className="text-base font-medium text-ink">Which app do you use?</h2>
    <QuickConnect client={client} baseUrl={baseUrl} onPick={setClient} />
    <label className="block text-sm text-muted">Another app, or the steps for one above
      <select ref={chooser} className="mt-2 block min-h-12 w-full rounded-control border border-line bg-background px-3 text-base text-ink"
        value={client} onChange={event => setClient(goClient(event.target.value))}>
        <option value="">Choose an app or CLI</option>
        {Object.entries(clients).map(([key,name]) => <option key={key} value={key}>{name}</option>)}
      </select>
    </label>
    {client && <Setup lean={lean} key={client} client={client} baseUrl={baseUrl} onManual={() => {
      setClient("manual");
      chooser.current?.focus();
    }} />}
    {client && client !== "manual" && <CheckoutReview lean={lean} />}
    {!signedIn && <p>Want an account with your email first? <a className="link-underline text-ink" href="/login?mode=signup&next=/dashboard">Create one</a></p>}
    {/* A newcomer has nothing to check yet, so this waits for a chosen app. */}
    {client !== "manual" && (client || signedIn) && <StartCheck lean={lean} client={client} signedIn={signedIn} />}
  </section>;
}
