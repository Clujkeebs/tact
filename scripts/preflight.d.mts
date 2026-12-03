/**
 * Types for `preflight.mjs`. The implementation stays plain ESM so it runs with
 * `node scripts/preflight.mjs` (no build step); this declaration is what
 * `tsc --noEmit` and the tests see.
 */

export type CheckStatus = "pass" | "warn" | "fail";

export interface PreflightCheck {
  status: CheckStatus;
  id: string;
  label: string;
  detail?: string;
}

export interface PreflightResult {
  ok: boolean;
  checks: PreflightCheck[];
}

export interface DeploymentOptions {
  baseUrl: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

export interface PreflightArgs {
  url?: string;
  envFile?: string;
  json: boolean;
  help: boolean;
}

export function inspectEnv(env?: Record<string, string | undefined>): PreflightResult;
export function inspectDeployment(options: DeploymentOptions): Promise<PreflightResult>;
export function formatChecks(checks: PreflightCheck[]): string;
export function summarize(checks: PreflightCheck[]): string;
export function parseEnvFile(contents: string): Record<string, string>;
export function parseArgs(argv: string[]): PreflightArgs;
