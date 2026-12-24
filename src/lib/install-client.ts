export const installClients = {
  claude: "Claude app", "claude-code": "Claude Code", codex: "Codex", grok: "Grok Build", vscode: "VS Code",
  freebuff: "Freebuff", other: "Other clients", curl: "curl",
} as const;
export type InstallClient = keyof typeof installClients;

export function installClient(value: unknown): InstallClient | undefined {
  return typeof value === "string" && Object.hasOwn(installClients, value) ? value as InstallClient : undefined;
}

// Build the destination here. No client value can supply a redirect path.
export function installDashboard(value: unknown) {
  const client = installClient(value);
  return client ? "/dashboard?client=" + client : "/dashboard";
}

// Only URL/OAuth paths and the manual fallback are offered on the public goal page.
export const goClients = {
  claude: installClients.claude, chatgpt: "ChatGPT web", codex: "Codex CLI",
  "claude-code": installClients["claude-code"], cursor: `Cursor (${installClients.grok})`, vscode: installClients.vscode, gemini: "Gemini CLI", other: "Other remote MCP client",
  manual: "My chat has no custom MCP",
};
export type GoClient = keyof typeof goClients;
export function goClient(value: unknown): GoClient | "" {
  return typeof value === "string" && Object.hasOwn(goClients, value) ? value as GoClient : "";
}
