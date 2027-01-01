/**
 * MCP directories ask a server what tools it has before they list it. They have no account, so a sign-in
 * challenge left Tact's listings with no tools on them. A visitor that names itself as such a checker may read
 * the lists of tools, prompts and resources, which are public on the site already. Everyone else gets the challenge, because apps such as
 * Claude and Codex start their sign-in from it, and no tool runs without an account.
 */
const CHECKER = /\b[\w-]*(?:bot|probe|prober|crawler|spider|indexer|checker|check|verifier|verificador|validator|collector|scanner|monitor|directory|registry|catalog|liveness|radar)\b|\bglama\b|[(;]\s*\+https?:\/\//i;
const APP = /claude|anthropic|openai|chatgpt|codex|cursor|windsurf|vscode|visual studio|copilot|gemini|grok|cline|zed\b|goose|mcp-remote|inspector/i;
/** A checker named after the app it lists for ("mcp4copilot-probe") is not that app. */
const NAMED_FOR_APP = /^mcp[\w-]*-(?:probe|bot|crawler|checker)\//i;
const READS = new Set(["server/discover", "initialize", "notifications/initialized", "ping", "tools/list", "prompts/list", "resources/list", "resources/templates/list"]);
const MAX_BYTES = 32 * 1024;

export async function isDirectoryCheck(request: Request): Promise<boolean> {
  if (request.method !== "POST") return false;
  if (["authorization", "x-api-key"].some((name) => request.headers.has(name))) return false;
  const agent = request.headers.get("user-agent") ?? "";
  if (!CHECKER.test(agent) || (APP.test(agent) && !NAMED_FOR_APP.test(agent))) return false;
  const size = Number(request.headers.get("content-length"));
  if (!(size > 0 && size <= MAX_BYTES)) return false;
  try {
    const body = (await request.clone().json()) as unknown;
    const messages = Array.isArray(body) ? body : [body];
    return messages.length > 0 && messages.length <= 5 && messages.every((message) => READS.has((message as { method?: string } | null)?.method ?? ""));
  } catch {
    return false;
  }
}
