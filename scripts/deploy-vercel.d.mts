/**
 * Types for `deploy-vercel.mjs`. The implementation stays plain ESM so it runs
 * with `node scripts/deploy-vercel.mjs` (no build step); this declaration is what
 * `tsc --noEmit` and the tests see.
 */

export interface DeployArgs {
  project: string;
  teamId: string;
  teamSlug: string;
  url?: string;
  dryRun: boolean;
  skipCleanup: boolean;
  help: boolean;
  timeoutSeconds: number;
}

export interface DeploymentLike {
  uid: string;
  created?: number;
  readyState?: string;
  state?: string;
  errorCode?: string;
  errorMessage?: string;
  inspectorUrl?: string;
  url?: string;
  meta?: Record<string, unknown>;
}

export interface EnvAudit {
  problems: string[];
  notes: string[];
}

export const ORIGIN_KEYS: string[];
export const REQUIRED_KEYS: string[];
export const SUPABASE_KEYS: string[];
export const POSTGRES_KEYS: string[];

export function parseDeployArgs(
  argv: string[],
  env?: Record<string, string | undefined>,
): DeployArgs;
export function defaultOrigin(project?: string, teamSlug?: string): string;
export function originProblems(raw?: string): string[];
export function envProblems(keys: string[]): EnvAudit;
export function isDeadArtifact(deployment?: DeploymentLike): boolean;
export function ignoreProblems(contents: string): string[];
export function main(argv?: string[]): Promise<number>;
