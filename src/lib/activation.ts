import { TACT_IS } from "./tact-identity";
/**
 * Post-signup activation.
 *
 * Two responsibilities, both kept free of registry and server imports so the
 * browser can use them without bundling tool implementations:
 *
 *  1. Build the copy-ready install snippets for each client and the first
 *     prompt a new user pastes. Clients that sign in need no key; the others
 *     get the key injected when one was just created in this browser.
 *  2. Parse the `/api/activation` snapshot. A malformed payload is a contract
 *     error, never a silent "not activated" that would poll forever.
 */

export const ACTIVATION_KEY_PLACEHOLDER = "tct_live_YOUR_KEY";
export const ACTIVATION_KEY_ENV = "$TACT_API_KEY";

/** The tool whose first completed call proves an agent is connected and working through Tact. */
export const ACTIVATION_TOOL = "start";

/** The request the copy-ready `start` examples send. */
export const ACTIVATION_REQUEST = "fix the login bug";

/** The two slash commands that install the Claude Code plugin from this repository. */
export const CLAUDE_CODE_PLUGIN = ["/plugin marketplace add clujkeebs/tact", "/plugin install tact@tact"].join("\n");

/** The same plugin install as one terminal line, run outside Claude Code. */
export const CLAUDE_CODE_TERMINAL = "claude plugin marketplace add clujkeebs/tact && claude plugin install tact@tact";

/**
 * The tools the `?tools=lean` endpoint lists, in the server's order. The
 * server's own list lives beside the tool catalogue, which is too large to
 * ship to a browser for one sentence; a test holds the two equal.
 */
export const LEAN_TOOLS = ["start", "finish", "setup", "remember", "save_skill", "use"] as const;

/** What a user pastes to make an agent report what it has installed. */
export const SETUP_PROMPT = "Call Tact setup with the MCP servers, skills, plugins and connectors you have installed.";

/** The part of the first prompt the user replaces with their own task. */
export const FIRST_TASK_PLACEHOLDER = "<what you want done>";

/**
 * The first thing to paste into a connected agent: one real task through the loop. Setup waits, because `start`
 * asks for it when it is missing: listing every server first put minutes between a new user and their first run.
 */
export const FIRST_PROMPT = `Use Tact: call start before each task and finish after it. First task: ${FIRST_TASK_PLACEHOLDER}.`;

/** Standalone task for manual handoff. */
export const FIRST_EXAMPLE = "Plan a 15-minute meeting to choose between two launch dates. Include a decision rule and check that the agenda totals 15 minutes.";

/** Keep the metered request distinct from the instructions for the host. */
export const FIRST_MCP_TASK = "Draft a 15-minute agenda for choosing between two launch dates with a tie-breaking rule. No scheduling.";
export const FIRST_MCP_PROMPT = `Call Tact start with this exact request: "${FIRST_MCP_TASK}" Then check that the agenda totals 15 minutes and call finish with the time check as proof.`;

/** What a user pastes to state a rule. The agent saves it with `remember`; `start` hands it back. */
export const RULE_PROMPT = "Remember this rule with Tact: <one thing you always or never want done>.";

export interface ActivationSnippetInput {
  baseUrl: string;
  /**
   * A key created in this browser, injected so the copy is paste-ready. It is
   * never sent to the activation endpoint and never persisted by this module.
   */
  apiKey?: string | null;
  /** The request the raw `start` examples send. Defaults to a short bug fix. */
  request?: string;
}

