export const installClients = {
  claude: "Claude app", "claude-code": "Claude Code", codex: "Codex", grok: "Grok Build",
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
