/**
 * Preflight CLI: argument parsing, dotenv loading, reporting and `main`.
 *
 * Split from `preflight.mjs`; the facade keeps the `node scripts/preflight.mjs`
 * entry point and re-exports the helpers.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { inspectDeployment } from "./preflight-deploy.mjs";
import { inspectEnv } from "./preflight-env.mjs";
import { text } from "./preflight-util.mjs";

const TAGS = { pass: "PASS", warn: "WARN", fail: "FAIL" };

export function formatChecks(checks) {
  return checks
    .map((check) => `${TAGS[check.status]}  ${check.label}${check.detail ? ` — ${check.detail}` : ""}`)
    .join("\n");
}

export function summarize(checks) {
  const counts = { pass: 0, warn: 0, fail: 0 };
  for (const check of checks) counts[check.status] += 1;
  const parts = [`${counts.pass} passed`];
  if (counts.warn > 0) parts.push(`${counts.warn} warning${counts.warn === 1 ? "" : "s"}`);
  if (counts.fail > 0) parts.push(`${counts.fail} failed`);
  return `${checks.length} check${checks.length === 1 ? "" : "s"}: ${parts.join(", ")}`;
}

/** Minimal dotenv reader: comments, optional quotes and inline comments. */
export function parseEnvFile(contents) {
  const values = {};
  for (const rawLine of contents.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const match = line.match(/^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
    if (!match) continue;
    let value = match[2].trim();
    const quoted = value.match(/^(['"])([\s\S]*?)\1(?:\s+#.*)?$/);
    if (quoted) {
      value = quoted[2];
    } else {
      value = value.replace(/\s+#.*$/, "").trim();
    }
    values[match[1]] = value;
  }
  return values;
}

export function parseArgs(argv) {
  const args = { json: false, help: false, url: undefined, envFile: undefined };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--help" || arg === "-h") {
      args.help = true;
    } else if (arg === "--json") {
      args.json = true;
    } else if (arg === "--url" || arg === "--env-file") {
      const value = argv[index + 1];
      if (!value || value.startsWith("--")) throw new Error(`Missing value for ${arg}.`);
      if (arg === "--url") args.url = value;
      else args.envFile = value;
      index += 1;
    } else if (arg.startsWith("--url=")) {
      args.url = arg.slice("--url=".length);
    } else if (arg.startsWith("--env-file=")) {
      args.envFile = arg.slice("--env-file=".length);
    } else {
      throw new Error(`Unknown option: ${arg}`);
    }
  }
  return args;
}

function printUsage() {
  console.log(`Taste launch preflight

Usage:
  npm run launch:check                          audit the production environment in this shell
  npm run launch:check -- --env-file .env.local  audit values read from a dotenv file
  npm run launch:check -- --url https://…        audit a deployed origin

Options:
  --url <origin>      verify health, canonical origin, headers, SEO files, auth gates and 404
  --env-file <path>   load KEY=VALUE pairs before the environment audit
  --json              print machine-readable results
  --help              show this message

Exit code 1 means at least one failure. Secret values are never printed.`);
}

export async function main(argv) {
  let args;
  try {
    args = parseArgs(argv);
  } catch (error) {
    console.error(`preflight: ${error instanceof Error ? error.message : String(error)}\n`);
    printUsage();
    return 2;
  }
  if (args.help) {
    printUsage();
    return 0;
  }

  if (args.envFile) {
    try {
      const values = parseEnvFile(readFileSync(resolve(args.envFile), "utf8"));
      for (const [key, value] of Object.entries(values)) {
        if (!text(process.env[key])) process.env[key] = value;
      }
    } catch (error) {
      console.error(`preflight: cannot read ${args.envFile}: ${error instanceof Error ? error.message : error}`);
      return 2;
    }
  }

  const sections = [];
  if (!args.url || args.envFile) {
    sections.push({ title: "Production environment", ...inspectEnv(process.env) });
  }
  if (args.url) {
    sections.push({ title: `Deployed origin (${args.url})`, ...(await inspectDeployment({ baseUrl: args.url })) });
  }

  const ok = sections.every((section) => section.ok);
  if (args.json) {
    console.log(JSON.stringify({ ok, sections }, null, 2));
  } else {
    for (const section of sections) {
      console.log(`\n${section.title}`);
      console.log(formatChecks(section.checks));
      console.log(summarize(section.checks));
    }
    console.log(ok ? "\nLaunch gate passed." : "\nLaunch gate failed — fix the FAIL lines above.");
  }
  return ok ? 0 : 1;
}
