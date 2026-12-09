/**
 * Types for `live-preview.mjs`. The implementation stays plain ESM so it runs
 * with `node scripts/live-preview.mjs` (no build step); this declaration is what
 * `tsc --noEmit` and the tests see.
 */

export interface LiveArgs {
  help: boolean;
  port: number;
  envFile: string;
}

export interface PreviewHealth {
  ok?: boolean;
  storage?: string;
  auth?: string;
  local_store_allowed?: boolean;
  app_url?: string;
  features?: { demo?: boolean; mcp?: boolean };
}

export function parseLiveArgs(argv: string[]): LiveArgs;
export function setEnvOrigin(contents: string, origin: string): string;
export function previewEnvProblems(env: Record<string, string | undefined>): string[];
export function isPreviewHealth(
  body: PreviewHealth | null | undefined,
  origin: string,
): boolean;
export function main(argv?: string[]): Promise<number>;
