/**
 * Types for `preview-processes.mjs`. The implementation stays plain ESM so it
 * runs with `node scripts/live-preview.mjs` (no build step).
 */
import type { ChildProcess } from "node:child_process";

export const LOG_DIR: string;
export const TUNNEL_LOG: string;
export const BUILD_LOG: string;
export const SERVER_LOG: string;

export function parseTunnelUrl(output: string, domain?: string): string | null;
export function startTunnel(port: number): ChildProcess;
export function tunnelUrl(child: ChildProcess, timeoutMs: number): Promise<string>;
export function startServer(port: number): ChildProcess;
export function runBuild(origin: string): Promise<void>;
export function stop(child: ChildProcess): Promise<void>;
export function stopAll(): Promise<void>;
export function waitForHealth(
  url: string,
  timeoutMs: number,
  child: ChildProcess,
): Promise<Record<string, unknown>>;
