/**
 * Types for `preview-smoke.mjs`. The implementation stays plain ESM so it runs
 * with `node scripts/preview-smoke.mjs` (no build step).
 */

export interface SmokeArgs {
  help: boolean;
  url?: string;
  envFile: string;
}

export interface SmokeResult {
  origin: string;
  checks: string[];
  keyAction: "created" | "rotated";
  tools: number;
  summary: string;
}

export function parseSmokeArgs(argv: string[]): SmokeArgs;
export function runSmoke(options: {
  origin: string;
  accessCode: string;
  email?: string;
}): Promise<SmokeResult>;
export function main(argv?: string[]): Promise<number>;