export interface ActivationSnippets {
  /** True when a real key was injected into the snippets that take one. */
  includesKey: boolean;
  /** The MCP endpoint every client connects to. Claude's connector dialog takes this URL alone. */
  mcpUrl: string;
  /** The same endpoint with the short tool list. */
  leanUrl: string;
  /** Opens Claude's Add custom connector dialog with the name and URL already filled in. */
  claudeConnectorUrl: string;
  /** Opens Cursor (Grok Build) and asks to install Tact. It signs in, so there is no key in it. */
  cursorInstallUrl: string;
  /** The same server for `.cursor/mcp.json`, with sign-in instead of a key. */
  cursorJson: string;
  /** Opens VS Code and asks to add Tact. It signs in, so there is no key in it. */
  vscodeInstallUrl: string;
  /** The same server for `.mcp.json` at the project root. `.vscode/mcp.json` is the older format, deprecated in VS Code's docs of 2026-12-15. */
  vscodeJson: string;
  /** Claude Code, recommended: the plugin. No key. */
  claudeCodePlugin: string;
  /** The plugin install as one line for a terminal. */
  claudeCodeTerminal: string;
  /** Claude Code without the plugin: add the server, then sign in with /mcp. No key. */
  claudeCode: string;
  /** Claude Code with an API key instead of signing in. */
  claudeCodeKey: string;
  /** Grok Build and any client that reads an `mcpServers` JSON file. */
  mcpJson: string;
  /** Codex CLI sign-in and the optional environment-based fallback. */
  codexCli: string;
  codexToml: string;
  /** Freebuff (Codebuff): `~/.agents/mcp.json`, a remote server needs `type: "http"`. */
  freebuffJson: string;
  /** The line for AGENTS.md that makes Freebuff call start and finish on every task. */
  freebuffRules: string;
  /** One `start` call over JSON-RPC, for a terminal with no MCP client. */
  curl: string;
  /** The body of that call, pretty-printed. */
  jsonRpc: string;
}

/**
 * Escape one value for a POSIX single-quoted string: close the quote, escape a
 * literal quote, reopen. A tool example containing an apostrophe must not break
 * the curl command we ask a user to paste.
 */
