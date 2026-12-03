/**
 * Post-signup activation.
 *
 * Two responsibilities, both kept free of registry and server imports so the
 * browser can use them without bundling tool implementations:
 *
 *  1. Build the copy-ready MCP and curl examples from a registry example. The
 *     tool definition stays in `src/lib/tools/`; this module only formats it.
 *  2. Parse the `/api/activation` snapshot. A malformed payload is a contract
 *     error, never a silent "not activated" that would poll forever.
 */

export const ACTIVATION_KEY_PLACEHOLDER = "tsk_live_YOUR_KEY";
export const ACTIVATION_KEY_ENV = "$TASTE_API_KEY";

export interface ActivationSnippetInput {
  baseUrl: string;
  /**
   * A key created in this browser, injected so the copy is paste-ready. It is
   * never sent to the activation endpoint and never persisted by this module.
   */
  apiKey?: string | null;
  tool: string;
  /** The tool's canonical example input, owned by the registry. */
  example: Record<string, unknown>;
}

export interface ActivationSnippets {
  /** True when a real key was injected into the copy-ready snippets. */
  includesKey: boolean;
  claudeCode: string;
  claudeDesktop: string;
  mcpJson: string;
  curl: string;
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
  const endpoint = `${base}/api/v1/${input.tool}`;

  const claudeCode = [
    `claude mcp add --transport http taste ${base}/api/mcp \\`,
    `  --header "Authorization: Bearer ${shellKey}"`,
  ].join("\n");

  // Claude Desktop takes remote servers as account connectors, not through
  // claude_desktop_config.json. These are the three values its dialog asks for.
  const claudeDesktop = [
    "Name: taste",
    `URL: ${base}/api/mcp`,
    `Request header: Authorization: Bearer ${jsonKey}`,
  ].join("\n");

  const mcpJson = JSON.stringify(
    {
      mcpServers: {
        taste: {
          url: `${base}/api/mcp`,
          headers: { Authorization: `Bearer ${jsonKey}` },
        },
      },
    },
    null,
    2,
  );

  const curl = [
    `curl -s ${endpoint} \\`,
    `  -H "Authorization: Bearer ${shellKey}" \\`,
    `  -H "Content-Type: application/json" \\`,
    `  -d '${shellSingleQuote(JSON.stringify(input.example))}'`,
  ].join("\n");

  const jsonRpc = JSON.stringify(
    {
      jsonrpc: "2.0",
      id: 1,
      method: "tools/call",
      params: { name: input.tool, arguments: input.example },
    },
    null,
    2,
  );

  return {
    includesKey: key !== null,
    claudeCode,
    claudeDesktop,
    mcpJson,
    curl,
    jsonRpc,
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
