#!/usr/bin/env node
/**
 * Tact CLI: a thin client over Tact's REST design tools and work snapshot.
 * The run loop (start, finish, setup, save_skill) is MCP only.
 *
 * The CLI deliberately contains no tool list, schemas or plan data. It reads the
 * public catalogue from `/api/v1`, so every tool added to the registry is
 * callable from here without editing this file.
 */
import { readFileSync, realpathSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const DEFAULT_BASE_URL = "http://localhost:3001";
const REQUEST_TIMEOUT_MS = 60_000;

const USAGE = `Tact CLI: call Tact's design tools and inspect open work over REST.
Tact is the manager for your coding agent. The run loop is MCP only.

Usage:
  tact intake --input-file <local-task> [--input <cursor-json>]
  tact inspect --input <public-repo-selection-json>
  tact tools [--json]
  tact work [--json]
  tact call <tool> [--input <json> | --input-file <path>]

Options:
  --base-url <url>   API origin (default: TACT_BASE_URL or ${DEFAULT_BASE_URL})
  --json             Print JSON for "tools" or "work"
  --help, -h         Show this help
  --version, -v      Print the package version

Environment:
  TACT_API_KEY      Required for "call" and "work"; create one in the dashboard
  TACT_BASE_URL     API origin used when --base-url is omitted

Examples:
  tact tools
  tact work
  TACT_API_KEY=tct_live_... tact call pick_fonts \\
    --input '{"vibe":"technical, editorial","industry":"developer tools"}'
`;

function packageVersion() {
  try {
    const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
    return typeof pkg.version === "string" ? pkg.version : "0.0.0";
  } catch {
    return "0.0.0";
  }
}

export function parseArgs(argv) {
  const options = {
    command: undefined,
    tool: undefined,
    input: undefined,
    inputFile: undefined,
    baseUrl: undefined,
    json: false,
    help: false,
    version: false,
  };
  const positional = [];

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--help" || arg === "-h") {
      options.help = true;
      continue;
    }
    if (arg === "--version" || arg === "-v") {
      options.version = true;
      continue;
    }
    if (arg === "--json") {
      options.json = true;
      continue;
    }

    const equals = arg.indexOf("=");
    const flag = equals === -1 ? arg : arg.slice(0, equals);
    const inline = equals === -1 ? undefined : arg.slice(equals + 1);

    if (flag === "--input" || flag === "--input-file" || flag === "--base-url") {
      const value = inline ?? argv[(index += 1)];
      if (!value) throw new Error(`${flag} needs a value.`);
      if (flag === "--input") options.input = value;
      if (flag === "--input-file") options.inputFile = value;
      if (flag === "--base-url") options.baseUrl = value;
      continue;
    }

    if (arg.startsWith("-")) throw new Error(`Unknown option: ${arg}`);
    positional.push(arg);
  }

  if (positional.length > 2) throw new Error("Too many arguments. Run `tact --help`.");
  options.command = positional[0];
  options.tool = positional[1];
  return options;
}

export function resolveConfig(options, env = process.env) {
  const raw = (options.baseUrl ?? env.TACT_BASE_URL ?? DEFAULT_BASE_URL).replace(/\/+$/, "");
  let parsed;
  try {
    parsed = new URL(raw);
  } catch {
    throw new Error(`Invalid base URL: ${raw}`);
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error(`Base URL must be http or https: ${raw}`);
  }
  const key = env.TACT_API_KEY?.trim();
  return { baseUrl: raw, apiKey: key ? key : undefined };
}