export function shellSingleQuote(value: string): string {
  return value.replace(/'/g, `'\\''`);
}

export function buildActivationSnippets(input: ActivationSnippetInput): ActivationSnippets {
  const base = input.baseUrl.replace(/\/+$/, "");
  const key = input.apiKey?.trim() || null;
  // Shell snippets read an exported variable when there is no key to inject;
  // JSON configs cannot expand variables, so they carry a visible placeholder.
  const shellKey = key ?? ACTIVATION_KEY_ENV;
  const jsonKey = key ?? ACTIVATION_KEY_PLACEHOLDER;
  const mcpUrl = `${base}/mcp`;
  const request = input.request?.trim() || ACTIVATION_REQUEST;

  // The server answers a request without a token with an OAuth challenge, so
  // Claude Code needs only the URL: `/mcp` in the client opens the sign-in.
  const claudeCode = `claude mcp add --transport http tact ${mcpUrl}`;
  const claudeCodeKey = [`${claudeCode} \\`, `  --header "Authorization: Bearer ${shellKey}"`].join("\n");

  const mcpJson = JSON.stringify(
    {
      mcpServers: {
        tact: {
          url: mcpUrl,
          headers: { Authorization: `Bearer ${jsonKey}` },
        },
      },
    },
    null,
    2,
  );

  // Freebuff reads ~/.agents/mcp.json (or .agents/mcp.json in a project) and
  // expands $VARS in header values, so without a key to inject the file names
  // the variable and the key stays out of it, as with Codex.
  const freebuffJson = JSON.stringify(
    {
      mcpServers: {
        tact: {
          type: "http",
          url: mcpUrl,
          headers: { Authorization: `Bearer ${shellKey}` },
        },
      },
    },
    null,
    2,
  );
  const freebuffRules = `${TACT_IS} Use it on every task: call tact__start first with only shareable task details, follow what it returns, and call tact__finish when the task is done, stopped or failed.`;

  // Even after key creation, keep the secret out of Codex's config file.
  const codexCli = `codex mcp add tact --url ${mcpUrl}`;
  const codexToml = [
    "[mcp_servers.tact]",
    `url = "${mcpUrl}"`,
    `bearer_token_env_var = "${ACTIVATION_KEY_ENV.slice(1)}"`,
  ].join("\n");

  const call = {
    jsonrpc: "2.0",
    id: 1,
    method: "tools/call",
    params: { name: ACTIVATION_TOOL, arguments: { request } },
  };

  const curl = [
    `curl -s ${mcpUrl} \\`,
    `  -H "Authorization: Bearer ${shellKey}" \\`,
    `  -H "Content-Type: application/json" \\`,
    `  -H "Accept: application/json, text/event-stream" \\`,
    `  -d '${shellSingleQuote(JSON.stringify(call))}'`,
  ].join("\n");

  return {
    includesKey: key !== null,
    mcpUrl,
    leanUrl: `${mcpUrl}?tools=lean`,
    claudeConnectorUrl: claudeConnectorLink(mcpUrl),
    cursorInstallUrl: cursorInstallLink(mcpUrl),
    vscodeInstallUrl: vscodeInstallLink(mcpUrl),
    vscodeJson: JSON.stringify({ mcpServers: { tact: { type: "http", url: mcpUrl, tools: ["*"] } } }, null, 2),
    cursorJson: JSON.stringify({ mcpServers: { tact: { url: mcpUrl } } }, null, 2),
    claudeCodePlugin: CLAUDE_CODE_PLUGIN,
    claudeCodeTerminal: CLAUDE_CODE_TERMINAL,
    claudeCode,
    claudeCodeKey,
    mcpJson,
    codexCli,
    codexToml,
    freebuffJson,
    freebuffRules,
    curl,
    jsonRpc: JSON.stringify(call, null, 2),
  };
}

/** Map a usage row onto the small activation payload; no key or hash escapes. */
export function toActivationCall(record: {
  tool: string;
  created_at: string;
  latency_ms: number;
  cached: boolean;
  billable: boolean;
}): ActivationCallSummary {
  return {
    tool: record.tool,
    created_at: record.created_at,
    latency_ms: record.latency_ms,
    cached: record.cached,
    billable: record.billable,
  };
}

export interface ActivationCallSummary {
  tool: string;
  created_at: string;
  latency_ms: number;
  cached: boolean;
  billable: boolean;
}

export interface ActivationSnapshot {
  activated: boolean;
  latest: ActivationCallSummary | null;
}

export interface ActivationResponse extends ActivationSnapshot {
  ok: true;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function parseCall(value: unknown): ActivationCallSummary | null {
  if (!isRecord(value)) return null;
  const { tool, created_at, latency_ms, cached, billable } = value;
  if (typeof tool !== "string" || tool.trim().length === 0) return null;
  if (typeof created_at !== "string" || !Number.isFinite(Date.parse(created_at))) return null;
  if (typeof latency_ms !== "number" || !Number.isFinite(latency_ms) || latency_ms < 0) return null;
  if (typeof cached !== "boolean" || typeof billable !== "boolean") return null;
  return { tool, created_at, latency_ms, cached, billable };
}

/**
 * Validate the endpoint's envelope. `activated: true` without a call row and
 * `activated: false` with one are both inconsistencies: the UI would either
 * show an empty success or wait forever.
 */
export function parseActivationSnapshot(payload: unknown): ActivationSnapshot | null {
  if (!isRecord(payload)) return null;
  if (payload.ok !== true) return null;
  if (typeof payload.activated !== "boolean") return null;

  const latest =
    payload.latest === null || payload.latest === undefined ? null : parseCall(payload.latest);
  if (payload.activated !== (latest !== null)) return null;

  return { activated: payload.activated, latest };
}

/**
 * A claude.ai link that opens Add custom connector with Tact's name and URL
 * filled in. Claude shows the URL and asks the person to check it before
 * connecting, then runs the sign-in.
 */
export function claudeConnectorLink(mcpUrl: string, name = "Tact"): string {
  const query = new URLSearchParams({ modal: "add-custom-connector", connectorName: name, connectorUrl: mcpUrl });
  return `https://claude.ai/customize/connectors?${query}`;
}

/**
 * Cursor's install link: the server's entry as base64 JSON, without the name around it. Cursor became Grok Build and
 * kept the cursor:// scheme. Format from cursor.com/docs/mcp/install-links, read 2026-12-24.
 */
export function cursorInstallLink(mcpUrl: string): string {
  return `cursor://anysphere.cursor-deeplink/mcp/install?name=tact&config=${encodeURIComponent(btoa(JSON.stringify({ url: mcpUrl })))}`;
}

/** VS Code's install link. Format from its MCP developer guide (code.visualstudio.com/api), read 2026-12-24. */
export function vscodeInstallLink(mcpUrl: string): string {
  return `vscode:mcp/install?${encodeURIComponent(JSON.stringify({ name: "tact", type: "http", url: mcpUrl }))}`;
}
