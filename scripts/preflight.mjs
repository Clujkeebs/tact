/**
 * Launch preflight for Taste — one command on both sides of a deploy.
 *
 *   npm run launch:check                          # before deploying: are the production values complete and safe?
 *   npm run launch:check -- --env-file .env.local # same, reading values from a file instead of the shell
 *   npm run launch:check -- --url https://…       # after deploying: is the live origin actually serving?
 *
 * The environment audit mirrors the launch checks in /api/health and
 * src/lib/env.ts, so a green run here cannot disagree with the app. The
 * deployment audit exercises the real origin: health, the baked canonical
 * origin, security headers, sitemap/robots, the sign-in page, the dashboard
 * redirect, the catalogue, OpenAPI, llms.txt, the REST and MCP auth gates, and
 * the 404.
 *
 * The implementation is split into `preflight-env`, `preflight-deploy`,
 * `preflight-cli` and `preflight-util`; this facade keeps the entry point and
 * the exported API stable. It never prints a secret value. Exit code 1 means a
 * failure.
 */

import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

import { main } from "./preflight-cli.mjs";

export { inspectEnv } from "./preflight-env.mjs";
export { inspectDeployment } from "./preflight-deploy.mjs";
export { parseArgs, formatChecks, parseEnvFile, summarize } from "./preflight-cli.mjs";

const invokedDirectly =
  process.argv[1] !== undefined && import.meta.url === pathToFileURL(resolve(process.argv[1])).href;

if (invokedDirectly) {
  main(process.argv.slice(2)).then(
    (code) => {
      process.exitCode = code;
    },
    (error) => {
      console.error(`preflight: ${error instanceof Error ? error.stack ?? error.message : error}`);
      process.exitCode = 2;
    },
  );
}