function readInput(options, cwd) {
  if (options.input !== undefined && options.inputFile !== undefined) {
    throw new Error("Use only one of --input and --input-file.");
  }
  let text = "{}";
  if (options.input !== undefined) {
    text = options.input;
  } else if (options.inputFile !== undefined) {
    try {
      text = readFileSync(resolve(cwd, options.inputFile), "utf8");
    } catch (error) {
      throw new Error(`Cannot read --input-file: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  try {
    return JSON.parse(text);
  } catch (error) {
    throw new Error(`Input is not valid JSON: ${error instanceof Error ? error.message : String(error)}`);
  }
}

async function requestJson(url, init, fetchImpl) {
  let response;
  try {
    response = await fetchImpl(url, { ...init, signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
  } catch (error) {
    throw new Error(`Cannot reach ${url}: ${error instanceof Error ? error.message : String(error)}`);
  }
  const text = await response.text();
  let body;
  try {
    body = JSON.parse(text);
  } catch {
    body = undefined;
  }
  return { response, body, text };
}

function printHttpError(io, response, body, text) {
  if (body && typeof body === "object" && body.error && typeof body.error.message === "string") {
    io.error(`tact: ${body.error.message}`);
    return;
  }
  io.error(`tact: HTTP ${response.status} ${response.statusText}`.trim());
  if (text) io.error(text);
}

async function listTools(options, env, io, fetchImpl) {
  const config = resolveConfig(options, env);
  const { response, body, text } = await requestJson(
    `${config.baseUrl}/api/v1`,
    { headers: { accept: "application/json" } },
    fetchImpl,
  );
  if (!response.ok || !body || body.ok !== true) {
    printHttpError(io, response, body, text);
    return 1;
  }
  if (options.json) {
    io.log(JSON.stringify(body, null, 2));
    return 0;
  }
  const tools = Array.isArray(body.tools) ? body.tools : [];
  if (tools.length === 0) {
    io.log("No tools are registered.");
    return 0;
  }
  for (const tool of tools) {
    const name = String(tool?.name ?? "unknown").padEnd(22);
    io.log(`${name} ${String(tool?.title ?? "")}`.trimEnd());
  }
  return 0;
}

const WORK_STATES = new Set(["open", "partial", "failed", "saved"]);

/** Normalize remote labels even when pointed at a different development server. */
function workLabel(value) {
  return value
    .replace(/tct_live_[A-Za-z0-9_-]+/g, "[redacted]")
    .replace(/[\p{Cc}\u202a-\u202e\u2066-\u2069]/gu, " ")
    .replace(/\s+/g, " ").trim().slice(0, 180);
}

async function listWork(options, env, io, fetchImpl) {
  if (options.tool !== undefined || options.input !== undefined || options.inputFile !== undefined) {
    io.error("tact: work takes no tool or input. Run `tact --help`.");
    return 2;
  }
  let config;
  try {
    config = resolveConfig(options, env);
    const endpoint = new URL(config.baseUrl);
    if (endpoint.username || endpoint.password || endpoint.search || endpoint.hash ||
        (endpoint.protocol !== "https:" && !["localhost", "127.0.0.1", "[::1]"].includes(endpoint.hostname))) {
      throw new Error("Unsafe origin");
    }
  } catch {
    io.error("tact: work needs an HTTPS API URL without credentials or query. HTTP is allowed only on localhost.");
    return 2;
  }
  if (!config.apiKey) {
    io.error("tact: TACT_API_KEY is required. Create a key in the dashboard, then export it.");
    return 2;
  }

  let response, body;
  try {
    ({ response, body } = await requestJson(
      `${config.baseUrl}/api/v1/work`,
      { headers: { accept: "application/json", authorization: `Bearer ${config.apiKey}` }, redirect: "error" },
      fetchImpl,
    ));
  } catch {
    io.error("tact: could not read work from the configured deployment.");
    return 1;
  }
  if (!response.ok) {
    const hint = response.status === 401 ? " Check your TACT_API_KEY."
      : response.status === 404 ? " This deployment might not support `tact work` yet."
        : response.status === 429 ? " Try again after the rate limit resets." : "";
    io.error(`tact: work request failed (HTTP ${response.status}).${hint}`);
    return 1;
  }
  if (!body || body.ok !== true || body.basis !== "retained_history" || !Array.isArray(body.work) ||
      typeof body.checked_at !== "string" || !Number.isFinite(Date.parse(body.checked_at)) ||
      !body.work.every((item) => item && WORK_STATES.has(item.state) &&
        typeof item.title === "string" && (item.project === null || typeof item.project === "string") &&
        typeof item.since === "string" && Number.isFinite(Date.parse(item.since)))) {
    io.error("tact: the deployment returned an invalid work snapshot.");
    return 1;
  }
  const work = body.work.slice(0, 7).map(({ title, project, state, since }, index) => ({
    rank: index + 1, title: workLabel(title), project: project === null ? null : workLabel(project),
    state, since: new Date(since).toISOString(),
  }));
  const checkedAt = new Date(body.checked_at).toISOString();
  if (options.json) {
    io.log(JSON.stringify({ ok: true, basis: "retained_history", checked_at: checkedAt, work }, null, 2));
  } else if (work.length === 0) {
    io.log("No recent unfinished work in retained Tact history.");
  } else {
    io.log("Recent unfinished work in retained Tact history:");
    for (const { rank, title, project, state } of work) {
      io.log(`${rank}. [${state}] ${title}${project ? ` (${project})` : ""}`);
    }
  }
  return 0;
}

async function callTool(options, env, io, fetchImpl) {
  if (!options.tool) {
    io.error("tact: call needs a tool name. Run `tact tools` to list them.");
    return 2;
  }
  const config = resolveConfig(options, env);
  if (!config.apiKey) {
    io.error("tact: TACT_API_KEY is required. Create a key in the dashboard, then export it.");
    return 2;
  }
  let input;
  try {
    input = readInput(options, process.cwd());
  } catch (error) {
    io.error(`tact: ${error instanceof Error ? error.message : String(error)}`);
    return 2;
  }
  const { response, body, text } = await requestJson(
    `${config.baseUrl}/api/v1/${encodeURIComponent(options.tool)}`,
    {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json",
        authorization: `Bearer ${config.apiKey}`,
      },
      body: JSON.stringify(input),
    },
    fetchImpl,
  );
  if (body === undefined) {
    io.error(text || `tact: HTTP ${response.status} ${response.statusText}`.trim());
    return 1;
  }
  const ok = response.ok && body?.ok === true;
  if (!ok) printHttpError(io, response, body, text);
  io.log(JSON.stringify(body, null, 2));
  return ok ? 0 : 1;
}

/**
 * Run one CLI invocation. Returns the process exit code: 0 success, 1 API
 * failure, 2 usage or configuration error.
 */
export async function run(
  argv = process.argv.slice(2),
  env = process.env,
  io = console,
  fetchImpl = globalThis.fetch,
) {
  let options;
  try {
    options = parseArgs(argv);
  } catch (error) {
    io.error(`tact: ${error instanceof Error ? error.message : String(error)}`);
    io.error(USAGE);
    return 2;
  }

  if (options.help) {
    io.log(USAGE);
    return 0;
  }
  if (options.version) {
    io.log(packageVersion());
    return 0;
  }
  if (!options.command) {
    io.error(USAGE);
    return 2;
  }

  try {
    if (options.command === "intake") {
      if (!options.inputFile || options.tool || options.baseUrl || (options.input?.length ?? 0) > 256) {
        throw Error("Specify one local task file and an optional resume cursor.");
      }
      const { localWindow } = await import("./scoped-read.mjs");
      try {
        io.log(JSON.stringify(await localWindow(options.inputFile, JSON.parse(options.input ?? "null"))));
        return 0;
      } catch {
        throw Error("Local task changed or unavailable. Check the file and cursor before retrying.");
      }
    }
    if (options.command === "inspect") {
      if (options.tool || options.baseUrl || options.inputFile || !options.input || Buffer.byteLength(options.input) > 2048) {
        throw Error("Use --input with one bounded public repository selection (max 2048 bytes).");
      }
      const { inspectRepo } = await import("./scoped-read.mjs");
      let selection;
      try { selection = JSON.parse(options.input); } catch { throw Error("Invalid selection JSON."); }
      const result = await inspectRepo(selection, fetchImpl);
      io.log(JSON.stringify(result));
      return result.status === "ok" ? 0 : 1;
    }
    if (options.command === "work") return await listWork(options, env, io, fetchImpl);
    if (options.command === "tools") return await listTools(options, env, io, fetchImpl);
    if (options.command === "call") return await callTool(options, env, io, fetchImpl);
    io.error(`tact: unknown command "${options.command}".`);
    io.error(USAGE);
    return 2;
  } catch (error) {
    io.error(`tact: ${error instanceof Error ? error.message : String(error)}`);
    return 1;
  }
}

function isMain() {
  if (!process.argv[1]) return false;
  try {
    return import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href;
  } catch {
    return false;
  }
}

if (isMain()) {
  run()
    .then((code) => {
      process.exitCode = code;
    })
    .catch((error) => {
      console.error(`tact: ${error instanceof Error ? error.message : String(error)}`);
      process.exitCode = 1;
    });
}
